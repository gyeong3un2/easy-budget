import { describe, it, expect } from "vitest";
import { parseExpense } from "../src/lib/parser";

describe("parseExpense", () => {
  it("천 단위: '스벅 5천' → 5000, '스벅'", () => {
    expect(parseExpense("스벅 5천")).toEqual({ amount: 5000, description: "스벅" });
  });
  it("만 단위: '무신사 3만' → 30000", () => {
    expect(parseExpense("무신사 3만")).toEqual({ amount: 30000, description: "무신사" });
  });
  it("소수 만: '1.2만' → 12000", () => {
    expect(parseExpense("쿠팡 1.2만")).toEqual({ amount: 12000, description: "쿠팡" });
  });
  it("만+천 조합: '3만5천' → 35000", () => {
    expect(parseExpense("경조사 3만5천")).toEqual({ amount: 35000, description: "경조사" });
  });
  it("콤마 숫자: '택시 15,000' → 15000", () => {
    expect(parseExpense("택시 15,000")).toEqual({ amount: 15000, description: "택시" });
  });
  it("맨 앞 숫자: '8000 점심' → 8000, '점심'", () => {
    expect(parseExpense("8000 점심")).toEqual({ amount: 8000, description: "점심" });
  });
  it("금액 없음 → amount null", () => {
    expect(parseExpense("점심")).toEqual({ amount: null, description: "점심" });
  });
});
