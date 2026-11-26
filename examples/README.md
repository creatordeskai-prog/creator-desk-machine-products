# Examples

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
