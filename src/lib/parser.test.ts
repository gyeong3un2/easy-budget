import { describe, test, expect } from "vitest";
import { parseExpense } from "./parser";

describe("parseExpense - 기존 동작 유지", () => {
  test("'만' 단위를 금액으로 인식", () => {
    expect(parseExpense("급여 300만")).toEqual({ amount: 3_000_000, description: "급여" });
  });

  test("'천' 단위를 금액으로 인식", () => {
    expect(parseExpense("스벅 5천")).toEqual({ amount: 5_000, description: "스벅" });
  });

  test("'만천' 조합을 금액으로 인식", () => {
    expect(parseExpense("3만5천")).toEqual({ amount: 35_000, description: "" });
  });

  test("일반 숫자를 금액으로 인식", () => {
    expect(parseExpense("택시 15000")).toEqual({ amount: 15_000, description: "택시" });
  });

  test("빈 입력은 금액 null", () => {
    expect(parseExpense("")).toEqual({ amount: null, description: "" });
  });
});

describe("parseExpense - 마지막 숫자를 금액으로", () => {
  test("내용에 숫자가 포함돼도 마지막 숫자를 금액으로", () => {
    expect(parseExpense("GS25 3000")).toEqual({ amount: 3_000, description: "GS25" });
  });

  test("내용의 숫자 뒤에 가격을 붙이면 가격이 금액이 됨", () => {
    expect(parseExpense("아이폰15 30000")).toEqual({ amount: 30_000, description: "아이폰15" });
  });

  test("내용에 숫자가 있고 금액이 만 단위여도 만 단위를 금액으로", () => {
    expect(parseExpense("아이폰15 100만")).toEqual({ amount: 1_000_000, description: "아이폰15" });
  });

  test("금액만 있고 내용이 없어도 동작", () => {
    expect(parseExpense("30000")).toEqual({ amount: 30_000, description: "" });
  });

  test("금액 뒤 '원'은 내용에서 제거", () => {
    expect(parseExpense("커피 5000원")).toEqual({ amount: 5_000, description: "커피" });
  });
});
