import type { ProviderRate } from "../../shared/platformAdmin";
import { estimatedActionCredits } from "../../shared/aiCredits";
import { generationModels } from "../../shared/modelCatalog";
import {
  estimateHiggsfield,
  HiggsfieldQuoteUnavailableError,
  HiggsfieldEstimateError,
} from "./higgsfield";
import {
  providerDiscount,
  seedanceDescriptionEstimate,
  type VideoPricingContext,
} from "./seedancePricing";
import { stableHash } from "./policy";

/** A provider cost snapshot is private. Only its retail credits reach customers. */
export async function providerRequestRate(
  rate: ProviderRate,
  endpoint: string,
  request: Record<string, unknown>,
  context?: VideoPricingContext
): Promise<ProviderRate> {
  let estimate: { costMicros: number; quotedAtMs: number };
  try {
    estimate = await estimateHiggsfield(endpoint, request);
  } catch (error) {
    const descriptionOnly = error instanceof HiggsfieldQuoteUnavailableError;
    const unavailable =
      error instanceof HiggsfieldEstimateError &&
      ([400, 404, 405, 429].includes(error.status) || error.status >= 500);
    // This fallback is for video only. Authentication, balance and
    // input-validation failures must still reach the caller.
    if (!descriptionOnly && !unavailable) throw error;
    const model = generationModels.find(
      m => m.kind === "video" && m.providerModel === endpoint
    );
    if (!model) throw error;

    // Prefer the provider's current token rates when its description matches
    // the reviewed formula. Otherwise use our known rates, not arbitrary prose.
    const liveDescription = descriptionOnly
      ? error.pricingDescription
      : undefined;
    const descriptions = [liveDescription, model.pricingNote].filter(
      (value): value is string => !!value
    );
    for (const description of descriptions) {
      const calculation = seedanceDescriptionEstimate(
        endpoint,
        request,
        description,
        rate,
        context
      );
      if (!calculation) continue;
      const { costMicros, ...pricingCalculation } = calculation;
      return {
        ...rate,
        perRequestUsd: costMicros / 1e6,
        estimatedCostMicros: costMicros,
        perSecondUsd: null,
        costBasis: "published_rate_estimate",
        quotedAtMs: Date.now(),
        pricingCalculation,
        pricingVersion: `higgsfield-formula-${stableHash(description).slice(0, 16)}`,
        requestHash: stableHash({ endpoint, request, context }),
        sourceUrl: model.sourceUrl,
      };
    }

    // A Seedance source with missing metadata cannot be approximated by
    // treating it as a flat output-only job.
    if (/^bytedance\/seedance-2\.[05]\//.test(endpoint)) throw error;

    const positive = (usd: number | null | undefined): usd is number =>
      typeof usd === "number" && Number.isFinite(usd) && usd > 0;
    const duration =
      request.duration == null
        ? context?.outputSeconds
        : Number(request.duration);
    const seconds = positive(duration) ? Math.ceil(duration) : NaN;
    const settings = {
      ...Object.fromEntries(
        Object.entries(model.inputSchema.properties).map(([key, property]) => [
          key,
          property.default,
        ])
      ),
      ...request,
    };
    const matches = (rate.costRules ?? model.costRules).filter(
      rule =>
        positive(rule.usd) &&
        Object.entries(rule.when).every(([k, v]) => settings[k] === v)
    );
    const unit = matches[0]?.unit;
    const sameUnit =
      matches.length > 0 && matches.every(rule => rule.unit === unit);
    const largest = sameUnit ? Math.max(...matches.map(rule => rule.usd)) : NaN;
    // Do not guess token formulas or price a source video using a generic
    // per-second rule. A positive administrator-set flat rate is explicit.
    const hasVideo =
      !!context?.sourceSeconds ||
      !!request.video_url ||
      (Array.isArray(request.video_urls) && request.video_urls.length > 0);
    const adminVerified = !!rate.pricingVerifiedAt;
    const listUsd =
      adminVerified && positive(rate.perRequestUsd)
        ? rate.perRequestUsd
        : adminVerified && positive(rate.perSecondUsd) && !hasVideo
          ? rate.perSecondUsd * seconds
          : unit === "request"
            ? largest
            : unit === "second" && !hasVideo
              ? largest * seconds
              : NaN;
    if (!positive(listUsd) || listUsd > 1000) throw error;
    const costMicros = Math.round(
      listUsd * 1e6 * (1 - providerDiscount(rate) / 100)
    );
    if (costMicros < 1) throw error;
    return {
      ...rate,
      perRequestUsd: costMicros / 1e6,
      estimatedCostMicros: costMicros,
      perSecondUsd: null,
      costBasis: "published_rate_estimate",
      quotedAtMs: Date.now(),
      pricingCalculation: undefined,
      pricingVersion: `higgsfield-rate-${stableHash({ unit, listUsd }).slice(0, 16)}`,
      requestHash: stableHash({ endpoint, request, context }),
      sourceUrl: rate.sourceUrl ?? model.sourceUrl,
    };
  }
  return {
    ...rate,
    perRequestUsd: estimate.costMicros / 1e6,
    estimatedCostMicros: estimate.costMicros,
    perSecondUsd: null,
    costBasis: "provider_account_estimate",
    pricingCalculation: undefined,
    quotedAtMs: estimate.quotedAtMs,
    requestHash: stableHash({ endpoint, request }),
  };
}

/** Check before any paid call. A changed quote requires a new customer decision. */
export function assertAcceptedPrice(
  accepted: ProviderRate,
  current: ProviderRate
) {
  if (estimatedActionCredits(accepted) !== estimatedActionCredits(current))
    throw new Error(
      "The credit price changed for these inputs. Review a new quote before generating. No generation was submitted."
    );
}
