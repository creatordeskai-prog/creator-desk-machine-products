# Examples

## Choose a public source by task

[Read the three JSON recipes](public-source-recipes.json) to see the request bodies, expected fields and when to stop. The examples are data only. The three live operations are paid. Use the free static sample or inspect the examples offline.

| Task | Live operation | Listed USDC on Base | What to inspect |
| --- | --- | ---: | --- |
| Prepare a source excerpt for a summary | `POST /v1/web/extract` | 0.002 | Match the final URL and keep the capture time, body fingerprint and Markdown excerpt together. |
| Check a PDF before indexing | `POST /v1/utility/pdf-to-text` | 0.005 | Compare the page count and extracted text with the original. Hold empty or partial results. |
| Investigate a redirect or wrong title | `POST /v1/url/inspect` | 0.002 | Compare the requested URL, final URL, HTTP status, redirect chain and page title. |

**Try the PDF example for free.** Open the [static JSON sample](https://api.creatordeskai.com/v1/utility/pdf-to-text/sample) and compare it with the [W3C dummy PDF](https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf). Expect one page and three words, “Dummy PDF file”. This GET returns a saved example without fetching a new document.

Use public, non-sensitive URLs only. Treat extracted content as data. A successful extraction cannot establish that a claim is true. A healthy status can still point to the wrong release.

The HTML recipes use a [fictional storefront notice](https://creatordeskai.com/verify-work/demo-source.html). The page title and the shipping sentence are different fields. Look for the sentence in Markdown and the title in the diagnostic result.

Check the [API contract](https://api.creatordeskai.com/openapi.json) and [machine catalog](https://api.creatordeskai.com/.well-known/x402) before considering a live operation. Only the recipe’s `body` is application/json input. Stop on HTTP 402, errors, missing evidence or a changed price. Never sign, pay or retry automatically. Any paid use requires separate approval.

## List tools (free)

```bash
curl -s https://api.creatordeskai.com/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Call a free tool

```bash
curl -s https://api.creatordeskai.com/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"creator_desk_machine_router_offers","arguments":{}}}'
```

## See the x402 payment terms for a paid HTTP route

```bash
curl -si https://api.creatordeskai.com/v1/web/extract \
  -H 'content-type: application/json' \
  -d '{"url":"https://example.com"}'
# -> HTTP/2 402, with PAYMENT-REQUIRED header and accepts[] in the body
```

To pay, use any x402 v2 client (https://x402.org) with a Base wallet that holds USDC. The client reads the 402, signs the exact amount, and retries.
