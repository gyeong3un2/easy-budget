import { describe, test, expect } from "vitest";
import { normalizeSharedText } from "./shareIntake";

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
