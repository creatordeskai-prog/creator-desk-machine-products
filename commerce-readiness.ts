import {
  decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader,
} from "@x402/core/http";
import { readFile } from "node:fs/promises";
import { x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const endpoint = "https://api.creatordeskai.com/v1/commerce/readiness";
const network = "eip155:8453";
const asset = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const payTo = "0x1a734594f11a38745e79666489a5d050ce2276a1";
const amount = "10000"; // 0.010000 Base USDC; reject any different price.
const evidenceFile = process.argv[2];
if (!evidenceFile) throw new Error("Pass a local evidence JSON file. Read commerce-readiness.md for the example.");
const body = await readFile(evidenceFile, "utf8");
if (Buffer.byteLength(body, "utf8") > 64 * 1024) throw new Error("Evidence JSON must be under 64 KB.");
const input = JSON.parse(body);
if (typeof input?.target_url !== "string" || !input.evidence ||
    typeof input.evidence !== "object" || Array.isArray(input.evidence)) {
  throw new Error("Provide a target_url and an evidence object.");
}
const url = new URL(input.target_url);
if (url.protocol !== "https:" || url.username || url.password || url.port) {
  throw new Error("Use a public HTTPS URL without credentials or a custom port.");
}
const source = process.env.X402_MARKETPLACE_SOURCE;
if (source && !/^(?:agent402|agenstry|glama|github|m8ven|mcptry|official-mcp-registry|payapi|x402-list|x402scan)$/.test(source)) {
  throw new Error("Unrecognized marketplace source label.");
}
const headers: Record<string, string> = {
  "Content-Type": "application/json", "X-Creator-Desk-Skip-Trial": "1",
  ...(source ? { "X-Creator-Desk-Source": source } : {}),
};
const init = {
  method: "POST", headers, body,
  redirect: "error" as const,
};
const quoteResponse = await fetch(endpoint, { ...init, signal: AbortSignal.timeout(30_000) });
const offer = quoteResponse.headers.get("PAYMENT-REQUIRED");
await quoteResponse.body?.cancel();
if (quoteResponse.status !== 402 || !offer) throw new Error(`Expected an x402 quote (got HTTP ${quoteResponse.status}); no payment signed.`);
const quote = decodePaymentRequiredHeader(offer);
if (quote.x402Version !== 2 || quote.resource?.url !== endpoint) {
  throw new Error("The quote did not identify the pinned x402 v2 endpoint.");
}
const accepts = quote.accepts.filter(r =>
  r.scheme === "exact" && r.network === network &&
  r.asset.toLowerCase() === asset && r.payTo.toLowerCase() === payTo && r.amount === amount &&
  (r.extra?.assetTransferMethod === undefined || r.extra.assetTransferMethod === "eip3009") &&
  r.extra?.name === "USD Coin" && r.extra?.version === "2",
);
if (accepts.length !== 1) throw new Error("Quote changed, is ambiguous, or failed the Base USDC checks; no payment signed.");
if (process.env.X402_EXECUTE !== "1") {
  console.log(JSON.stringify({ mode: "quote-only", endpoint, network, payTo, amount_usdc: "0.01", payment_sent: false }));
} else {
  // Load a dedicated, low-balance key locally. Never paste it into a prompt or command.
  const key = process.env.X402_PRIVATE_KEY;
  if (!key || !/^0x[0-9a-f]{64}$/i.test(key)) throw new Error("Set a local X402_PRIVATE_KEY to authorize one paid retry.");
  const account = privateKeyToAccount(key as `0x${string}`);
  const client = new x402Client().register(network, new ExactEvmScheme(account));
  const payment = await client.createPaymentPayload({ ...quote, accepts });
  // Exactly one paid retry. If its outcome is unclear, inspect the wallet before trying again.
  const response = await fetch(endpoint, {
    ...init, headers: { ...headers, "PAYMENT-SIGNATURE": encodePaymentSignatureHeader(payment) },
    signal: AbortSignal.timeout(60_000),
  });
  const receipt = response.headers.get("PAYMENT-RESPONSE");
  if (!response.ok || !receipt) throw new Error(`Unconfirmed result (HTTP ${response.status}); reconcile before retrying.`);
  const settlement = decodePaymentResponseHeader(receipt);
  if (!settlement.success || settlement.network !== network ||
      !/^0x[0-9a-f]{64}$/i.test(settlement.transaction) ||
      (settlement.amount !== undefined && settlement.amount !== amount) ||
      (settlement.payer && settlement.payer.toLowerCase() !== account.address.toLowerCase())) {
    throw new Error("Unexpected settlement receipt; reconcile before retrying.");
  }
  const output: unknown = await response.json();
  if (!output || typeof output !== "object" || !("verdict" in output) ||
      !["VERIFIED_COMPLETE", "FAIL", "INCOMPLETE_EVIDENCE"].includes(String(output.verdict)) ||
      !("evidence_receipt" in output)) {
    throw new Error(`Receipt ${settlement.transaction} received, but no understood verdict returned. Do not retry automatically.`);
  }
  console.log(JSON.stringify({ verification: output, settlement }));
}
