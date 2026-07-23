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
  test("add 액션(장부 없음)", () => {
    expect(parseIntent("simplebudget://add")).toEqual({ text: "", ledgerId: null });
  });

  test("add + ledger", () => {
    expect(parseIntent("simplebudget://add?ledger=abc123")).toEqual({ text: "", ledgerId: "abc123" });
  });

  test("add + ledger + title(프리필)", () => {
    expect(parseIntent("simplebudget://add?ledger=abc&title=%EC%BB%A4%ED%94%BC"))
      .toEqual({ text: "커피", ledgerId: "abc" });
  });

  test("공유(title)는 현재 장부(ledgerId null)", () => {
    expect(parseIntent("simplebudget://?title=%ED%83%9D%EC%8B%9C%208%EC%B2%9C"))
      .toEqual({ text: "택시 8천", ledgerId: null });
  });

  test("공유인데 텍스트 없으면 null", () => {
    expect(parseIntent("simplebudget://?type=text%2Fplain")).toBeNull();
  });

  test("빈/미인식 URL은 null", () => {
    expect(parseIntent("simplebudget://")).toBeNull();
    expect(parseIntent("")).toBeNull();
    expect(parseIntent(undefined)).toBeNull();
  });
});
