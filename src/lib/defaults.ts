import { Category, CategoryRule, IncomeKeyword } from "../types";

export const DEFAULT_CATEGORIES: Category[] = [
  { name: "식비", icon: "tools-kitchen-2", color: "red" },
  { name: "카페/간식", icon: "coffee", color: "amber" },
  { name: "교통", icon: "bus", color: "green" },
  { name: "편의점/마트", icon: "building-store", color: "teal" },
  { name: "쇼핑", icon: "shopping-bag", color: "blue" },
  { name: "문화/여가", icon: "movie", color: "purple" },
  { name: "의료/건강", icon: "heartbeat", color: "pink" },
  { name: "통신", icon: "device-mobile", color: "gray" },
  { name: "주거/공과금", icon: "home", color: "coral" },
  { name: "경조사", icon: "gift", color: "pink" },
  { name: "기타", icon: "dots", color: "gray" },
];

export const DEFAULT_RULES: Omit<CategoryRule, "id">[] = [
  { keyword: "점심", category: "식비", source: "default" },
  { keyword: "저녁", category: "식비", source: "default" },
  { keyword: "배달", category: "식비", source: "default" },
  { keyword: "편의점", category: "편의점/마트", source: "default" },
  { keyword: "택시", category: "교통", source: "default" },
  { keyword: "지하철", category: "교통", source: "default" },
  { keyword: "버스", category: "교통", source: "default" },
];

export const DEFAULT_INCOME_KEYWORDS: Omit<IncomeKeyword, "id">[] = [
  "급여", "월급", "상여", "보너스", "용돈", "이자", "환급", "정산", "입금",
].map((keyword) => ({ keyword, source: "default" as const }));

export const DEFAULT_LEDGER_NAME = "기본 가계부";
