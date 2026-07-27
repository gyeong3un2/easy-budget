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

describe("parseExpense - 한글 숫자 단위", () => {
  test("백만 → 1,000,000", () => {
    expect(parseExpense("월급 백만")).toEqual({ amount: 1_000_000, description: "월급" });
  });

  test("천만 → 10,000,000", () => {
    expect(parseExpense("보너스 천만")).toEqual({ amount: 10_000_000, description: "보너스" });
  });

  test("오백만 → 5,000,000", () => {
    expect(parseExpense("전세 오백만")).toEqual({ amount: 5_000_000, description: "전세" });
  });

  test("삼천만 → 30,000,000", () => {
    expect(parseExpense("차 삼천만")).toEqual({ amount: 30_000_000, description: "차" });
  });

  test("억 → 100,000,000", () => {
    expect(parseExpense("집 일억")).toEqual({ amount: 100_000_000, description: "집" });
  });

  test("만원 → 10,000", () => {
    expect(parseExpense("점심 만원")).toEqual({ amount: 10_000, description: "점심" });
  });

  test("한글 자릿수 조합(삼천) → 3,000", () => {
    expect(parseExpense("택시 삼천")).toEqual({ amount: 3_000, description: "택시" });
  });

  test("숫자+한글 혼합(3백만) → 3,000,000", () => {
    expect(parseExpense("노트북 3백만")).toEqual({ amount: 3_000_000, description: "노트북" });
  });

  test("단위가 든 단어(천천히·백화점)는 금액으로 오인하지 않음", () => {
    expect(parseExpense("천천히")).toEqual({ amount: null, description: "천천히" });
    expect(parseExpense("백화점")).toEqual({ amount: null, description: "백화점" });
  });

  test("단독 한글 숫자(삼겹살·오이 등)는 금액으로 오인하지 않음", () => {
    expect(parseExpense("삼")).toEqual({ amount: null, description: "삼" });
    expect(parseExpense("삼겹살")).toEqual({ amount: null, description: "삼겹살" });
    expect(parseExpense("육개장")).toEqual({ amount: null, description: "육개장" });
    expect(parseExpense("삼겹살 10000")).toEqual({ amount: 10_000, description: "삼겹살" });
  });
});
