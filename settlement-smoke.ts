/**
 * Manual QA only. Default: unpaid x402 preflight; no wallet key or RPC needed.
 * Execute: signs and sends up to one paid request per reviewed route, sequentially.
 * Never run a manifest containing mutating endpoints or customer data.
 * Node 20+; use the repository's pinned @x402/core, @x402/fetch, @x402/evm, viem.
 * X402_EXPECTED_PAY_TO=<independently verified merchant address>
 * X402_TOTAL_MAX_USDC=0.024  (default; 0.05 USDC hard ceiling)
 * For --execute only, supply X402_PRIVATE_KEY and X402_BASE_RPC_URL via local
 * secrets/environment, never a shell command line, manifest, log, or Git.
 * A successful run is internal QA, never an external customer sale.
 */
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { x402Client, decodePaymentResponseHeader, type PaymentRequired } from "@x402/fetch";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { createPublicClient, formatUnits, http, isAddress, parseAbi, parseEventLogs, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";

const ORIGIN = "https://api.creatordeskai.com";
const NETWORK = "eip155:8453";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
const MERCHANT = "0x1A734594F11A38745e79666489A5d050ce2276A1";
const MAX_RUN = 50_000n;
const MAX_TARGETS = 160;
const USDC_ABI = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)",
]);
type Target = { id: string; method: "GET" | "POST"; url: URL; max: bigint; body?: string; requestId: string };
type Plan = { target: Target; challenge: PaymentRequired; amount: bigint; fingerprint: string };
type Outcome = { id: string; transaction: Hex; explorer: string; amountUsdc: string; block: string };

function check(test: unknown, message: string): asserts test {
  if (!test) throw new Error(message);
}
function asObject(value: unknown): Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value), "Expected a JSON object.");
  return value as Record<string, unknown>;
}
function atomic(value: unknown, label: string): bigint {
  check(typeof value === "string" && /^(?:0|[1-9]\d{0,5})(?:\.\d{1,6})?$/.test(value),
    label + " must be a decimal USDC string with no more than six decimal places.");
  const [whole, fraction = ""] = value.split(".");
  const n = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0"));
  check(n > 0n && n <= MAX_RUN, label + " must be greater than 0 and at most 0.05 USDC.");
  return n;
}
function address(value: unknown, label: string): Address {
  check(typeof value === "string" && isAddress(value, { strict: false }), label + " must be an EVM address.");
  check(!/^0x0{40}$/i.test(value), label + " cannot be the zero address.");
  return value.toLowerCase() as Address;
}
function loadTarget(raw: unknown): Target {
  const x = asObject(raw);
  check(Object.keys(x).every((k) => ["id", "method", "path", "maxUsdc", "body"].includes(k)),
    "Unknown manifest field. Only id, method, path, maxUsdc, and body are accepted.");
  check(typeof x.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(x.id), "Invalid manifest route ID.");
  check(x.method === "GET" || x.method === "POST", x.id + ": use GET or POST.");
  check(typeof x.path === "string" && x.path.length <= 12_000 &&
    /^\/[a-zA-Z0-9][a-zA-Z0-9._/\-]*(?:\?[^#\s\\]*)?$/.test(x.path), x.id + ": expected an exact relative URL path.");
  const url = new URL(x.path, ORIGIN);
  check(url.origin === ORIGIN && url.href === ORIGIN + x.path &&
    !url.pathname.includes("//") && !url.pathname.split("/").some(p => p === "." || p === ".."),
    x.id + ": the route must not be normalized or redirected.");
  check(x.method === "POST" ? "body" in x : !("body" in x), x.id + ": specify a JSON body only for POST.");
  const body = x.method === "POST" ? JSON.stringify(x.body) : undefined;
  check(body === undefined || Buffer.byteLength(body, "utf-8") <= 32_768, x.id + ": body exceeds 32 KiB.");
  return { id: x.id, method: x.method, url, body, max: atomic(x.maxUsdc, x.id + " maxUsdc"), requestId: randomUUID() };
}
function emit(event: string, details: Record<string, unknown>) {
  console.log(JSON.stringify({ event, classification: "internal_wallet_qa_not_customer_sale", ...details }));
}
function request(target: Target, signed?: string): Promise<Response> {
  const headers = new Headers({
    Accept: "application/json",
    "X-CreatorDesk-QA-Run": target.requestId,
  });
  if (target.body !== undefined) headers.set("Content-Type", "application/json");
  // Payment QA must request a paid quote even if an HTTP trial is available.
  headers.set("X-Creator-Desk-Skip-Trial", "1");
  if (signed) headers.set("PAYMENT-SIGNATURE", signed);
  return fetch(target.url, {
    method: target.method, body: target.body, headers, redirect: "manual", cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
}
async function plan(target: Target, merchant: Address): Promise<Plan> {
  let response: Response;
  try { response = await request(target); }
  catch { throw new Error(target.id + ": unpaid network request failed."); }
  const raw = response.headers.get("PAYMENT-REQUIRED");
  if (response.body) void response.body.cancel().catch(() => {});
  check(response.status === 402 && raw && raw.length <= 32_768,
    target.id + ": expected HTTP 402 with a bounded PAYMENT-REQUIRED header; got HTTP " + response.status + ".");
  let original: PaymentRequired;
  try { original = decodePaymentRequiredHeader(raw); }
  catch { throw new Error(target.id + ": invalid PAYMENT-REQUIRED header."); }
  check(original.x402Version === 2 && Array.isArray(original.accepts),
    target.id + ": only x402 v2 is permitted.");
  check(original.resource && typeof original.resource.url === "string", target.id + ": challenge omitted the resource.");
  let declared: URL;
  try { declared = new URL(original.resource.url); }
  catch { throw new Error(target.id + ": challenge resource is not an absolute URL."); }
  check(declared.origin === ORIGIN && declared.pathname === target.url.pathname &&
    (declared.search === "" || declared.search === target.url.search) &&
    !declared.username && !declared.password && !declared.hash,
    target.id + ": challenge resource does not match the reviewed URL.");
  const matches = original.accepts.filter((r) => r && r.scheme === "exact" && r.network === NETWORK &&
    typeof r.asset === "string" && r.asset.toLowerCase() === USDC.toLowerCase() &&
    typeof r.payTo === "string" && r.payTo.toLowerCase() === merchant);
  check(matches.length === 1, target.id + ": expected precisely one matching Base mainnet USDC payment to the pinned merchant.");
  const r = matches[0];
  check(typeof r.amount === "string" && /^[1-9]\d{0,11}$/.test(r.amount), target.id + ": invalid atomic amount.");
  const amount = BigInt(r.amount);
  check(amount <= target.max, target.id + ": advertised price exceeds the reviewed per-route cap.");
  check(Number.isSafeInteger(r.maxTimeoutSeconds) && r.maxTimeoutSeconds >= 1 && r.maxTimeoutSeconds <= 600,
    target.id + ": unexpected authorization lifetime.");
  const extra = asObject(r.extra);
  check((extra.assetTransferMethod === undefined || extra.assetTransferMethod === "eip3009") &&
    extra.name === "USD Coin" && extra.version === "2",
    target.id + ": only canonical Base USDC EIP-3009 is supported; no Permit2 approvals or alternative domains.");
  // Deliberately do not pass server-supplied extensions or unreviewed extra fields to the signer.
  const accepted = {
    scheme: "exact", network: NETWORK, asset: r.asset, amount: r.amount, payTo: r.payTo,
    maxTimeoutSeconds: r.maxTimeoutSeconds, extra: { name: "USD Coin", version: "2",
      ...(extra.assetTransferMethod === "eip3009" ? { assetTransferMethod: "eip3009" } : {}) },
  } as const;
  const challenge = { x402Version: 2, resource: { url: declared.href }, accepts: [accepted] };
  return { target, challenge, amount, fingerprint: JSON.stringify(challenge) };
}
async function run() {
  const { values } = parseArgs({
    options: { help: { type: "boolean" }, manifest: { type: "string" }, execute: { type: "boolean" } },
    strict: true, allowPositionals: false,
  });
  if (values.help) {
    console.log("Usage: node --import tsx settlement-smoke.ts --manifest payment-targets.json [--execute]");
    return;
  }
  const execute = values.execute === true;
  check(values.manifest, "A reviewed --manifest file is required. Use --help.");
  const merchant = address(MERCHANT, "Pinned merchant");
  check(!process.env.X402_EXPECTED_PAY_TO || address(process.env.X402_EXPECTED_PAY_TO, "X402_EXPECTED_PAY_TO") === merchant,
    "X402_EXPECTED_PAY_TO must match the pinned Creator Desk merchant.");
  const max = atomic(process.env.X402_TOTAL_MAX_USDC ?? "0.024", "X402_TOTAL_MAX_USDC");
  let raw: string;
  try { raw = await readFile(values.manifest, "utf8"); }
  catch { throw new Error("Could not read manifest file."); }
  check(Buffer.byteLength(raw, "utf-8") <= 1_000_000, "Manifest must be at most 1 MB.");
  let doc: Record<string, unknown>;
  try { doc = asObject(JSON.parse(raw)); }
  catch { throw new Error("Manifest is not a valid JSON object."); }
  check(Object.keys(doc).length === 1 && Array.isArray(doc.targets) &&
    doc.targets.length > 0 && doc.targets.length <= MAX_TARGETS,
    "Manifest requires exactly one targets property with 1 to 160 reviewed routes.");
  const targets = doc.targets.map(loadTarget);
  check(new Set(targets.map(x => x.id)).size === targets.length, "Duplicate route IDs.");
  check(new Set(targets.map(x => x.method + " " + x.url.pathname)).size === targets.length,
    "Duplicate method/path entries, even with a different body or query.");
  for (const target of targets) {
    check(target.max <= max, target.id + ": a per-route cap exceeds the run cap.");
  }

  check(targets.reduce((sum, target) => sum + target.max, 0n) <= max, "Manifest per-route caps exceed the run cap.");

  let plannedTotal = 0n;
  const reviewed: Plan[] = [];
  emit("preflight_started", { execute, routes: targets.length, network: NETWORK, asset: USDC, merchant, capUsdc: formatUnits(max, 6) });
  for (const target of targets) {
    const p = await plan(target, merchant);
    plannedTotal += p.amount;
    check(plannedTotal <= max, "Advertised preflight total exceeds the run cap.");
    reviewed.push(p);
    emit("unpaid_http_402", {
      id: target.id, method: target.method, path: target.url.pathname,
      priceUsdc: formatUnits(p.amount, 6), routeCapUsdc: formatUnits(target.max, 6), status: 402,
    });
  }
  if (!execute) {
    emit("preflight_only_no_signatures_no_transfers", { plannedTotalUsdc: formatUnits(plannedTotal, 6), routes: reviewed.length });
    return;
  }

  const privateKey = process.env.X402_PRIVATE_KEY;
  check(privateKey && /^0x[0-9a-fA-F]{64}$/.test(privateKey), "A valid X402_PRIVATE_KEY secret is required with --execute.");
  let rpcUrl: URL;
  try { rpcUrl = new URL(process.env.X402_BASE_RPC_URL ?? ""); }
  catch { throw new Error("Set X402_BASE_RPC_URL to a trusted Base mainnet HTTPS RPC."); }
  check(rpcUrl.protocol === "https:" && !rpcUrl.username && !rpcUrl.password && !rpcUrl.hash,
    "X402_BASE_RPC_URL must use HTTPS without embedded user credentials or fragments.");
  const chain = createPublicClient({
    chain: base,
    transport: http(rpcUrl.href, { retryCount: 0, timeout: 15_000, fetchOptions: { redirect: "error" } }),
  });
  let account: ReturnType<typeof privateKeyToAccount>;
  try { account = privateKeyToAccount(privateKey as Hex); }
  catch { throw new Error("X402_PRIVATE_KEY could not initialize a wallet."); }
  const payer = address(account.address, "QA payer");
  check(payer !== merchant, "Use a separate QA payer wallet. The merchant must not pay itself.");
  check(payer === address(process.env.X402_QA_WALLET_ADDRESS, "X402_QA_WALLET_ADDRESS"),
    "X402_QA_WALLET_ADDRESS must match the wallet derived from the local key.");
  emit("internal_qa_wallet_verified", { payer, merchant, network: NETWORK, plannedTotalUsdc: formatUnits(plannedTotal, 6) });
  try {
    check(await chain.getChainId() === 8453, "RPC was not Base mainnet.");
    check(await chain.readContract({ address: USDC, abi: USDC_ABI, functionName: "balanceOf", args: [payer] }) >= plannedTotal,
      "Wallet USDC balance is below the checked total.");
  } catch { throw new Error("Could not verify Base mainnet RPC and sufficient USDC balance. No payment sent."); }
  const client = new x402Client().register(NETWORK, new ExactEvmScheme(account));
  const outcomes: Outcome[] = [];
  let committed = 0n;
  try {
    for (const expected of reviewed) {
      const { target } = expected;
      // Do not use the automatic-fetch wrapper: recheck exact authorization terms, then
      // sign once and make exactly one application-level paid request without redirects.
      const current = await plan(target, merchant);
      check(current.fingerprint === expected.fingerprint, target.id + ": payment requirements changed since preflight. Stopping without signing.");
      check(committed + current.amount <= max, target.id + ": run cap would be exceeded.");
      client.setSpendControls({ allowedAssets: [{ network: NETWORK, asset: USDC,
        maxAmountPerPayment: target.max.toString() }] });
      const payload = await client.createPaymentPayload(current.challenge);
      const auth = asObject(payload.payload.authorization);
      const signature = payload.payload.signature;
      const nonce = auth.nonce;
      check(payload.x402Version === 2 && payload.accepted.scheme === "exact" &&
        payload.accepted.network === NETWORK && payload.accepted.asset.toLowerCase() === USDC.toLowerCase() &&
        payload.accepted.payTo.toLowerCase() === merchant && payload.accepted.amount === current.amount.toString() &&
        address(auth.from, "Authorization payer") === payer && address(auth.to, "Authorization recipient") === merchant &&
        String(auth.value) === current.amount.toString() && typeof nonce === "string" &&
        /^0x[0-9a-fA-F]{64}$/.test(nonce) && typeof signature === "string" &&
        /^0x[0-9a-fA-F]{130}$/.test(signature) && !payload.extensions,
        target.id + ": signed payload was not the reviewed USDC authorization.");
      const header = encodePaymentSignatureHeader(payload);
      committed += current.amount; // Reserve immediately; rollback/retry is unsafe if delivery is uncertain.
      emit("authorized_request_about_to_submit", { id: target.id, amountUsdc: formatUnits(current.amount, 6), qaRequestId: target.requestId });
      let candidate: string | undefined;
      try {
        const paid = await request(target, header);
        const settlement = paid.headers.get("PAYMENT-RESPONSE");
        if (paid.body) void paid.body.cancel().catch(() => {});
        check(settlement && settlement.length <= 32_768, "No bounded PAYMENT-RESPONSE was returned (HTTP " + paid.status + ").");
        const receipt = decodePaymentResponseHeader(settlement);
        if (typeof receipt.transaction === "string" && /^0x[0-9a-fA-F]{64}$/.test(receipt.transaction)) candidate = receipt.transaction.toLowerCase();
        emit("provider_settlement_report", {
          id: target.id, httpStatus: paid.status, success: receipt.success === true,
          network: receipt.network === NETWORK ? NETWORK : "unexpected", transaction: candidate ?? null,
        });
        check(paid.ok && receipt.success === true && receipt.network === NETWORK && candidate,
          "The resource did not return both HTTP success and a successful Base settlement claim.");
        check(!receipt.payer || address(receipt.payer, "Reported payer") === payer, "Provider reported a different payer.");
        check(receipt.amount === undefined || receipt.amount === current.amount.toString(), "Provider reported a different amount.");
        const transaction = candidate as Hex;
        check(!outcomes.some((x) => x.transaction === transaction), "Provider returned a previously seen transaction hash.");
        const onChain = await chain.getTransactionReceipt({ hash: transaction });
        check(onChain.status === "success" && onChain.transactionHash.toLowerCase() === transaction, "Base did not confirm a successful matching receipt.");
        const tokenLogs = onChain.logs.filter(log => log.address.toLowerCase() === USDC.toLowerCase());
        const used = parseEventLogs({ abi: USDC_ABI, eventName: "AuthorizationUsed", logs: tokenLogs });
        check(used.filter(log => log.args.authorizer.toLowerCase() === payer &&
          log.args.nonce.toLowerCase() === nonce.toLowerCase()).length === 1,
          "Base receipt does not identify this specific wallet authorization nonce.");
        const logs = parseEventLogs({ abi: USDC_ABI, eventName: "Transfer", logs: tokenLogs });
        check(logs.filter(log => log.args.from.toLowerCase() === payer &&
          log.args.to.toLowerCase() === merchant && log.args.value === current.amount).length === 1,
          "Base receipt is missing an unambiguous matching USDC Transfer event.");
        const outcome = {
          id: target.id, transaction, explorer: "https://basescan.org/tx/" + transaction,
          amountUsdc: formatUnits(current.amount, 6), block: onChain.blockNumber.toString(),
        };
        outcomes.push(outcome);
        emit("settlement_verified", { ...outcome, payer, qaRequestId: target.requestId });
      } catch {
        emit("payment_outcome_unconfirmed_do_not_resubmit", {
          id: target.id, payer, merchant, amountUsdc: formatUnits(current.amount, 6), qaRequestId: target.requestId,
          transaction: candidate ?? null, explorer: candidate ? "https://basescan.org/tx/" + candidate : null,
          action: "Reconcile the wallet and provider before attempting again; the signed request may have settled.",
        });
        throw new Error(target.id + ": submitted payment could not be fully verified. Stopping.");
      }
    }
  } finally {
    emit("run_summary", {
      verified: outcomes.length, planned: reviewed.length, signedRequestCapCommittedUsdc: formatUnits(committed, 6),
      confirmedUsdc: formatUnits(outcomes.reduce((sum, result) => sum + atomic(result.amountUsdc, "verified amount"), 0n), 6),
    });
  }
}

run().catch((error: unknown) => {
  // Do not print RPC URLs, response bodies, manifest bodies, keys, or signatures.
  const message = error instanceof Error ? error.message : "Unexpected failure.";
  const trustedPrefix = /^(?:[a-zA-Z0-9_-]{1,80}: |A reviewed |A valid |Could not |Manifest |Duplicate |Advertised |X402_[A-Z_]+ |Set X402_|Use a separate |Unknown manifest field|Invalid manifest route ID)/;
  emit("stopped", { reason: trustedPrefix.test(message) && !/https?:\/\/|0x[0-9a-f]{64,}|PAYMENT-SIGNATURE/i.test(message) ? message.slice(0, 260) : "Validation, usage, or signer error. No automatic resume." });
  process.exitCode = 1;
});
