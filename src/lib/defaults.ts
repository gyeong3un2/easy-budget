import { Category, CategoryRule } from "../types";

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
  { keyword: "스타벅스", category: "카페/간식", source: "default" },
  { keyword: "스벅", category: "카페/간식", source: "default" },
  { keyword: "투썸", category: "카페/간식", source: "default" },
  { keyword: "메가커피", category: "카페/간식", source: "default" },
  { keyword: "gs25", category: "편의점/마트", source: "default" },
  { keyword: "cu", category: "편의점/마트", source: "default" },
  { keyword: "세븐일레븐", category: "편의점/마트", source: "default" },
  { keyword: "이마트", category: "편의점/마트", source: "default" },
  { keyword: "카카오t", category: "교통", source: "default" },
  { keyword: "택시", category: "교통", source: "default" },
  { keyword: "지하철", category: "교통", source: "default" },
  { keyword: "버스", category: "교통", source: "default" },
  { keyword: "점심", category: "식비", source: "default" },
  { keyword: "저녁", category: "식비", source: "default" },
  { keyword: "배달", category: "식비", source: "default" },
  { keyword: "무신사", category: "쇼핑", source: "default" },
  { keyword: "쿠팡", category: "쇼핑", source: "default" },
  { keyword: "cgv", category: "문화/여가", source: "default" },
  { keyword: "넷플릭스", category: "문화/여가", source: "default" },
];

export const DEFAULT_LEDGER_NAME = "기본 가계부";
