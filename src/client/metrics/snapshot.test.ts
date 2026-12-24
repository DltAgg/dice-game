import { describe, expect, it } from "vitest";
import { pearsonCorrelation } from "./snapshot.js";

describe("pearsonCorrelation", () => {
  it("is 1 for a perfect positive line and -1 for inverse", () => {
    expect(pearsonCorrelation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(pearsonCorrelation([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1);
  });

  it("is null when a series has no variance or too few points", () => {
    expect(pearsonCorrelation([1], [1])).toBeNull();
    expect(pearsonCorrelation([1, 1], [2, 3])).toBeNull();
  });
});
