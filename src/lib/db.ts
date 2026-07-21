import Dexie, { Table } from "dexie";
import { Transaction, CategoryRule, Settings, Ledger, Card, Member, Category, IncomeSource } from "../types";
import { DEFAULT_RULES, DEFAULT_LEDGER_NAME, DEFAULT_CATEGORIES } from "./defaults";

export class BudgetDB extends Dexie {
  transactions!: Table<Transaction, number>;
  rules!: Table<CategoryRule, number>;
  settings!: Table<Settings, number>;
  ledgers!: Table<Ledger, number>;
  cards!: Table<Card, number>;
  members!: Table<Member, number>;
  categories!: Table<Category, number>;
  incomeSources!: Table<IncomeSource, number>;

  constructor() {
    super("simple-budget");
    this.version(1).stores({
      transactions: "++id, date, category",
      rules: "++id, keyword, source",
      settings: "id",
    });
    this.version(2)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault",
        members: "++id, ledgerId",
      })
      .upgrade(async (tx) => {
        const s: any = await tx.table("settings").get(1);
        const income = s?.monthlyIncome ?? 0;
        const ledgerId = await tx.table("ledgers").add({
          name: DEFAULT_LEDGER_NAME, monthlyIncome: income, createdAt: Date.now(),
        });
        await tx.table("transactions").toCollection().modify((t: any) => {
          t.ledgerId = ledgerId;
          if (t.payerType == null) t.payerType = "me";
        });
        await tx.table("settings").update(1, { currentLedgerId: ledgerId });
      });
    this.version(3)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault",
        members: "++id, ledgerId",
      })
      .upgrade(async (tx) => {
        await tx.table("transactions").toCollection().modify((t: any) => {
          if (t.includesMe === undefined) {
            if (t.payerType === "member") {
              t.includesMe = false;
              t.participantMemberIds = t.payerMemberId != null ? [t.payerMemberId] : [];
            } else {
              t.includesMe = true;
              t.participantMemberIds = [];
            }
          }
          delete t.payerType;
          delete t.payerMemberId;
        });
      });
    this.version(4)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault, ledgerId",
        members: "++id, ledgerId",
      })
      .upgrade(async (tx) => {
        const ledgers = await tx.table("ledgers").toArray();
        const lid = ledgers.sort((a: any, b: any) => a.id - b.id)[0]?.id;
        await tx.table("cards").toCollection().modify((c: any) => {
          if (c.ledgerId == null && lid != null) c.ledgerId = lid;
        });
      });
    this.version(5)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault, ledgerId",
        members: "++id, ledgerId",
        categories: "++id, name",
      })
      .upgrade(async (tx) => {
        const count = await tx.table("categories").count();
        if (count === 0) await tx.table("categories").bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
      });
    // v6: 자동 축적된 규칙을 정리하고 기본 규칙을 축소된 7개로 초기화
    this.version(6)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault, ledgerId",
        members: "++id, ledgerId",
        categories: "++id, name",
      })
      .upgrade(async (tx) => {
        await tx.table("rules").clear();
        await tx.table("rules").bulkAdd(DEFAULT_RULES.map((r) => ({ ...r })));
      });
    // v7: 단일 고정 수입(ledger.monthlyIncome)을 이름 붙은 수입 항목(incomeSources)으로 이전
    this.version(7)
      .stores({
        transactions: "++id, date, category, ledgerId, cardId",
        rules: "++id, keyword, source",
        settings: "id",
        ledgers: "++id",
        cards: "++id, isDefault, ledgerId",
        members: "++id, ledgerId",
        categories: "++id, name",
        incomeSources: "++id, ledgerId",
      })
      .upgrade(async (tx) => {
        const ledgers = await tx.table("ledgers").toArray();
        for (const l of ledgers) {
          if (l.monthlyIncome > 0) {
            await tx.table("incomeSources").add({
              ledgerId: l.id, name: "월급", amount: l.monthlyIncome, day: l.fixedIncomeDay ?? 25,
            });
          }
        }
      });
  }
}

export const db = new BudgetDB();

export async function seedDefaults(): Promise<void> {
  if ((await db.rules.count()) === 0) await db.rules.bulkAdd(DEFAULT_RULES as CategoryRule[]);
  if ((await db.categories.count()) === 0) await db.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
  let s = await db.settings.get(1);
  if (!s) { await db.settings.put({ id: 1 }); s = await db.settings.get(1); }
  if ((await db.ledgers.count()) === 0) {
    const lid = await db.ledgers.add({ name: DEFAULT_LEDGER_NAME, monthlyIncome: 0, createdAt: Date.now() });
    await db.settings.update(1, { currentLedgerId: lid });
  } else if (s!.currentLedgerId == null) {
    const first = await db.ledgers.orderBy("id").first();
    if (first) await db.settings.update(1, { currentLedgerId: first.id });
  }
}

// --- settings / current ledger ---
export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { id: 1 };
}
export async function getCurrentLedgerId(): Promise<number | undefined> {
  return (await db.settings.get(1))?.currentLedgerId;
}
export async function setCurrentLedger(ledgerId: number) {
  return db.settings.update(1, { currentLedgerId: ledgerId });
}

// --- ledgers ---
export function listLedgers() {
  return db.ledgers.orderBy("id").toArray();
}
export function getLedger(id: number) {
  return db.ledgers.get(id);
}
export function createLedger(name: string) {
  return db.ledgers.add({ name, monthlyIncome: 0, createdAt: Date.now() });
}
export function renameLedger(id: number, name: string) {
  return db.ledgers.update(id, { name });
}
export function setLedgerIncome(id: number, monthlyIncome: number) {
  return db.ledgers.update(id, { monthlyIncome });
}
export function setLedgerIncomeDay(id: number, fixedIncomeDay: number) {
  return db.ledgers.update(id, { fixedIncomeDay });
}
export async function deleteLedger(id: number) {
  await db.transaction("rw", [db.ledgers, db.transactions, db.members, db.cards, db.settings, db.incomeSources], async () => {
    await db.transactions.where("ledgerId").equals(id).delete();
    await db.members.where("ledgerId").equals(id).delete();
    await db.cards.where("ledgerId").equals(id).delete();
    await db.incomeSources.where("ledgerId").equals(id).delete();
    await db.ledgers.delete(id);
    const s = await db.settings.get(1);
    if (s?.currentLedgerId === id) {
      const first = await db.ledgers.orderBy("id").first();
      await db.settings.update(1, { currentLedgerId: first?.id });
    }
  });
}

// --- transactions (ledger-scoped) ---
export function addTransaction(t: Transaction) {
  return db.transactions.add(t);
}
export async function listTransactions(ledgerId: number) {
  const arr = await db.transactions.where("ledgerId").equals(ledgerId).sortBy("date");
  return arr.reverse();
}
export function updateTransaction(id: number, patch: Partial<Transaction>) {
  return db.transactions.update(id, patch);
}
export function deleteTransaction(id: number) {
  return db.transactions.delete(id);
}

// --- rules (global) ---
export function getRules() {
  return db.rules.toArray();
}
export function addUserRule(keyword: string, category: string) {
  return db.rules.add({ keyword, category, source: "user" });
}
export function deleteRule(id: number) {
  return db.rules.delete(id);
}

// --- categories (global) ---
export function listCategories() {
  return db.categories.orderBy("id").toArray();
}
export function addCategory(name: string, icon = "circle", color = "gray") {
  return db.categories.add({ name, icon, color });
}
export function countTxByCategory(name: string) {
  return db.transactions.where("category").equals(name).count();
}
export async function renameCategory(id: number, oldName: string, newName: string) {
  await db.transaction("rw", [db.categories, db.transactions, db.rules], async () => {
    await db.categories.update(id, { name: newName });
    await db.transactions.where("category").equals(oldName).modify({ category: newName });
    await db.rules.filter((r) => r.category === oldName).modify({ category: newName });
  });
}
// 이름·아이콘 동시 갱신 (이름이 바뀌면 tx/rules 연쇄 갱신)
export async function updateCategory(id: number, oldName: string, name: string, icon: string) {
  if (name !== oldName) await renameCategory(id, oldName, name);
  await db.categories.update(id, { icon });
}
export async function deleteCategory(id: number, name: string) {
  await db.transaction("rw", [db.categories, db.transactions, db.rules], async () => {
    await db.transactions.where("category").equals(name).modify({ category: "기타" });
    await db.rules.filter((r) => r.category === name).delete();
    await db.categories.delete(id);
  });
}

// --- cards (ledger-scoped) ---
export function listCards(ledgerId: number) {
  return db.cards.where("ledgerId").equals(ledgerId).toArray();
}
export async function getDefaultCard(ledgerId: number): Promise<Card | undefined> {
  const cards = await db.cards.where("ledgerId").equals(ledgerId).toArray();
  return cards.find((c) => c.isDefault) ?? cards[0];
}
export async function addCard(card: Omit<Card, "id">) {
  if (card.isDefault) await db.cards.where("ledgerId").equals(card.ledgerId).modify({ isDefault: false });
  return db.cards.add(card as Card);
}
export async function updateCard(id: number, patch: Partial<Card>) {
  if (patch.isDefault) {
    const card = await db.cards.get(id);
    if (card) await db.cards.where("ledgerId").equals(card.ledgerId).modify({ isDefault: false });
  }
  return db.cards.update(id, patch);
}
export function deleteCard(id: number) {
  return db.cards.delete(id);
}

// --- income sources (ledger-scoped) ---
export function listIncomeSources(ledgerId: number) {
  return db.incomeSources.where("ledgerId").equals(ledgerId).toArray();
}
export function addIncomeSource(ledgerId: number, name: string, amount: number, day: number) {
  return db.incomeSources.add({ ledgerId, name, amount, day });
}
export function updateIncomeSource(id: number, patch: Partial<IncomeSource>) {
  return db.incomeSources.update(id, patch);
}
export function deleteIncomeSource(id: number) {
  return db.incomeSources.delete(id);
}

// --- members (ledger-scoped) ---
export function listMembers(ledgerId: number) {
  return db.members.where("ledgerId").equals(ledgerId).toArray();
}
export function addMember(ledgerId: number, name: string) {
  return db.members.add({ ledgerId, name });
}
export function deleteMember(id: number) {
  return db.members.delete(id);
}

// --- backup ---
export async function exportJSON(): Promise<string> {
  const [transactions, rules, settings, ledgers, cards, members, categories, incomeSources] = await Promise.all([
    db.transactions.toArray(), db.rules.toArray(), db.settings.toArray(),
    db.ledgers.toArray(), db.cards.toArray(), db.members.toArray(), db.categories.toArray(), db.incomeSources.toArray(),
  ]);
  return JSON.stringify({ transactions, rules, settings, ledgers, cards, members, categories, incomeSources }, null, 2);
}
export async function importJSON(json: string): Promise<void> {
  const d = JSON.parse(json);
  await db.transaction("rw", [db.transactions, db.rules, db.settings, db.ledgers, db.cards, db.members, db.categories, db.incomeSources], async () => {
    await Promise.all([
      db.transactions.clear(), db.rules.clear(), db.settings.clear(),
      db.ledgers.clear(), db.cards.clear(), db.members.clear(), db.categories.clear(), db.incomeSources.clear(),
    ]);
    await db.transactions.bulkAdd(d.transactions ?? []);
    await db.rules.bulkAdd(d.rules ?? []);
    await db.settings.bulkAdd(d.settings ?? []);
    await db.ledgers.bulkAdd(d.ledgers ?? []);
    await db.cards.bulkAdd(d.cards ?? []);
    await db.members.bulkAdd(d.members ?? []);
    await db.categories.bulkAdd(d.categories ?? []);
    await db.incomeSources.bulkAdd(d.incomeSources ?? []);
  });
}
