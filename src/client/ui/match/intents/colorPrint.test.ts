import { describe, expect, it } from "vitest";
import { formatCardColors, formatColorName } from "./colorPrint.js";

describe("color print", () => {
  it("title-cases a Fighter or card color", () => {
    expect(formatColorName("yellow")).toBe("Yellow");
    expect(formatColorName("blue")).toBe("Blue");
    expect(formatColorName("red")).toBe("Red");
  });

  it("prints Colorless when a card has no colors", () => {
    expect(formatCardColors(undefined)).toBe("Colorless");
    expect(formatCardColors([])).toBe("Colorless");
  });

  it("prints every color a card carries", () => {
    expect(formatCardColors(["blue"])).toBe("Blue");
    expect(formatCardColors(["yellow", "red"])).toBe("Yellow Red");
  });
});
