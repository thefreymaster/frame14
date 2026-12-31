import { describe, expect, it } from "vitest";
import { scanLines } from "../../src/lib/scanLines";

// SKYNET's scan lines land on whole device pixels, whatever the screen.
describe("the scan lines", () => {
  const device = (value: string, ratio: number) => parseFloat(value) * ratio;

  it("are two pixels in five on the wall tablet, as designed", () => {
    expect(scanLines(1, 28)).toEqual({ line: "2px", pitch: "5px" });
  });

  it.each([
    [1, 16],
    [1, 18.9],
    [2, 16],
    [2.625, 16],
    [3, 16],
    [1.5, 32],
  ])("are whole device pixels at a ratio of %s and a %spx root", (ratio, root) => {
    const { line, pitch } = scanLines(ratio, root);
    for (const value of [line, pitch]) {
      expect(Math.abs(device(value, ratio) - Math.round(device(value, ratio)))).toBeLessThan(0.001);
    }
    expect(device(pitch, ratio)).toBeGreaterThan(device(line, ratio));
    expect(device(line, ratio)).toBeGreaterThanOrEqual(0.999);
  });
});
