import { supabase } from "./supabase";
import { Transaction, CategoryRule, Ledger, Card, Member, Category, IncomeSource } from "../types";
import { DEFAULT_RULES, DEFAULT_CATEGORIES, DEFAULT_LEDGER_NAME } from "./defaults";

const CUR_KEY = "sb.currentLedgerId";

// --- current ledger (device-local) ---
export function getCurrentLedgerId(): string | null {
  return localStorage.getItem(CUR_KEY);
}
export function setCurrentLedger(id: string) {
  localStorage.setItem(CUR_KEY, id);
}

// --- ledgers ---
export async function listLedgers(): Promise<Ledger[]> {
  const { data } = await supabase.from("ledgers").select("*").order("createdAt");
  return data ?? [];
}
export async function getLedger(id: string): Promise<Ledger | undefined> {
  const { data } = await supabase.from("ledgers").select("*").eq("id", id).maybeSingle();
  return data ?? undefined;
}
export async function createLedger(name: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("ledgers")
    .insert({ name, ownerId: user!.id }).select("id").single();
  if (error) throw error;
  const id = data.id as string;
  // 기본 카테고리/규칙 시드 (가계부별)
  await supabase.from("categories").insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, ledgerId: id })));
  await supabase.from("rules").insert(DEFAULT_RULES.map((r) => ({ ...r, ledgerId: id })));
  return id;
}
export async function renameLedger(id: string, name: string) {
  await supabase.from("ledgers").update({ name }).eq("id", id);
}
export async function deleteLedger(id: string) {
  await supabase.from("ledgers").delete().eq("id", id); // 하위는 on delete cascade
}

// 로그인 후 최초 진입 시 가계부가 없으면 기본 가계부 생성, 현재 가계부 보장
export async function ensureLedger(): Promise<string> {
  const ledgers = await listLedgers();
  let id = getCurrentLedgerId();
  if (ledgers.length === 0) {
    id = await createLedger(DEFAULT_LEDGER_NAME);
    setCurrentLedger(id);
  } else if (!id || !ledgers.some((l) => l.id === id)) {
    id = ledgers[0].id!;
    setCurrentLedger(id);
  }
  return id!;
}

// --- transactions ---
export async function listTransactions(ledgerId: string): Promise<Transaction[]> {
  const { data } = await supabase.from("transactions").select("*")
    .eq("ledgerId", ledgerId).order("date", { ascending: false });
  return data ?? [];
}
export async function addTransaction(t: Omit<Transaction, "id" | "createdAt">) {
  await supabase.from("transactions").insert(t);
}
export async function updateTransaction(id: string, patch: Partial<Transaction>) {
  await supabase.from("transactions").update(patch).eq("id", id);
}
export async function deleteTransaction(id: string) {
  await supabase.from("transactions").delete().eq("id", id);
}

// --- rules (per ledger) ---
export async function getRules(ledgerId: string): Promise<CategoryRule[]> {
  const { data } = await supabase.from("rules").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addUserRule(ledgerId: string, keyword: string, category: string) {
  await supabase.from("rules").insert({ ledgerId, keyword, category, source: "user" });
}
export async function deleteRule(id: string) {
  await supabase.from("rules").delete().eq("id", id);
}

// --- categories (per ledger) ---
export async function listCategories(ledgerId: string): Promise<Category[]> {
  const { data } = await supabase.from("categories").select("*").eq("ledgerId", ledgerId).order("name");
  return data ?? [];
}
export async function addCategory(ledgerId: string, name: string, icon = "circle", color = "gray") {
  await supabase.from("categories").insert({ ledgerId, name, icon, color });
}
export async function updateCategory(id: string, ledgerId: string, oldName: string, name: string, icon: string) {
  if (name !== oldName) {
    await supabase.from("transactions").update({ category: name }).eq("ledgerId", ledgerId).eq("category", oldName);
    await supabase.from("rules").update({ category: name }).eq("ledgerId", ledgerId).eq("category", oldName);
  }
  await supabase.from("categories").update({ name, icon }).eq("id", id);
}
export async function countTxByCategory(ledgerId: string, name: string): Promise<number> {
  const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true })
    .eq("ledgerId", ledgerId).eq("category", name);
  return count ?? 0;
}
export async function deleteCategory(id: string, ledgerId: string, name: string) {
  await supabase.from("transactions").update({ category: "기타" }).eq("ledgerId", ledgerId).eq("category", name);
  await supabase.from("rules").delete().eq("ledgerId", ledgerId).eq("category", name);
  await supabase.from("categories").delete().eq("id", id);
}

// --- cards (per ledger) ---
export async function listCards(ledgerId: string): Promise<Card[]> {
  const { data } = await supabase.from("cards").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function getDefaultCard(ledgerId: string): Promise<Card | undefined> {
  const cards = await listCards(ledgerId);
  return cards.find((c) => c.isDefault) ?? cards[0];
}
export async function addCard(card: Omit<Card, "id">) {
  if (card.isDefault) await supabase.from("cards").update({ isDefault: false }).eq("ledgerId", card.ledgerId);
  await supabase.from("cards").insert(card);
}
export async function updateCard(id: string, ledgerId: string, patch: Partial<Card>) {
  if (patch.isDefault) await supabase.from("cards").update({ isDefault: false }).eq("ledgerId", ledgerId);
  await supabase.from("cards").update(patch).eq("id", id);
}
export async function deleteCard(id: string) {
  await supabase.from("cards").delete().eq("id", id);
}

// --- members (per ledger) ---
export async function listMembers(ledgerId: string): Promise<Member[]> {
  const { data } = await supabase.from("members").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addMember(ledgerId: string, name: string) {
  await supabase.from("members").insert({ ledgerId, name });
}
export async function deleteMember(id: string) {
  await supabase.from("members").delete().eq("id", id);
}

// --- income sources (per ledger) ---
export async function listIncomeSources(ledgerId: string): Promise<IncomeSource[]> {
  const { data } = await supabase.from("incomeSources").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addIncomeSource(ledgerId: string, name: string, amount: number, day: number) {
  await supabase.from("incomeSources").insert({ ledgerId, name, amount, day });
}
export async function updateIncomeSource(id: string, patch: Partial<IncomeSource>) {
  await supabase.from("incomeSources").update(patch).eq("id", id);
}
export async function deleteIncomeSource(id: string) {
  await supabase.from("incomeSources").delete().eq("id", id);
}
