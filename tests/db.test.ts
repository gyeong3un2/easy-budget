import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import {
  db, seedDefaults, getRules, addUserRule,
  getSettings, listLedgers, getCurrentLedgerId,
  addTransaction, listTransactions,
  listCategories, renameCategory, deleteCategory,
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

  it("seedDefaults: 기본 카테고리가 시드된다", async () => {
    const cats = await listCategories();
    expect(cats.some((c) => c.name === "카페/간식")).toBe(true);
    expect(cats.some((c) => c.name === "기타")).toBe(true);
  });

  it("renameCategory: 지출·규칙에 자동 반영", async () => {
    const lid = (await getCurrentLedgerId())!;
    await addTransaction({ ledgerId: lid, category: "카페/간식", amount: 5000, description: "스벅", rawText: "", date: "2026-07-20", createdAt: 0, includesMe: true, participantMemberIds: [] });
    await addUserRule("스벅", "카페/간식");
    const cafe = (await listCategories()).find((c) => c.name === "카페/간식")!;
    await renameCategory(cafe.id!, "카페/간식", "카페");
    expect((await listTransactions(lid))[0].category).toBe("카페");
    expect((await getRules()).some((r) => r.keyword === "스벅" && r.category === "카페")).toBe(true);
    const cats = await listCategories();
    expect(cats.some((c) => c.name === "카페")).toBe(true);
    expect(cats.some((c) => c.name === "카페/간식")).toBe(false);
  });

  it("deleteCategory: 지출은 기타로, 규칙은 삭제", async () => {
    const lid = (await getCurrentLedgerId())!;
    await addTransaction({ ledgerId: lid, category: "쇼핑", amount: 39000, description: "무신사", rawText: "", date: "2026-07-19", createdAt: 0, includesMe: true, participantMemberIds: [] });
    await addUserRule("무신사", "쇼핑");
    const shopping = (await listCategories()).find((c) => c.name === "쇼핑")!;
    await deleteCategory(shopping.id!, "쇼핑");
    expect((await listTransactions(lid))[0].category).toBe("기타");
    expect((await getRules()).some((r) => r.keyword === "무신사")).toBe(false);
    expect((await listCategories()).some((c) => c.name === "쇼핑")).toBe(false);
  });
});
