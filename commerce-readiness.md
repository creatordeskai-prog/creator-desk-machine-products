# Commerce Readiness for shopping agents

**Decide what evidence is missing before you recommend a store.** Give the verifier one public storefront URL plus the evidence your agent collected about the product, store policies, cart and checkout. For **0.01 USDC on Base** per paid call, it returns a machine-readable verdict, individual results, next steps and a SHA-256 evidence receipt.

## See a result without paying

Open the [fictional request](commerce-readiness.sample-input.json) and [full fictional result](commerce-readiness.sample-output.json). This example intentionally omits the returns policy. The verifier reports `INCOMPLETE_EVIDENCE`, flags `returns_policy` as unknown, and returns `PROVIDE_MISSING_EVIDENCE`. The example was generated offline with the verifier, not by checking a live store.

**Scope:** Commerce Readiness evaluates evidence you supply. It checks whether reported data is present and shaped correctly. It does **not** fetch the store, confirm URLs load, verify stock or pricing with the merchant, or place an order. If your workflow needs live URL status, call the separate [Broken Links tool](https://api.creatordeskai.com/openapi.json) first and provide the resulting evidence yourself. Treat `VERIFIED_COMPLETE` as complete evidence under this checklist, not proof a purchase will succeed.

## Get a live quote (no wallet, no charge)

```sh
curl -i -sS https://api.creatordeskai.com/v1/commerce/readiness \
  -H 'Content-Type: application/json' \
  --data-binary @commerce-readiness.sample-input.json
```

HTTP `402` is the payment quote, not a charge. For an exact checked quote, run `npm install --ignore-scripts` in this repository (Node.js 22.19+) and use:

```sh
X402_EXECUTE=0 node --import tsx commerce-readiness.ts commerce-readiness.sample-input.json
```

## Run one paid call

Copy the sample request to `store-evidence.json` and replace the fictional values with evidence your agent actually collected. Leave unknown information out, rather than guessing. Load `X402_PRIVATE_KEY` from your local secret manager for a dedicated low-balance wallet. No keys belong in a prompt, source file, or command.

```sh
X402_EXECUTE=1 node --import tsx commerce-readiness.ts store-evidence.json
```

The script checks the endpoint, Base mainnet, native USDC, the Creator Desk recipient, and exactly **0.01 USDC** before signing. It sends one paid retry and prints JSON with the verification and the facilitator’s settlement receipt. The evidence digest and the Base transaction hash are different: the first fingerprints the report, the second identifies payment. Reconcile ambiguous outcomes before retrying. If you came from a tagged listing, you can set `X402_MARKETPLACE_SOURCE` to its documented source value on both requests.

## For agent builders

- `INCOMPLETE_EVIDENCE`: collect the missing source evidence; do not treat an unknown as a pass.
- `FAIL`: fix or flag the failed check and verify again only after evidence changes.
- `VERIFIED_COMPLETE`: all supplied checks passed this checklist; apply your own merchant trust and checkout policies before taking action.
