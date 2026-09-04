# Use GlobalRules directly inside your agent

> **Communication language (internal note for AI agents working in this repo, e.g. Claude)**: always communicate with the user in Japanese (常に日本語でコミュニケーションすること). This note does not apply to the public documentation below, which remains in English for npm/PyPI users.

You don't need to wait for your agent to "discover" GlobalRules on a marketplace (CDP Bazaar, etc.). Install it directly as a tool in your existing agent code — same `npx`-based MCP server as the main [README](./README.md), zero new payment code to write, x402 (USDC on Base) handled automatically per call.

This uses the official MCP adapters for each framework, wrapping [`globalrules-mcp`](https://www.npmjs.com/package/globalrules-mcp) (stdio transport). The payment logic itself is unchanged from the main MCP server — already proven across 55+ real settled calls.

## LangChain / LangGraph (Python)

```bash
pip install langchain-mcp-adapters
```

```python
from langchain_mcp_adapters.client import MultiServerMCPClient

client = MultiServerMCPClient({
    "globalrules": {
        "command": "npx",
        "args": ["-y", "globalrules-mcp"],
        "transport": "stdio",
        "env": {"EVM_PRIVATE_KEY": "0x<your wallet private key>"},
    }
})
tools = await client.get_tools()
# pass `tools` straight into create_react_agent(...) or any LangGraph/LangChain agent
```

## CrewAI (Python)

```bash
pip install crewai-tools
```

```python
from crewai_tools import MCPServerAdapter
from crewai import Agent

server_params = {
    "command": "npx",
    "args": ["-y", "globalrules-mcp"],
    "env": {"EVM_PRIVATE_KEY": "0x<your wallet private key>"},
}

with MCPServerAdapter(server_params) as tools:
    agent = Agent(
        role="Travel/relocation/compliance assistant",
        goal="Answer questions about country-specific rules (VAT, holidays, visas, tipping, business hours...)",
        tools=tools,
    )
```

## Any other MCP-compatible framework

Since `globalrules-mcp` is a standard stdio MCP server, any framework or runtime with MCP support (Claude Desktop/Code, OpenAI Agents SDK, AutoGen, custom MCP clients, etc.) can use the exact same config shown in the main [README](./README.md#setup-claude-desktop) — just swap the client wiring for whatever your framework expects.

## Why install directly instead of relying on marketplace discovery

Marketplace/Bazaar semantic search depends on your agent's runtime doing a live lookup and picking GlobalRules out of thousands of listed resources at query time — as of today that traffic is dominated by indexing/scanning bots, not real production agent demand. Installing the tool directly into your agent means every call it makes is a real, intentional call with real settlement the moment you deploy — no discovery step, no ranking, no luck required.

Fund a wallet in 2 minutes: see the "throwaway $5 wallet" section in the main [README](./README.md#try-it-in-2-minutes-with-a-throwaway-5-wallet).
