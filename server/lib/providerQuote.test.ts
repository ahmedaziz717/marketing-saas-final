import { beforeEach, describe, expect, it, vi } from "vitest";
import { generationModel } from "../../shared/modelCatalog";
import { defaultModelRate } from "./modelCatalog";
import {
  estimateHiggsfield,
  HiggsfieldEstimateError,
  HiggsfieldQuoteUnavailableError,
} from "./higgsfield";
import { providerRequestRate } from "./providerQuote";

vi.mock("./higgsfield", async importOriginal => ({
  ...(await importOriginal<typeof import("./higgsfield")>()),
  estimateHiggsfield: vi.fn(),
}));
const estimate = vi.mocked(estimateHiggsfield);
const seedance = generationModel(
  "higgsfield:bytedance/seedance-2.5/reference-to-video"
)!;
const seedanceSetup = {
  duration: 15,
  resolution: "1080p",
  aspect_ratio: "16:9",
  generate_audio: true,
  image_urls: ["https://example.test/reference.png"],
};
const wan = generationModel("higgsfield:alibaba/wan-3.0/text-to-video")!;
const wanSetup = { duration: 5, resolution: "720p" };

beforeEach(() => {
  estimate.mockReset();
  estimate.mockRejectedValue(
    new HiggsfieldQuoteUnavailableError("Pricing depends on your resolution.")
  );
});

describe("video provider quote fallback", () => {
  it("quotes the 15-second Seedance setup when the prose changed", async () => {
    const result = await providerRequestRate(
      defaultModelRate(seedance),
      seedance.providerModel,
      seedanceSetup,
      {}
    );
    const tokens = Math.ceil((1920 * 1080 * 15 * 24) / 1024);
    expect(result).toMatchObject({
      costBasis: "published_rate_estimate",
      estimatedCostMicros: Math.round(tokens * 23.4),
      pricingCalculation: { tokens, width: 1920, height: 1080 },
    });
  });

  it("uses live numeric prices before any configured fallback", async () => {
    estimate.mockResolvedValue({ costMicros: 290000, quotedAtMs: 100 });
    await expect(
      providerRequestRate(
        defaultModelRate(seedance),
        seedance.providerModel,
        seedanceSetup,
        {}
      )
    ).resolves.toMatchObject({
      costBasis: "provider_account_estimate",
      estimatedCostMicros: 290000,
    });
  });

  it("uses a matching per-second rate for another model", async () => {
    await expect(
      providerRequestRate(
        defaultModelRate(wan),
        wan.providerModel,
        wanSetup,
        {}
      )
    ).resolves.toMatchObject({
      costBasis: "published_rate_estimate",
      estimatedCostMicros: 500000,
    });
  });

  it("uses the upper bound for matched pricing ranges", async () => {
    const model = generationModel(
      "higgsfield:kling-video/v3.0/pro/text-to-video"
    )!;
    await expect(
      providerRequestRate(
        defaultModelRate(model),
        model.providerModel,
        { duration: 5 },
        {}
      )
    ).resolves.toMatchObject({ estimatedCostMicros: 840000 });
  });

  it("does not use an unrelated resolution rate or input-video rate", async () => {
    await expect(
      providerRequestRate(
        defaultModelRate(wan),
        wan.providerModel,
        { ...wanSetup, resolution: "144p" },
        {}
      )
    ).rejects.toBeInstanceOf(HiggsfieldQuoteUnavailableError);
    await expect(
      providerRequestRate(
        defaultModelRate(wan),
        wan.providerModel,
        { ...wanSetup, video_urls: ["https://example.test/input.mp4"] },
        {}
      )
    ).rejects.toBeInstanceOf(HiggsfieldQuoteUnavailableError);
  });

  it.each([401, 403, 422, 423])(
    "keeps provider error %s visible",
    async status => {
      const err = new HiggsfieldEstimateError(
        status,
        "Provider rejected the request"
      );
      estimate.mockRejectedValue(err);
      await expect(
        providerRequestRate(
          defaultModelRate(wan),
          wan.providerModel,
          wanSetup,
          {}
        )
      ).rejects.toBe(err);
    }
  );

  it("does not silently change the pricing policy outside video", async () => {
    const image = generationModel("higgsfield:marketing-studio/image")!;
    await expect(
      providerRequestRate(defaultModelRate(image), image.providerModel, {})
    ).rejects.toBeInstanceOf(HiggsfieldQuoteUnavailableError);
  });
});
