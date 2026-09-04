#!/usr/bin/env node
/**
 * globalrules-mcp — GlobalRules用MCPサーバー(x402自動支払い付き)
 *
 * v1.1.0 (2026-08-18): フリーミアム化
 *   - EVM_PRIVATE_KEY を「必須」から「任意」に変更(最大の導入障壁だった)。
 *     鍵なしでもインストール・起動でき、無料ツール3種がすぐ動く。
 *     有料ツールは鍵未設定時にセットアップ手順を返す(クラッシュしない)。
 *   - 無料ツール: list_countries / get_country_overview / setup_payments
 *     (無料分はglobalrules.orgの公開Markdownページを利用 — 人間がブラウザで読めるのと同じ内容)
 *   - 有料ツール: 構造化JSON・全国比較・全量データセット(x402自動決済)
 *
 * 環境変数:
 *   EVM_PRIVATE_KEY  … 任意。利用者のウォレット秘密鍵(0x…)。Base mainnetのUSDC残高が必要
 *   GLOBALRULES_API  … 省略可(既定: https://globalrules-api.onrender.com)
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import axios from "axios";
import { x402Client, wrapAxiosWithPayment } from "@x402/axios";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";
import { z } from "zod";

const evmPrivateKey = process.env.EVM_PRIVATE_KEY;
const baseURL = process.env.GLOBALRULES_API || "https://globalrules-api.onrender.com";
const SITE = "https://globalrules.org";

const hasValidKey = !!evmPrivateKey && /^0x[0-9a-fA-F]{64}$/.test(evmPrivateKey);
let api = null;
if (hasValidKey) {
  const client = new x402Client();
  registerExactEvmScheme(client, { signer: privateKeyToAccount(evmPrivateKey) });
  api = wrapAxiosWithPayment(axios.create({ baseURL, timeout: 90_000 }), client);
} else if (evmPrivateKey) {
  console.error("[globalrules-mcp] EVM_PRIVATE_KEY の形式が不正です(0x + 64 hex)。無料ツールのみ有効化して起動します。");
}

const free = axios.create({ timeout: 30_000, headers: { "User-Agent": "globalrules-mcp/1.1.0" } });

const SETUP_TEXT =
  "Paid tools are not configured yet (this tool costs a few cents per call, paid automatically in USDC on Base via x402).\n" +
  "Setup (~2 minutes, ~$1):\n" +
  "1. Create a fresh dedicated wallet (do NOT reuse your main wallet). Any EVM wallet works.\n" +
  "2. Send it $1-5 of USDC on Base mainnet (no ETH needed — x402 uses gasless USDC transfers).\n" +
  "3. Set env var EVM_PRIVATE_KEY=0x... in your MCP client config and restart.\n" +
  "Meanwhile, the FREE tools work right now: list_countries, get_country_overview.\n" +
  `Docs: ${SITE}/auth.md · Payment metadata: ${SITE}/.well-known/x402`;

/** 有料: API呼び出し→MCPレスポンス整形(支払いは@x402/axiosが自動処理) */
async function paidGet(path) {
  if (!api) {
    return { content: [{ type: "text", text: SETUP_TEXT }] };
  }
  try {
    const res = await api.get(path);
    return { content: [{ type: "text", text: JSON.stringify(res.data) }] };
  } catch (e) {
    const status = e.response?.status;
    const detail = e.response?.data ? JSON.stringify(e.response.data).slice(0, 300) : e.message;
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `GlobalRules API error${status ? ` (HTTP ${status})` : ""}: ${detail}. ` +
            "If this is a payment failure, check your wallet's USDC balance on Base mainnet.",
        },
      ],
    };
  }
}

/** 無料: 公開サイトのMarkdownを取得 */
async function freeGet(url) {
  try {
    const res = await free.get(url, { headers: { Accept: "text/markdown" } });
    const text = typeof res.data === "string" ? res.data : JSON.stringify(res.data);
    return { content: [{ type: "text", text: text.slice(0, 60_000) }] };
  } catch (e) {
    return { isError: true, content: [{ type: "text", text: `Fetch failed: ${e.message}` }] };
  }
}

const server = new McpServer({ name: "globalrules", version: "1.1.0" });

// ---- 無料ツール(鍵なしで動く) ------------------------------------------------

server.tool(
  "list_countries",
  "FREE. List all countries covered by GlobalRules (120+ countries, ~55 verified topics each: VAT, public holidays, tipping, visas, minimum wage...). No wallet or payment needed.",
  {},
  async () => {
    const r = await freeGet(`${SITE}/index.md`);
    if (r.isError) return r;
    const codes = [...r.content[0].text.matchAll(/\[([^\]]+)\]\((?:https:\/\/globalrules\.org)?\/([a-z]{2})\/index\.md\)/g)]
      .map((m) => ({ code: m[2].toUpperCase(), name: m[1] }));
    return { content: [{ type: "text", text: JSON.stringify({ count: codes.length, countries: codes }) }] };
  }
);

server.tool(
  "get_country_overview",
  "FREE. Human-readable overview page for one country (same content as globalrules.org): key facts summary in Markdown. For structured JSON with source URLs and verification dates, use the paid get_country_facts tool.",
  { code: z.string().length(2).describe("ISO 3166-1 alpha-2 country code, e.g. JP, US, DE") },
  async ({ code }) => freeGet(`${SITE}/${code.toLowerCase()}/index.md`)
);

server.tool(
  "setup_payments",
  "FREE. How to enable the paid tools (structured JSON, bulk compare, full dataset) with a $1 dedicated wallet in ~2 minutes.",
  {},
  async () => ({ content: [{ type: "text", text: SETUP_TEXT }] })
);

// ---- 有料ツール(x402自動決済。鍵未設定時はセットアップ案内を返す) ----------------

server.tool(
  "get_country_facts",
  "All ~55 verified facts for one country as structured JSON with source URLs and verification dates: VAT/GST, government-verified 2026-2027 public holidays, tipping, plugs, visas, minimum wage, business etiquette and more. $0.03 per call via x402 (USDC on Base, automatic).",
  { code: z.string().length(2).describe("ISO 3166-1 alpha-2 country code, e.g. JP, US, DE") },
  async ({ code }) => paidGet(`/api/v1/country/${encodeURIComponent(code.toUpperCase())}`)
);

server.tool(
  "get_country_fact",
  "One specific fact for one country as structured JSON with source URL (e.g. vat, holidays_2026_sample, tipping, minimum_wage, digital_nomad_visa). Cheapest single lookup. $0.01 per call via x402.",
  {
    code: z.string().length(2).describe("ISO 3166-1 alpha-2 country code, e.g. JP"),
    field: z.string().min(2).describe("Field name, e.g. vat, tipping, minimum_wage, holidays_2026_sample"),
  },
  async ({ code, field }) =>
    paidGet(`/api/v1/country/${encodeURIComponent(code.toUpperCase())}/${encodeURIComponent(field)}`)
);

server.tool(
  "compare_countries",
  "One fact across ALL covered countries in a single call (e.g. VAT rates worldwide, minimum wages worldwide). The bulk alternative to 120+ single calls. $0.02 per call via x402.",
  { field: z.string().min(2).describe("Field to compare, e.g. vat, minimum_wage, digital_nomad_visa") },
  async ({ field }) => paidGet(`/api/v1/compare/${encodeURIComponent(field)}`)
);

server.tool(
  "get_full_dataset",
  "The complete GlobalRules dataset: 120+ countries x ~55 verified topics with sources and verification dates. For caching/analysis. $0.25 per call via x402.",
  {},
  async () => paidGet("/api/v1/all")
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(
  `[globalrules-mcp] ready (API: ${baseURL}, payments: ${hasValidKey ? "enabled" : "not configured — free tools active, run setup_payments for paid tools"})`
);
