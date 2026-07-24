import { describe, test, expect } from "vitest";
import { detectIncome } from "./incomeDetect";
import { IncomeKeyword } from "../types";

const kws: IncomeKeyword[] = [
  { keyword: "월급", source: "default" },
  { keyword: "용돈", source: "default" },
];

describe("detectIncome", () => {
  test("수입 키워드가 있으면 true", () => {
    expect(detectIncome("월급", kws)).toBe(true);
    expect(detectIncome("이번달 용돈", kws)).toBe(true);
  });
  test("수입 키워드가 없으면 false", () => {
    expect(detectIncome("스타벅스", kws)).toBe(false);
    expect(detectIncome("", kws)).toBe(false);
  });
  test("대소문자 무시(영문 키워드)", () => {
    expect(detectIncome("PayPal 정산", [{ keyword: "paypal", source: "user" }])).toBe(true);
  });
  test("키워드 없으면 항상 false", () => {
    expect(detectIncome("월급", [])).toBe(false);
  });
});
