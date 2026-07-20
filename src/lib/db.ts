import Dexie, { Table } from "dexie";
import { Transaction, CategoryRule, Settings } from "../types";
import { DEFAULT_RULES } from "./defaults";

export class BudgetDB extends Dexie {
  transactions!: Table<Transaction, number>;
  rules!: Table<CategoryRule, number>;
  settings!: Table<Settings, number>;

  constructor() {
    super("simple-budget");
    this.version(1).stores({
      transactions: "++id, date, category",
      rules: "++id, keyword, source",
      settings: "id",
    });
  }
}

export const db = new BudgetDB();

export async function seedDefaults(): Promise<void> {
  const ruleCount = await db.rules.count();
  if (ruleCount === 0) await db.rules.bulkAdd(DEFAULT_RULES as CategoryRule[]);
  const s = await db.settings.get(1);
  if (!s) await db.settings.put({ id: 1, monthlyIncome: 0 });
}

export function addTransaction(t: Transaction) {
  return db.transactions.add(t);
}
export function listTransactions() {
  return db.transactions.orderBy("date").reverse().toArray();
}
export function updateTransaction(id: number, patch: Partial<Transaction>) {
  return db.transactions.update(id, patch);
}
export function deleteTransaction(id: number) {
  return db.transactions.delete(id);
}
export function getRules() {
  return db.rules.toArray();
}
export function addUserRule(keyword: string, category: string) {
  return db.rules.add({ keyword, category, source: "user" });
}
export async function getSettings(): Promise<Settings> {
  return (await db.settings.get(1)) ?? { id: 1, monthlyIncome: 0 };
}
export function setMonthlyIncome(monthlyIncome: number) {
  return db.settings.put({ id: 1, monthlyIncome });
}

export async function exportJSON(): Promise<string> {
  const [transactions, rules, settings] = await Promise.all([
    db.transactions.toArray(), db.rules.toArray(), db.settings.toArray(),
  ]);
  return JSON.stringify({ transactions, rules, settings }, null, 2);
}

export async function importJSON(json: string): Promise<void> {
  const data = JSON.parse(json);
  await db.transaction("rw", db.transactions, db.rules, db.settings, async () => {
    await Promise.all([db.transactions.clear(), db.rules.clear(), db.settings.clear()]);
    await db.transactions.bulkAdd(data.transactions ?? []);
    await db.rules.bulkAdd(data.rules ?? []);
    await db.settings.bulkAdd(data.settings ?? []);
  });
}
