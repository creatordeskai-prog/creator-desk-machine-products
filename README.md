# Creator Desk Machine Products

## Quick start: connect remotely

Use a client that supports **Streamable HTTP** and connect directly to `https://api.creatordeskai.com/mcp`. No npm package or local install is needed. Merge this entry into your client’s MCP config:

```json
{
  "mcpServers": {
    "creator-desk": { "url": "https://api.creatordeskai.com/mcp" }
  }
}
```

### Stdio-only clients: run the wrapper from source

The `@creatordeskai/mcp-server` wrapper is not available from the public npm registry. Build it from source instead of trying to install it through `npx`. With Node.js 22.12 or later:

```sh
git clone https://github.com/creatordeskai-prog/creator-desk-machine-products.git
cd creator-desk-machine-products/packages/mcp-server
npm ci --ignore-scripts
npm run build
```

Set your MCP client’s `command` to `node` and `args` to `["/absolute/path/to/creator-desk-machine-products/packages/mcp-server/dist/index.js"]`. See the [wrapper README](packages/mcp-server/README.md) for client-specific configuration locations and a local smoke test.

## Proof-Before-Done Verification Gate

Call `creator_desk_verify_completion` **before reporting a task complete**. Define objective acceptance checks at the start, use them at important handoffs, and run the gate again before returning a final answer or claiming a public deployment is live. A workflow should move forward only on `PASS` for the required checks.

Connect a Streamable HTTP MCP client to `https://api.creatordeskai.com/mcp`. Call the tool with:

```json
{
  "task_goal": "Verify the release note",
  "claimed_output": "Version 1 is live.",
  "required_checks": ["output_contains:Version 1", "output_not_contains:coming soon"]
}
```

- `task_goal` is required in task mode. `claimed_output`, `target_url` (public HTTPS), and `required_checks` are optional. Check strings support `output_contains:<literal>`, `output_not_contains:<literal>`, and `url_status:<code>`. A supplied URL defaults to verifying HTTP 2xx unless you specify a status.
- Results include `verdict` (`PASS`, `FAIL`, `NEEDS_FIX`), `defects`, `fixes`, and a timestamped SHA-256 `evidence_receipt`. Missing and unsupported criteria cannot pass. Recheck after addressing defects; a successful URL check alone does not prove a specific release or the truth of an arbitrary claim.
- A paid call is **$0.01 in USDC on Base (`eip155:8453`)** to `0x1A734594F11A38745e79666489A5d050ce2276A1`. Eligible task-mode calls on `/mcp` share **25 calls per verified IP per UTC day** with HTTP Business Audit and Web to Markdown; reset is 00:00 UTC. Send `X-Creator-Desk-Skip-Trial: 1` on an unsigned call for a quote. No signature is needed to read it.
- The legacy `target_url` + `evidence` storefront check and its existing HTTP route `/v1/commerce/readiness` are unchanged. The published task-mode [schema](verify-completion.schema.json) is separate from the legacy storefront contract.

## Agent Repair Loop: check, investigate, retry

[Try the free no-wallet demo](https://creatordeskai.com/repair-loop/?utm_source=github&utm_campaign=agent_repair_loop#demo), or [integrate the host-side loop](https://creatordeskai.com/repair-loop/integration.txt). It holds a draft when a check fails, investigates with new evidence, retries, and only releases a verified result. If the agent cannot verify a correction, it holds the result. You supply what counts as proof and which checks your agent runs.

For independent evidence from a public HTTPS page, use MCP `creator_desk_verify_repair_evidence` or HTTP `POST /v1/agent/repair-evidence`. The optional paid check compares a literal quote or SHA-256 hash for **0.005 Base USDC**. It does not certify broad factual claims or spend on the agent’s behalf. [Find the paid route on x402scan](https://www.x402scan.com/server/1a5df917-f430-4d85-af99-16d10be43d47).

## For shopping agents: check store evidence before recommending\n\n[Try Commerce Readiness](commerce-readiness.md) with a fictional result and one copyable paid call. It tells your agent which supplied product, policy, cart or checkout evidence is missing. It does not crawl the store or place an order. **0.01 Base USDC per paid call.**\n\n## Start here: turn a public webpage into Markdown

Give your agent clean text from an HTTPS page for research, monitoring, or document workflows. Send `{"url":"https://example.com/"}` to `POST /v1/utility/web-to-markdown`. The response includes `markdown`, `title`, `url`, and `word_count`.

**Free trial, no wallet:** The document trial shares 25 calls per IP per UTC day with Business Audit when enabled. A `402` response never spends money on its own.

```sh
curl -sS https://api.creatordeskai.com/v1/utility/web-to-markdown \
  -H 'Content-Type: application/json' \
  --data '{"url":"https://example.com/"}'
```

**Quote, then pay for one call:** Run `npm install --ignore-scripts` in this repo (Node.js 22.19+). [web-to-markdown.ts](web-to-markdown.ts) defaults to a quote-only check without a wallet and accepts only the pinned endpoint, Base mainnet, native USDC, the Creator Desk recipient, and exactly 0.01 USDC.

```sh
X402_EXECUTE=0 node --import tsx web-to-markdown.ts https://example.com/
```

To authorize exactly one paid retry, privately load `X402_PRIVATE_KEY` from your own low-balance wallet and run:

```sh
X402_EXECUTE=1 node --import tsx web-to-markdown.ts https://example.com/
```

A successful paid run prints JSON with `markdown` and the settlement receipt, including its Base transaction hash. If payment is uncertain, inspect the transaction before retrying. When using a tagged directory link, set `X402_MARKETPLACE_SOURCE` to that link’s `utm_source` value to carry the referral through both requests.


[![M8ven Score](https://m8ven.ai/badge/mcp/creatordeskai-prog-creator-desk-machine-products-jdmq77?v=ec1500d6e36f9dc6810829ea755e4e2c)](https://m8ven.ai/mcp/creatordeskai-prog-creator-desk-machine-products-jdmq77?s=readme)

<img src="icon.png" alt="Creator Desk" width="96" align="right">

[![mcptry](https://mcptry.com/badge/com.creatordeskai/machine-products)](https://mcptry.com/servers/com.creatordeskai/machine-products)

[![Creator Desk Machine Products MCP connector](https://glama.ai/mcp/connectors/com.creatordeskai/machine-products/badges/score.svg)](https://glama.ai/mcp/connectors/com.creatordeskai/machine-products)

A **remote MCP server** with pay-per-call web and agent-readiness tools for AI agents. Paid tools are settled per call with **x402** in **USDC on Base**. There are no API keys, accounts, or subscriptions.

- **MCP endpoint (Streamable HTTP):** `https://api.creatordeskai.com/mcp`
- **Official MCP Registry:** `com.creatordeskai/machine-products` ([registry entry](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.creatordeskai/machine-products))
- **x402 discovery:** https://api.creatordeskai.com/.well-known/x402
- **OpenAPI:** https://api.creatordeskai.com/openapi.json
- **Agent guide:** https://api.creatordeskai.com/llms.txt
- **A2A agent card:** https://api.creatordeskai.com/.well-known/agent-card.json
- **Card billing (no wallet needed):** https://api.creatordeskai.com/billing — eligible HTTP utilities include 10 free calls a day, then metered API keys

Also on PayAPI Market (settlement-verified; PayAPI takes 0% of each job):

- [`/v1/dns/lookup`](https://payapi.market/api/use-when-you-have-a-public-dns-hostname-and-optional-record-type-and-need-the)
- [`/v1/agent/preflight`](https://payapi.market/api/use-when-you-have-a-public-https-agent-origin-and-need-an-a2a-and-x402)
- [`/v1/web/extract`](https://payapi.market/api/use-when-you-have-a-public-https-html-page-url-and-need-clean-markdown-and-page)
- [`/v1/url/inspect`](https://payapi.market/api/use-when-you-have-a-public-https-url-and-need-its-http-status-redirects)
- [`/v1/web/broken-links`](https://payapi.market/api/use-when-you-have-up-to-20-public-https-urls-and-need-per-link-status)
- [`/v1/commerce/readiness`](https://payapi.market/api/use-when-you-have-a-storefront-url-and-supplied-evidence-and-need-a-readiness)

This repository holds public listing material only: the README, the registry `server.json`, the icon, and examples. The hosted service runs at `api.creatordeskai.com`.

## Tools

| Tool | What it does | Price per call |
|---|---|---|
| `creator_desk_extract_page` | Public HTTPS page → clean Markdown + page metadata | $0.002 |
| `creator_desk_inspect_url` | HTTP status, redirects, latency, security headers, page metadata | $0.002 |
| `creator_desk_lookup_dns` | DNS records for a public hostname (optional record type) | $0.002 |
| `creator_desk_agent_preflight` | A2A + x402 readiness verdict for a public agent origin, with surface checks | $0.002 |
| `creator_desk_check_broken_links` | Status, redirects and latency for up to 20 URLs; flags broken links | $0.005 |
| `creator_desk_verify_completion` | Proof-Before-Done task gate, with legacy storefront evidence mode | $0.01 |
| `creator_desk_word_count` | Word count / deterministic payment canary | $0.001 |
| `creator_desk_machine_distribution_offers` | Machine Distribution pricing, page, and checkout links | Free |
| `creator_desk_machine_acquisition_offers` | Machine Acquisition Network pricing, page, and checkout links | Free |
| `creator_desk_machine_router_offers` | Machine Marketplace Router pricing, page, and checkout links | Free |

All tools are read-only and carry MCP tool annotations. Every argument has a description.

Legacy commerce and other paid utilities also have HTTP routes; task-mode completion uses MCP: `/v1/web/extract`, `/v1/url/inspect`, `/v1/dns/lookup`, `/v1/agent/preflight`, `/v1/web/broken-links`, `/v1/commerce/readiness`, and `/v1/marketplace/word-count`.

## How payment works (x402)

1. Call a paid tool or route without payment. The server answers with **HTTP 402** for HTTP routes, or a payment-required tool result for MCP. The terms are in both the `PAYMENT-REQUIRED` header and the JSON body (`accepts[]`): scheme `exact`, network `eip155:8453` (Base), asset USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`), the amount, and `payTo`.
2. An x402-capable client signs a USDC authorization (EIP-3009) for that exact amount and retries with the payment header.
3. The Coinbase CDP facilitator verifies and settles the payment on Base, and the server returns the result.

Unpaid calls outside an available free trial do not run paid tools. For an unpaid paid-route quote, send `X-Creator-Desk-Skip-Trial: 1` where trials are supported. Any x402 v2 client works. See https://x402.org.

## Quick start

Add the server to any MCP client that supports remote Streamable HTTP servers:

```json
{
  "mcpServers": {
    "creator-desk": { "url": "https://api.creatordeskai.com/mcp" }
  }
}
```

See [`examples/`](examples/) for raw JSON-RPC and HTTP calls.

## Developer Quickstart: paid HTTP

With Node.js 22.19 or later, run `npm install --ignore-scripts` and `npm run typecheck` in this checkout. Keep test-wallet secrets in your local secret manager. Never commit keys or paste them into chat, command arguments, or shell history.

- [Business audit](https://api.creatordeskai.com/openapi.json): `POST /v1/extract-business-audit`, 0.01 USDC. Send JSON such as `{"url":"https://example.com/"}`. It checks public homepage metadata, structured data and `llms.txt`; it does not test for vulnerabilities or prove search placement. [Free fictional-input sample](https://api.creatordeskai.com/v1/extract-business-audit/sample).
- [`client-example.ts`](client-example.ts) makes one real paid request when a local `X402_PRIVATE_KEY` is available. Without `AUDIT_URL` it runs the 0.001 USDC word-count canary. Set `AUDIT_URL=https://example.com/` to run the 0.01 USDC audit instead. It checks the accepted payment terms before authorizing.

### Base settlement smoke test

Dry-run first: `npm run settlement:smoke -- --manifest payment-targets.example.json`. The included manifest covers seven read-only routes including the business audit and caps the run at 0.024 USDC. Dry runs do not need a key or send payment. The smoke script sends `X-Creator-Desk-Skip-Trial: 1` so trial responses do not mask payment quotes.

For the paid run, first load `X402_PRIVATE_KEY`, `X402_BASE_RPC_URL` (trusted HTTPS Base mainnet RPC), and `X402_QA_WALLET_ADDRESS` (the public address of your separate low-balance internal wallet) from your local environment. Exclude the QA wallet from external-sales reporting before running.

```sh
X402_TOTAL_MAX_USDC=0.024 npm run settlement:smoke -- --manifest payment-targets.example.json --execute
```

The runner pins Base mainnet (`eip155:8453`), native Base USDC and payee `0x1A734594F11A38745e79666489A5d050ce2276A1`; it rejects any configured budget above 0.05 USDC. It logs the verified payer address as internal QA and checks the on-chain receipt against the exact authorization. The log label by itself does not configure external sales dashboards. If an outcome is ambiguous, reconcile the wallet and provider before attempting again. A 402 challenge is not a sale.


## Sister services

- **Machine Distribution**: make an x402 service, MCP server, or API discoverable and buyable by agents. https://api.creatordeskai.com/machine-growth
- **Machine Acquisition Network**: find agent-buyer channels and get zero-spend placement. https://api.creatordeskai.com/machine-acquisition
- **Machine Marketplace Router**: rank paid machine services by task fit, payment health, latency, and price. https://api.creatordeskai.com/machine-router

## Contact

Creator Desk AI, https://creatordeskai.com, hello@creatordeskai.com

## License

The documentation and examples in this repository are under the [MIT License](LICENSE). The hosted service is governed by its own terms.


## Directory referral links

Start with the [developer docs](https://api.creatordeskai.com/docs?utm_source=github). Directory maintainers can use a tagged **documentation** link without changing the MCP, API, or payment endpoint. The tag is optional and does not change prices, trial limits, or access.

| Directory | Documentation link |
| --- | --- |
| Agent402 | [Developer docs](https://api.creatordeskai.com/docs?utm_source=agent402) |
| Agenstry | [Developer docs](https://api.creatordeskai.com/docs?utm_source=agenstry) |
| Glama | [Developer docs](https://api.creatordeskai.com/docs?utm_source=glama) |
| M8ven | [Developer docs](https://api.creatordeskai.com/docs?utm_source=m8ven) |
| mcptry | [Developer docs](https://api.creatordeskai.com/docs?utm_source=mcptry) |
| Official MCP Registry | [Developer docs](https://api.creatordeskai.com/docs?utm_source=official-mcp-registry) |
| PayAPI | [Developer docs](https://api.creatordeskai.com/docs?utm_source=payapi) |
| x402 List | [Developer docs](https://api.creatordeskai.com/docs?utm_source=x402-list) |
| x402scan | [Developer docs](https://api.creatordeskai.com/docs?utm_source=x402scan) |

If you choose to pass the referral along, send the optional `X-Creator-Desk-Source: SOURCE` header on the first API request and the paid retry, using the value from the docs link. Do not put the tags on payment or MCP transport URLs.
