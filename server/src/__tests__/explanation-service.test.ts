import { describe, expect, it } from "vitest";
import OpenAI from "openai";
import { ExplanationService } from "../services/explanation-service.js";

function fakeOpenAi(answer: string) {
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({
    id: "test-completion",
    object: "chat.completion",
    created: 1,
    model: "test-model",
    choices: [{
      index: 0,
      finish_reason: "stop",
      message: { role: "assistant", content: answer }
    }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  return new OpenAI({ apiKey: "test-only-key", fetch: fetcher });
}

const trustedContext = {
  fareRule: {
    baseFare: 15,
    includedDistanceKm: 2,
    additionalRatePerKm: 5,
    sourceName: "Test-only verified reference"
  }
};

describe("ExplanationService output validation", () => {
  it("accepts an explanation that stays within the retrieved rule context", async () => {
    const service = new ExplanationService(undefined, "test-model", fakeOpenAi("The verified rule has a base fare of PHP 15 and includes 2 km."));
    await expect(service.explain("Explain the rule", trustedContext))
      .resolves.toContain("base fare");
  });

  it("rejects a fabricated fare amount rather than presenting it as fact", async () => {
    const service = new ExplanationService(undefined, "test-model", fakeOpenAi("The official fare is PHP 999."));
    await expect(service.explain("What is the fare?", trustedContext))
      .rejects.toMatchObject({ status: 502, code: "AI_UNSUPPORTED_AMOUNT" });
  });

  it("does not mistake a distance value for an authorized fare amount", async () => {
    const service = new ExplanationService(undefined, "test-model", fakeOpenAi("The fare is PHP 20."));
    await expect(service.explain("What is the fare?", {
      ...trustedContext,
      roadDistanceKm: 20
    })).rejects.toMatchObject({ status: 502, code: "AI_UNSUPPORTED_AMOUNT" });
  });

  it("rejects an unsupported accusation about a driver", async () => {
    const service = new ExplanationService(undefined, "test-model", fakeOpenAi("The driver is definitely overcharging you."));
    await expect(service.explain("Was I overcharged?", trustedContext))
      .rejects.toMatchObject({ status: 502, code: "AI_UNSUPPORTED_ACCUSATION" });
  });
});
