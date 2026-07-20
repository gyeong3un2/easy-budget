import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import { db, seedDefaults, addTransaction, listTransactions, getRules, addUserRule } from "../src/lib/db";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await seedDefaults();
});

describe("db", () => {
  it("seedDefaults: 기본 규칙이 들어간다", async () => {
    const rules = await getRules();
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.some((r) => r.keyword === "스벅")).toBe(true);
  });
  it("addTransaction + listTransactions", async () => {
    await addTransaction({
      amount: 5000, description: "스벅", category: "카페/간식",
      rawText: "스벅 5천", date: "2026-07-20", createdAt: Date.now(),
    });
    const txs = await listTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(5000);
  });
  it("addUserRule: user 규칙 추가", async () => {
    await addUserRule("이발", "기타");
    const rules = await getRules();
    expect(rules.some((r) => r.keyword === "이발" && r.source === "user")).toBe(true);
  });
});
