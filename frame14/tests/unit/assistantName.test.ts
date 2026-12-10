// Who answers, by name (0.183.2): the pipeline's — "Jetson" here — less a
// note in brackets, else its agent's; nothing for a pipeline that can't be
// reached, where the words say "the house".
import { describe, expect, it } from "vitest";
import { assistantName } from "../../src/lib/assistantName";

describe("assistantName", () => {
  it("is the pipeline's name, less a note in brackets at its end", () => {
    expect(assistantName({ enabled: true, name: "Jetson", agentName: "Unsloth Qwen3.5 4b Gguf:q4 K M" })).toBe("Jetson");
    expect(assistantName({ enabled: true, name: "Jetson (llama.cpp)" })).toBe("Jetson");
    expect(assistantName({ enabled: true, name: "Home (main) assistant" })).toBe("Home (main) assistant");
  });

  it("is the agent's for a pipeline with no name, and nothing with no pipeline", () => {
    expect(assistantName({ enabled: true, name: "", agentName: "Local Model" })).toBe("Local Model");
    expect(assistantName({ enabled: true, name: " (llama.cpp)", agentName: null })).toBeUndefined();
    expect(assistantName({ enabled: false, error: "unknown_pipeline", name: "Jetson" })).toBeUndefined();
    expect(assistantName(undefined)).toBeUndefined();
  });
});
