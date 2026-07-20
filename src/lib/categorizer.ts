import { CategoryRule } from "../types";

export function categorize(description: string, rules: CategoryRule[]): string {
  const text = description.toLowerCase();
  const ordered = [...rules].sort((a, b) =>
    a.source === b.source ? 0 : a.source === "user" ? -1 : 1,
  );
  for (const rule of ordered) {
    if (rule.keyword && text.includes(rule.keyword.toLowerCase())) {
      return rule.category;
    }
  }
  return "기타";
}
