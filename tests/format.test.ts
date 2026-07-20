import { describe, it, expect } from "vitest";
import { abbrevKRW } from "../src/lib/format";

describe("abbrevKRW", () => {
  it("만 단위 (1자리 소수)", () => {
    expect(abbrevKRW(17000)).toBe("1.7만");
    expect(abbrevKRW(32000)).toBe("3.2만");
    expect(abbrevKRW(30000)).toBe("3만");
    expect(abbrevKRW(3000000)).toBe("300만");
  });
  it("천 단위", () => {
    expect(abbrevKRW(8000)).toBe("8천");
    expect(abbrevKRW(5000)).toBe("5천");
  });
  it("천 미만", () => {
    expect(abbrevKRW(300)).toBe("300");
    expect(abbrevKRW(0)).toBe("0");
  });
});
