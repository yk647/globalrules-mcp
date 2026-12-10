# globalrules-mcp

MCP server for [GlobalRules](https://globalrules.org): country facts with a **source URL and a verification date next to each value** (VAT/GST, public holidays, tipping, visas, minimum wages and more; 50+ topics for 195 countries).

Free tools work with zero setup: no wallet, no signup. Paid tools return structured JSON with sources through automatic **x402 micropayments** (USDC on Base).

## Tools

| Tool | What it does | Price per call |
|---|---|---|
| `list_countries` | All covered countries | Free |
| `get_country_overview` | Human-readable overview of one country (Markdown, same content as globalrules.org) | Free |
| `setup_payments` | How to enable the paid tools | Free |
| `get_country_facts` | All 50+ facts for one country as JSON, with source URLs and verification dates | $0.03 |
| `get_country_fact` | One fact for one country as JSON, with its source URL | $0.01 |
| `compare_countries` | One fact across all countries in a single call | $0.02 |
| `get_full_dataset` | Complete dataset with sources, for caching or analysis | $0.25 |

**Using LangChain, CrewAI, or another agent framework instead of Claude Desktop?** See [AGENT_FRAMEWORKS.md](./AGENT_FRAMEWORKS.md) for drop-in code.

## Setup (Claude Desktop)

Free tools only (no key needed):

```json
{
  "mcpServers": {
    "globalrules": {
      "command": "npx",
      "args": ["-y", "globalrules-mcp"]
    }
  }
}
```

To enable the paid tools, add your own wallet key:

```json
{
  "mcpServers": {
    "globalrules": {
      "command": "npx",
      "args": ["-y", "globalrules-mcp"],
      "env": { "EVM_PRIVATE_KEY": "0x<your wallet private key>" }
    }
  }
}
```

- `EVM_PRIVATE_KEY` is optional. It is **your** wallet's private key, used only to sign x402 payments (USDC on Base mainnet). Use a dedicated low-balance wallet, never your main wallet.
- `GLOBALRULES_API` is an optional override of the API base URL (default: `https://globalrules-api.onrender.com`).
- Payments are handled automatically per call via the x402 protocol (HTTP 402, sign, retry). No account is created anywhere.

### Try the paid tools with a throwaway $5 wallet

1. Generate a fresh key: `node -e "console.log(require('viem/accounts').generatePrivateKey())"` (or use any wallet app's "create new wallet" flow).
2. Send about $5 of USDC on **Base** to that wallet's address.
3. Put the key into `EVM_PRIVATE_KEY` above and restart your MCP client.
4. At $0.01 to $0.03 per call, $5 covers hundreds of requests. Throw the key away when done.

## How it works

Built on the official CDP pattern ([MCP Server with x402](https://docs.cdp.coinbase.com/x402/mcp-server)): `@x402/axios` wraps HTTP calls, detects `402 Payment Required`, signs a USDC payment with your key, and retries. This is transparent to the agent.

Data source and terms: https://globalrules.org/llms.txt · Payment metadata: https://globalrules.org/.well-known/x402

Rules change. Check the source URL and verification date shown with each value before you rely on it.
