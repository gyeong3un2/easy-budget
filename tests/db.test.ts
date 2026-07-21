import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import {
  db, seedDefaults, getRules, addUserRule,
  getSettings, listLedgers, getCurrentLedgerId,
  addTransaction, listTransactions,
  listCategories, renameCategory, deleteCategory, updateCategory,
  listIncomeSources, addIncomeSource, updateIncomeSource, deleteIncomeSource,
} from "../src/lib/db";
import { DEFAULT_RULES } from "../src/lib/defaults";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await seedDefaults();
});

describe("db", () => {
  it("seedDefaults: 축소된 기본 규칙 7개만 들어간다", async () => {
    const rules = await getRules();
    expect(rules).toHaveLength(DEFAULT_RULES.length);
    expect(rules.length).toBe(7);
    expect(rules.some((r) => r.keyword === "점심")).toBe(true);
    expect(rules.some((r) => r.keyword === "편의점")).toBe(true);
    // 예전 기본 규칙은 더 이상 없음
    expect(rules.some((r) => r.keyword === "스벅")).toBe(false);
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

  it("updateCategory: 아이콘만 바꾸면 이름·연쇄는 그대로", async () => {
    const cafe = (await listCategories()).find((c) => c.name === "카페/간식")!;
    await updateCategory(cafe.id!, "카페/간식", "카페/간식", "cup");
    const after = (await listCategories()).find((c) => c.id === cafe.id)!;
    expect(after.name).toBe("카페/간식");
    expect(after.icon).toBe("cup");
  });

  it("updateCategory: 이름과 아이콘을 함께 바꾸면 지출도 반영", async () => {
    const lid = (await getCurrentLedgerId())!;
    await addTransaction({ ledgerId: lid, category: "교통", amount: 1500, description: "버스", rawText: "", date: "2026-07-20", createdAt: 0, includesMe: true, participantMemberIds: [] });
    const traffic = (await listCategories()).find((c) => c.name === "교통")!;
    await updateCategory(traffic.id!, "교통", "이동", "car");
    const after = (await listCategories()).find((c) => c.id === traffic.id)!;
    expect(after.name).toBe("이동");
    expect(after.icon).toBe("car");
    expect((await listTransactions(lid))[0].category).toBe("이동");
  });

  it("incomeSources: 추가·수정·삭제, ledger 스코프", async () => {
    const lid = (await getCurrentLedgerId())!;
    const id = await addIncomeSource(lid, "월급", 3000000, 25);
    await addIncomeSource(lid, "부업", 500000, 10);
    let sources = await listIncomeSources(lid);
    expect(sources).toHaveLength(2);
    expect(sources.reduce((s, i) => s + i.amount, 0)).toBe(3500000);

    await updateIncomeSource(id, { amount: 3200000 });
    expect((await listIncomeSources(lid)).find((s) => s.id === id)!.amount).toBe(3200000);

    await deleteIncomeSource(id);
    sources = await listIncomeSources(lid);
    expect(sources).toHaveLength(1);
    expect(sources[0].name).toBe("부업");

    // 다른 ledger에는 안 보임
    expect(await listIncomeSources(lid + 999)).toHaveLength(0);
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
