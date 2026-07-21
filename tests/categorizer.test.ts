import { describe, it, expect } from "vitest";
import { categorize } from "../src/lib/categorizer";
import { CategoryRule } from "../src/types";
import { DEFAULT_RULES } from "../src/lib/defaults";

const rules: CategoryRule[] = [
  { keyword: "스벅", category: "카페/간식", source: "default" },
  { keyword: "gs25", category: "편의점/마트", source: "default" },
  { keyword: "점심", category: "식비", source: "user" },
];

describe("categorize", () => {
  it("키워드 포함 시 해당 카테고리", () => {
    expect(categorize("스벅", rules)).toBe("카페/간식");
  });
  it("대소문자 무시", () => {
    expect(categorize("GS25 삼각김밥", rules)).toBe("편의점/마트");
  });
  it("매칭 없으면 기타", () => {
    expect(categorize("이발", rules)).toBe("기타");
  });
  it("user 규칙이 default보다 우선", () => {
    const mixed: CategoryRule[] = [
      { keyword: "점심", category: "식비", source: "default" },
      { keyword: "점심", category: "경조사", source: "user" },
    ];
    expect(categorize("점심 모임", mixed)).toBe("경조사");
  });
});

describe("기본 규칙(DEFAULT_RULES)", () => {
  const rules = DEFAULT_RULES as CategoryRule[];
  it.each([
    ["점심 김밥", "식비"],
    ["저녁 약속", "식비"],
    ["배달 치킨", "식비"],
    ["편의점 음료", "편의점/마트"],
    ["택시비", "교통"],
    ["지하철", "교통"],
    ["버스", "교통"],
  ])("%s -> %s", (text, cat) => {
    expect(categorize(text, rules)).toBe(cat);
  });
});
