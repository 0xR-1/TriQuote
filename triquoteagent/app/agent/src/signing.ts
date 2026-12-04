import {
  JobDescription,
  NegotiationHandler,
  type NegotiationResult,
  type QuoteSigner,
} from "@bnbagent/sdk/erc8183";
import type { AssetId } from "@bnbagent/sdk/networks";
import {
  type TomlTable,
  loadStudioToml,
} from "@bnbagent/studio-runtime/config";
import {
  type SubmitResult,
  type Verdict,
  erc8183Network,
  get8183Client,
  settleWorkflow,
  submitWorkflow,
  verifySignedJob as verifySignedJobCore,
} from "@bnbagent/studio-runtime/erc8183";
import { usdPriceToAtomic } from "@bnbagent/studio-runtime/networks";
import {
  type ResolvedSellerPolicy,
  resolveSellerPolicy,
} from "@bnbagent/studio-runtime/policy";
import { getWallet } from "@bnbagent/studio-runtime/wallet";

const MAX_UINT256 = (1n << 256n) - 1n;

type StudioTomlLoader = () => TomlTable;
const defaultTomlLoader: StudioTomlLoader = () => loadStudioToml();
let tomlLoader: StudioTomlLoader = defaultTomlLoader;

export function _setStudioTomlLoader(loader: StudioTomlLoader | null): void {
  tomlLoader = loader ?? defaultTomlLoader;
  handler = null;
  handlerKey = null;
}

export interface NegotiationHandlerLike {
  negotiate(
    request: Record<string, unknown>,
    opts?: { price?: string; estimatedCompletionSeconds?: number },
  ): Promise<NegotiationResult> | NegotiationResult;
}

let handler: NegotiationHandlerLike | Promise<NegotiationHandlerLike> | null =
  null;
const INJECTED_HANDLER_KEY = Symbol("injected-handler");
let handlerKey: string | typeof INJECTED_HANDLER_KEY | null = null;

type RuntimeWallet = ReturnType<typeof getWallet>;
type SessionQuoteWallet = RuntimeWallet & {
  sessionQuoteSigner(): QuoteSigner;
};

export function negotiationSignerOptions(
  wallet: RuntimeWallet,
): { quoteSigner: QuoteSigner } | { walletProvider: RuntimeWallet } {
  const candidate = wallet as Partial<SessionQuoteWallet>;
  return typeof candidate.sessionQuoteSigner === "function"
    ? { quoteSigner: candidate.sessionQuoteSigner.call(wallet) }
    : { walletProvider: wallet };
}

export function _setNegotiationHandler(h: NegotiationHandlerLike | null): void {
  handler = h;
  handlerKey = h === null ? null : INJECTED_HANDLER_KEY;
}

function studioCfg(): TomlTable {
  try {
    return tomlLoader();
  } catch {

    return {};
  }
}

function erc8183Cfg(cfg: TomlTable = studioCfg()): Record<string, unknown> {
  const payments = (cfg.payments ?? {}) as Record<string, unknown>;
  return (payments.erc8183 ?? {}) as Record<string, unknown>;
}

export function commerceVerifyingContract(networkName: string): `0x${string}` {
  return erc8183Network(networkName).commerceContract as `0x${string}`;
}

export function priceBounds(): [bigint, bigint] {
  const cfg = erc8183Cfg();
  const raw = (key: string): bigint => {
    const value = cfg[key];
    const s = String(value ?? "").trim();
    if (typeof value !== "string" || !/^[0-9]+$/.test(s) || BigInt(s) > MAX_UINT256) {
      throw new Error(`[payments.erc8183].${key} must be an explicit uint256 amount in token base units.`);
    }
    return BigInt(s);
  };
  const lo = raw("min_price");
  const hi = raw("max_price");
  if (lo > hi) throw new Error("min_price must not exceed max_price");
  return [lo, hi];
}

export function listPrice(): bigint {
  const value = erc8183Cfg().price;
  const s = String(value ?? "").trim();
  if (typeof value !== "string" || !/^[0-9]+$/.test(s) || BigInt(s) > MAX_UINT256) {
    throw new Error("[payments.erc8183].price must be an explicit uint256 amount; use 0 for free work.");
  }
  return clampPrice(BigInt(s));
}

export function clampPrice(proposedWei: bigint): bigint {
  const [lo, hi] = priceBounds();
  if (proposedWei < lo || proposedWei > hi) {
    throw new Error(`[payments.erc8183].price ${proposedWei} is outside [min_price=${lo}, max_price=${hi}]; correct the configuration before quoting.`);
  }
  return proposedWei;
}

type MultiAssetClient = Parameters<
  typeof NegotiationHandler.fromErc8183ClientMulti
>[0];

interface HandlerPlan {
  readonly key: string;
  readonly source: ResolvedSellerPolicy["source"];
  readonly networkName: string;
  readonly chainId: number;
  readonly commerceContract: string;
  readonly ttl: number;
  readonly estimatedCompletionSeconds: number;
  readonly currency: string;
  readonly servicePrices: Partial<Record<AssetId, string>> | null;
}

function normalizeContractAddress(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new Error(`multi-asset ERC-8183 client ${field} is invalid`);
  }
  return value.toLowerCase();
}

function requireMultiAssetClient(
  client: unknown,
  plan: HandlerPlan,
): MultiAssetClient {
  if (client === null || typeof client !== "object") {
    throw new Error("multi-asset ERC-8183 client is unavailable");
  }
  const candidate = client as Record<string, unknown>;
  const network = candidate.network;
  if (network === null || typeof network !== "object") {
    throw new Error("multi-asset ERC-8183 client network is unavailable");
  }
  const networkRecord = network as Record<string, unknown>;
  if (networkRecord.chainId !== plan.chainId) {
    throw new Error("multi-asset ERC-8183 client chain mismatch");
  }
  const expectedCommerce = normalizeContractAddress(
    plan.commerceContract,
    "expected Commerce address",
  );
  if (
    normalizeContractAddress(
      networkRecord.commerceContract,
      "network Commerce address",
    ) !== expectedCommerce
  ) {
    throw new Error("multi-asset ERC-8183 client Commerce domain mismatch");
  }
  const commerce = candidate.commerce;
  if (commerce === null || typeof commerce !== "object") {
    throw new Error("multi-asset ERC-8183 client commerce is unavailable");
  }
  if (
    normalizeContractAddress(
      (commerce as Record<string, unknown>).address,
      "commerce.address",
    ) !== expectedCommerce
  ) {
    throw new Error("multi-asset ERC-8183 client Commerce domain mismatch");
  }
  if (typeof candidate.isPaymentTokenSupported !== "function") {
    throw new Error(
      "multi-asset ERC-8183 client isPaymentTokenSupported is unavailable",
    );
  }
  return client as MultiAssetClient;
}

function handlerPlan(
  cfg: TomlTable,
  resolved: ResolvedSellerPolicy,
): HandlerPlan {
  const railCfg = erc8183Cfg(cfg);
  const ttl = Number(railCfg.quote_ttl_seconds ?? 900);
  const estimatedCompletionSeconds = Number(
    railCfg.default_estimated_completion_seconds ?? 600,
  );
  const domain = erc8183Network(resolved.policy.network);
  let currency = "";
  let servicePrices: Partial<Record<AssetId, string>> | null = null;
  let policyFacts: readonly unknown[];

  if (resolved.source === "canonical") {
    if (resolved.policy.price.kind !== "usd") {
      throw new Error("canonical seller policy must use a USD price");
    }
    const priceUsd = resolved.policy.price.value;
    servicePrices = Object.fromEntries(
      resolved.policy.assets.map((assetId) => [
        assetId,
        usdPriceToAtomic(resolved.policy.network, assetId, priceUsd).toString(),
      ]),
    ) as Partial<Record<AssetId, string>>;
    policyFacts = [
      "canonical",
      priceUsd,
      [...resolved.policy.assets],
      Object.entries(servicePrices),
    ];
  } else {
    currency = String(railCfg.currency ?? "");
    policyFacts = ["legacy", currency, "servicePrice=0"];
  }

  const key = JSON.stringify({
    source: resolved.source,
    network: resolved.policy.network,
    policyFacts,
    ttl: String(ttl),
    estimatedCompletionSeconds: String(estimatedCompletionSeconds),
    chainId: domain.chainId,
    commerceContract: domain.commerceContract.toLowerCase(),
    routerContract: domain.routerContract.toLowerCase(),
    policyContract: domain.policyContract.toLowerCase(),
  });
  return {
    key,
    source: resolved.source,
    networkName: resolved.policy.network,
    chainId: domain.chainId,
    commerceContract: domain.commerceContract,
    ttl,
    estimatedCompletionSeconds,
    currency,
    servicePrices,
  };
}

async function getHandler(plan: HandlerPlan): Promise<NegotiationHandlerLike> {
  if (handlerKey === INJECTED_HANDLER_KEY && handler !== null) {
    return await handler;
  }
  if (handler === null || handlerKey !== plan.key) {
    const pending = (async (): Promise<NegotiationHandlerLike> => {
      const wallet = getWallet();

      if (plan.source === "canonical") {
        if (plan.servicePrices === null) {
          throw new Error("canonical seller handler has no service prices");
        }
        const client = requireMultiAssetClient(
          await get8183Client(plan.networkName),
          plan,
        );
        return NegotiationHandler.fromErc8183ClientMulti(client, {
          servicePrices: plan.servicePrices,
          estimatedCompletionSeconds: plan.estimatedCompletionSeconds,
          ...negotiationSignerOptions(wallet),
          quoteTtlSeconds: plan.ttl,
        });
      }

      return new NegotiationHandler({
        servicePrice: "0",
        currency: plan.currency,
        estimatedCompletionSeconds: plan.estimatedCompletionSeconds,
        ...negotiationSignerOptions(wallet),
        quoteTtlSeconds: plan.ttl,
        chainId: plan.chainId,
        verifyingContract: plan.commerceContract as `0x${string}`,
      });
    })();
    handler = pending;
    handlerKey = plan.key;
    try {
      return await pending;
    } catch (error) {

      if (handler === pending && handlerKey === plan.key) {
        handler = null;
        handlerKey = null;
      }
      throw error;
    }
  }
  return await handler;
}

export async function signQuote(
  request: Record<string, unknown>,
  clampedPriceWei?: bigint,
): Promise<Record<string, unknown>> {
  const cfg = studioCfg();
  const resolved = resolveSellerPolicy(cfg, "erc8183");
  const plan = handlerPlan(cfg, resolved);

  commerceVerifyingContract(plan.networkName);
  let legacyPriceWei = 0n;
  if (plan.source !== "canonical") {

    const configuredPriceWei = listPrice();
    legacyPriceWei = clampedPriceWei ?? configuredPriceWei;
    clampPrice(legacyPriceWei);
  }

  const activeHandler = await getHandler(plan);
  const result = await activeHandler.negotiate(
    request,
    plan.source === "canonical"
      ? { estimatedCompletionSeconds: plan.estimatedCompletionSeconds }
      : {
          price: String(legacyPriceWei),
          estimatedCompletionSeconds: plan.estimatedCompletionSeconds,
        },
  );

  if (result.accepted && (!result.negotiationHash || !result.providerSig)) {
    throw new Error(
      "quote accepted but provider_sig is missing (wallet sign failed); " +
        "refusing to relay an unsigned offer",
    );
  }

  return result.toDict();
}

export async function verifySignedJob(
  jobId: number,
  minimumRemainingSeconds = 0,
): Promise<Verdict> {
  return verifySignedJobCore(jobId, getWallet().address, {
    minimumRemainingSeconds,
  });
}

export async function jobSpec(jobId: number): Promise<JobDescription | null> {
  const client = await get8183Client();
  const job = await client.getJob(BigInt(jobId));
  return JobDescription.fromStr(job.description);
}

export async function submitResult(
  jobId: number,
  responseContent: string,
  metadata?: Record<string, unknown> | null,
): Promise<SubmitResult> {
  return submitWorkflow(jobId, responseContent, { metadata: metadata ?? null });
}

export async function settle(jobId: number): Promise<string> {
  return settleWorkflow(jobId, { action: "approve" });
}
