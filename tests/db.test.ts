import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import {
  db, seedDefaults, getRules, addUserRule,
  getSettings, listLedgers, getCurrentLedgerId,
  addTransaction, listTransactions,
} from "../src/lib/db";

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

  it("seedDefaults: 기본 가계부가 생기고 currentLedgerId가 설정된다", async () => {
    const ledgers = await listLedgers();
    expect(ledgers).toHaveLength(1);
    expect(ledgers[0].name).toBe("기본 가계부");
    const s = await getSettings();
    expect(s.currentLedgerId).toBe(ledgers[0].id);
  });

  it("addTransaction은 ledgerId로 스코프된다", async () => {
    const lid = await getCurrentLedgerId();
    await addTransaction({
      ledgerId: lid!, amount: 5000, description: "스벅", category: "카페/간식",
      rawText: "스벅 5천", date: "2026-07-20", createdAt: Date.now(), includesMe: true, participantMemberIds: [],
    });
    const txs = await listTransactions(lid!);
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(5000);
    const other = await listTransactions(lid! + 999);
    expect(other).toHaveLength(0);
  });

  it("addUserRule: user 규칙 추가", async () => {
    await addUserRule("이발", "기타");
    const rules = await getRules();
    expect(rules.some((r) => r.keyword === "이발" && r.source === "user")).toBe(true);
  });
});
