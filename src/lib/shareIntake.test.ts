import { describe, test, expect } from "vitest";
import { normalizeSharedText, parseIntent } from "./shareIntake";

describe("normalizeSharedText", () => {
  test("undefined/null은 빈 문자열", () => {
    expect(normalizeSharedText(undefined)).toBe("");
    expect(normalizeSharedText(null)).toBe("");
  });

  test("앞뒤 공백 제거", () => {
    expect(normalizeSharedText("  택시 8천  ")).toBe("택시 8천");
  });

  test("여러 줄/연속 공백을 한 칸으로 접어 한 줄로", () => {
    const sms = "[Web발신]\nKB국민카드 승인\n5,000원 일시불\n스타벅스";
    expect(normalizeSharedText(sms)).toBe("[Web발신] KB국민카드 승인 5,000원 일시불 스타벅스");
  });
});

describe("parseIntent", () => {
  test("add 액션은 빈 문자열(빈 지출 시트)", () => {
    expect(parseIntent("simplebudget://add")).toBe("");
  });

  test("add에 title이 딸려오면 그 텍스트", () => {
    expect(parseIntent("simplebudget://add?title=%EC%BB%A4%ED%94%BC")).toBe("커피");
  });

  test("공유(title 쿼리)는 파싱된 텍스트", () => {
    expect(parseIntent("simplebudget://?title=%ED%83%9D%EC%8B%9C%208%EC%B2%9C")).toBe("택시 8천");
  });

  test("공유인데 텍스트가 없으면 null", () => {
    expect(parseIntent("simplebudget://?type=text%2Fplain")).toBeNull();
  });

  test("빈/미인식 URL은 null", () => {
    expect(parseIntent("simplebudget://")).toBeNull();
    expect(parseIntent("")).toBeNull();
    expect(parseIntent(undefined)).toBeNull();
  });
});
