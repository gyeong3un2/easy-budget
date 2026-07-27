import { supabase } from "./supabase";
import { Transaction, CategoryRule, IncomeKeyword, Ledger, Card, LedgerMember, JoinRequest, Category, IncomeSource, Subscription, Installment, Budget, BudgetConfig } from "../types";
import { DEFAULT_RULES, DEFAULT_CATEGORIES, DEFAULT_INCOME_KEYWORDS } from "./defaults";
import { pickLedgerId } from "./ledgerPrefs";
import { dueInstallmentSeqs, installmentChargeDate } from "./installments";
import { chargedInMonth, subscriptionChargeDate } from "./subscriptions";

const CUR_KEY = "sb.currentLedgerId";
const DEF_KEY = "sb.defaultLedgerId";
const ORDER_KEY = "sb.ledgerOrder";
export function getDefaultLedgerId(): string | null { return localStorage.getItem(DEF_KEY); }
export function setDefaultLedgerId(id: string) { localStorage.setItem(DEF_KEY, id); }
export function clearDefaultLedgerId() { localStorage.removeItem(DEF_KEY); }
export function getLedgerOrder(): string[] { try { return JSON.parse(localStorage.getItem(ORDER_KEY) ?? "[]"); } catch { return []; } }
export function setLedgerOrder(ids: string[]) { localStorage.setItem(ORDER_KEY, JSON.stringify(ids)); }
// 카테고리 표시 순서: 가계부별 로컬 저장(기기 단위 표시 취향). DB 변경 없이 클라이언트에서 정렬.
export function getCategoryOrder(ledgerId: string): string[] { try { return JSON.parse(localStorage.getItem(`sb.catOrder.${ledgerId}`) ?? "[]"); } catch { return []; } }
export function setCategoryOrder(ledgerId: string, ids: string[]) { localStorage.setItem(`sb.catOrder.${ledgerId}`, JSON.stringify(ids)); }

// 데이터 변경 후 훅들이 즉시 리페치하도록 알림 (Realtime 미설정 시에도 동작)
const touch = () => window.dispatchEvent(new Event("datachange"));

// 수동 새로고침: 마운트된 훅들을 강제로 리페치(캐시 갱신). 새로고침 버튼에서 호출.
export function refreshData() { touch(); }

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
  await ensureProfile(); // ledgers.ownerId FK 대상(profiles) 보장 — 세션 타이밍과 무관하게
  const { data, error } = await supabase.from("ledgers")
    .insert({ name, ownerId: user!.id }).select("id").single();
  if (error) throw error;
  const id = data.id as string;
  // owner 멤버십 먼저 생성 (하위 데이터 insert가 멤버 기반 RLS를 통과하려면 필요)
  const prof = await supabase.from("profiles").select("name").eq("id", user!.id).maybeSingle();
  await supabase.from("ledger_members").insert({ ledgerId: id, userId: user!.id, nickname: prof.data?.name ?? "나", role: "owner" });
  // 기본 카테고리/규칙 시드 (가계부별)
  await supabase.from("categories").insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, ledgerId: id })));
  await supabase.from("rules").insert(DEFAULT_RULES.map((r) => ({ ...r, ledgerId: id })));
  await supabase.from("incomeKeywords").insert(DEFAULT_INCOME_KEYWORDS.map((k) => ({ ...k, ledgerId: id })));
  touch();
  return id;
}
export async function updateLedger(id: string, patch: { name?: string; icon?: string }) {
  await supabase.from("ledgers").update(patch).eq("id", id); touch();
}
export async function deleteLedger(id: string) {
  await supabase.from("ledgers").delete().eq("id", id); touch(); // 하위는 on delete cascade
}

// 이메일 인증 후 첫 진입 시 profiles 행 보장 (ledgers.ownerId FK 대상).
// 최초 생성 시에만 가입 시 넣은 이름을 반영 — 기존 name을 null로 덮지 않도록 insert-if-absent.
export async function ensureProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: existing } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (existing) return;
  const name = (user.user_metadata as { name?: string })?.name ?? null;
  const { error } = await supabase.from("profiles").upsert({ id: user.id, name }, { onConflict: "id" });
  if (error) throw error;
}
export async function getMyProfile(): Promise<{ id: string; name: string | null; email: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { id: "", name: null, email: null };
  const { data } = await supabase.from("profiles").select("name").eq("id", user.id).maybeSingle();
  return { id: user.id, name: data?.name ?? null, email: user.email ?? null };
}
export async function updateMyName(name: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (user) await supabase.from("profiles").update({ name: name.trim() }).eq("id", user.id);
}
// 로그인 후 현재 가계부를 보장(자동 생성하지 않음). 가계부가 하나도 없으면 null → 온보딩.
export async function ensureLedger(): Promise<string | null> {
  await ensureProfile();
  const ledgers = await listLedgers();
  const chosen = pickLedgerId(ledgers, getCurrentLedgerId(), getDefaultLedgerId());
  if (!chosen) { localStorage.removeItem(CUR_KEY); return null; }
  setCurrentLedger(chosen);
  return chosen;
}
// 로그아웃/계정 전환 시 이 기기에 남은 가계부 로컬 상태를 전부 초기화
// (이전 계정의 현재/기본/정렬 선택이 다음 계정으로 새지 않도록)
export function resetLedgerCache() {
  localStorage.removeItem(CUR_KEY);
  localStorage.removeItem(DEF_KEY);
  localStorage.removeItem(ORDER_KEY);
}

// --- transactions ---
export async function listTransactions(ledgerId: string): Promise<Transaction[]> {
  const { data } = await supabase.from("transactions").select("*")
    .eq("ledgerId", ledgerId).order("date", { ascending: false });
  return data ?? [];
}
export async function addTransaction(t: Omit<Transaction, "id" | "createdAt">) {
  await supabase.from("transactions").insert(t); touch();
}
export async function updateTransaction(id: string, patch: Partial<Transaction>) {
  await supabase.from("transactions").update(patch).eq("id", id); touch();
}
export async function deleteTransaction(id: string) {
  await supabase.from("transactions").delete().eq("id", id); touch();
}

// --- rules (per ledger) ---
export async function getRules(ledgerId: string): Promise<CategoryRule[]> {
  const { data } = await supabase.from("rules").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addUserRule(ledgerId: string, keyword: string, category: string) {
  await supabase.from("rules").insert({ ledgerId, keyword, category, source: "user" }); touch();
}
export async function deleteRule(id: string) {
  await supabase.from("rules").delete().eq("id", id); touch();
}

// --- income keywords (per ledger) ---
export async function getIncomeKeywords(ledgerId: string): Promise<IncomeKeyword[]> {
  const { data } = await supabase.from("incomeKeywords").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addIncomeKeyword(ledgerId: string, keyword: string) {
  await supabase.from("incomeKeywords").insert({ ledgerId, keyword, source: "user" }); touch();
}
export async function deleteIncomeKeyword(id: string) {
  await supabase.from("incomeKeywords").delete().eq("id", id); touch();
}

// 예산 -----------------------------------------------------------
export async function getBudgets(ledgerId: string): Promise<Budget[]> {
  const { data } = await supabase.from("budgets").select("*").eq("ledgerId", ledgerId).order("effectiveFrom");
  return (data as Budget[]) ?? [];
}
export async function upsertBudget(ledgerId: string, amount: number, effectiveFrom: string) {
  await supabase.from("budgets").upsert({ ledgerId, amount, effectiveFrom }, { onConflict: "ledgerId,effectiveFrom" });
  touch();
}
export async function getBudgetConfig(ledgerId: string): Promise<BudgetConfig> {
  const { data } = await supabase.from("budgetConfig").select("*").eq("ledgerId", ledgerId).maybeSingle();
  return (data as BudgetConfig) ?? { ledgerId, enabled: false, warnPct: 80 };
}
export async function upsertBudgetConfig(ledgerId: string, cfg: { enabled: boolean; warnPct: number }) {
  await supabase.from("budgetConfig").upsert({ ledgerId, ...cfg }, { onConflict: "ledgerId" });
  touch();
}

// --- categories (per ledger) ---
export async function listCategories(ledgerId: string): Promise<Category[]> {
  const { data } = await supabase.from("categories").select("*").eq("ledgerId", ledgerId).order("name");
  return data ?? [];
}
export async function addCategory(ledgerId: string, name: string, icon = "circle", color = "gray") {
  await supabase.from("categories").insert({ ledgerId, name, icon, color }); touch();
}
export async function updateCategory(id: string, ledgerId: string, oldName: string, name: string, icon: string, color?: string) {
  if (name !== oldName) {
    await supabase.from("transactions").update({ category: name }).eq("ledgerId", ledgerId).eq("category", oldName);
    await supabase.from("rules").update({ category: name }).eq("ledgerId", ledgerId).eq("category", oldName);
  }
  const patch: { name: string; icon: string; color?: string } = { name, icon };
  if (color) patch.color = color;
  await supabase.from("categories").update(patch).eq("id", id); touch();
}
export async function countTxByCategory(ledgerId: string, name: string): Promise<number> {
  const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true })
    .eq("ledgerId", ledgerId).eq("category", name);
  return count ?? 0;
}
export async function deleteCategory(id: string, ledgerId: string, name: string) {
  await supabase.from("transactions").update({ category: "기타" }).eq("ledgerId", ledgerId).eq("category", name);
  await supabase.from("rules").delete().eq("ledgerId", ledgerId).eq("category", name);
  await supabase.from("categories").delete().eq("id", id); touch();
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
  await supabase.from("cards").insert(card); touch();
}
export async function updateCard(id: string, ledgerId: string, patch: Partial<Card>) {
  if (patch.isDefault) await supabase.from("cards").update({ isDefault: false }).eq("ledgerId", ledgerId);
  await supabase.from("cards").update(patch).eq("id", id); touch();
}
export async function deleteCard(id: string) {
  await supabase.from("cards").delete().eq("id", id); touch();
}

// --- ledger members (계정 멤버) ---
export async function listLedgerMembers(ledgerId: string): Promise<LedgerMember[]> {
  const { data } = await supabase.from("ledger_members").select("*").eq("ledgerId", ledgerId).order("createdAt");
  return data ?? [];
}
export async function updateMyNickname(memberId: string, nickname: string) {
  await supabase.from("ledger_members").update({ nickname }).eq("id", memberId); touch();
}
export async function removeMember(memberId: string) {
  await supabase.from("ledger_members").delete().eq("id", memberId); touch();
}
export async function leaveLedger(memberId: string) {
  await supabase.from("ledger_members").delete().eq("id", memberId);
  localStorage.removeItem(CUR_KEY); touch();
}
export async function transferOwnership(ledgerId: string, targetUserId: string) {
  const { error } = await supabase.rpc("transfer_ownership", { p_ledger_id: ledgerId, p_target_user: targetUserId });
  if (error) throw error;
  touch();
}

// --- invites / join requests ---
const gen8 = () => String(Math.floor(10000000 + Math.random() * 90000000)); // 8자리
export async function createInvite(ledgerId: string): Promise<{ code: string; expiresAt: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  const code = gen8();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { error } = await supabase.from("ledger_invites").insert({ ledgerId, code, createdBy: user!.id, expiresAt });
  if (error) return createInvite(ledgerId); // 코드 충돌 시 재시도
  touch();
  return { code, expiresAt };
}
export async function requestJoin(code: string, nickname: string): Promise<void> {
  const { error } = await supabase.rpc("request_join", { p_code: code, p_nickname: nickname });
  if (error) {
    if (error.message.includes("already_member")) throw new Error("이미 참여 중인 가계부예요.");
    if (error.message.includes("invalid_or_expired")) throw new Error("코드가 없거나 만료됐어요.");
    throw new Error("참여 요청에 실패했어요.");
  }
}
export async function approveJoin(id: string) { const { error } = await supabase.rpc("approve_join", { p_request_id: id }); if (error) throw error; touch(); }
export async function rejectJoin(id: string) { const { error } = await supabase.rpc("reject_join", { p_request_id: id }); if (error) throw error; touch(); }
export async function myPendingRequests(): Promise<JoinRequest[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase.from("join_requests").select("*").eq("userId", user.id).eq("status", "pending");
  return data ?? [];
}
export async function cancelMyRequest(id: string) { await supabase.from("join_requests").delete().eq("id", id); touch(); }

// --- income sources (per ledger) ---
export async function listIncomeSources(ledgerId: string): Promise<IncomeSource[]> {
  const { data } = await supabase.from("incomeSources").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addIncomeSource(ledgerId: string, name: string, amount: number, day: number) {
  await supabase.from("incomeSources").insert({ ledgerId, name, amount, day }); touch();
}
export async function updateIncomeSource(id: string, patch: Partial<IncomeSource>) {
  await supabase.from("incomeSources").update(patch).eq("id", id); touch();
}
export async function deleteIncomeSource(id: string) {
  await supabase.from("incomeSources").delete().eq("id", id); touch();
}

export async function listSubscriptions(ledgerId: string): Promise<Subscription[]> {
  const { data } = await supabase.from("subscriptions").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function addSubscription(ledgerId: string, name: string, amount: number, intervalMonths: number, startDate: string, cardId?: string, category?: string) {
  await supabase.from("subscriptions").insert({ ledgerId, name, amount, intervalMonths, startDate, cardId: cardId ?? null, category: category ?? null }); touch();
}

// 고정지출을 실제 지출 거래로 기록: 이번 달 청구분 중 아직 안 만든 것만 생성(과거 백필 없음).
export async function catchUpSubscriptions(ledgerId: string): Promise<void> {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const subs = await listSubscriptions(ledgerId);
  if (subs.length === 0) return;
  const createdBy = await getMyMemberId(ledgerId);
  const cards = await listCards(ledgerId);
  const isCredit = (id?: string) => cards.find((c) => c.id === id)?.type === "credit";
  const monthPrefix = `${y}-${String(m).padStart(2, "0")}`;
  const { data } = await supabase.from("transactions")
    .select("subscriptionId,date").eq("ledgerId", ledgerId).not("subscriptionId", "is", null);
  const recorded = new Set(((data ?? []) as { subscriptionId: string; date: string }[])
    .filter((r) => r.date.startsWith(monthPrefix)).map((r) => r.subscriptionId));
  const rows: Omit<Transaction, "id" | "createdAt">[] = [];
  for (const s of subs) {
    if (!chargedInMonth(s, y, m) || recorded.has(s.id!)) continue;
    rows.push({
      ledgerId, kind: "expense", amount: s.amount,
      description: s.name, category: s.category || "기타",
      rawText: "", date: subscriptionChargeDate(s.startDate, y, m),
      createdBy, participantMemberIds: [],
      cardId: s.cardId, settlement: isCredit(s.cardId) ? "pending" : undefined,
      subscriptionId: s.id,
    });
  }
  if (rows.length) { await supabase.from("transactions").insert(rows); touch(); }
}
export async function updateSubscription(id: string, patch: Omit<Partial<Subscription>, "cardId"> & { cardId?: string | null }) {
  await supabase.from("subscriptions").update(patch).eq("id", id); touch();
}
export async function deleteSubscription(id: string) {
  await supabase.from("subscriptions").delete().eq("id", id); touch();
}

export async function getMyMemberId(ledgerId: string): Promise<string | undefined> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return undefined;
  const { data } = await supabase.from("ledger_members").select("id").eq("ledgerId", ledgerId).eq("userId", user.id).maybeSingle();
  return data?.id;
}

export async function listInstallments(ledgerId: string): Promise<Installment[]> {
  const { data } = await supabase.from("installments").select("*").eq("ledgerId", ledgerId);
  return data ?? [];
}
export async function deleteInstallment(id: string) {
  await supabase.from("installments").delete().eq("id", id); touch();
}

// 할부 수정: installment 갱신 + 기존 생성 거래를 지우고 새 값으로 재생성(할부=원본, 거래=파생).
export async function updateInstallment(id: string, f: {
  ledgerId: string; name: string; total: number; months: number; startDate: string; category: string; cardId?: string;
}): Promise<void> {
  const monthlyAmount = Math.round(f.total / f.months);
  await supabase.from("installments").update({ name: f.name, monthlyAmount, months: f.months, startDate: f.startDate, category: f.category, cardId: f.cardId ?? null }).eq("id", id);
  await supabase.from("transactions").delete().eq("installmentId", id);
  await catchUpInstallments(f.ledgerId);
  touch();
}

// 부팅/등록 시: 모든 할부의 밀린 회차 거래를 멱등 생성.
export async function catchUpInstallments(ledgerId: string): Promise<void> {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const insts = await listInstallments(ledgerId);
  if (insts.length === 0) return;
  const createdBy = await getMyMemberId(ledgerId);
  const cards = await listCards(ledgerId);
  const isCredit = (id?: string) => cards.find((c) => c.id === id)?.type === "credit";
  const { data } = await supabase.from("transactions")
    .select("installmentId,installmentSeq").eq("ledgerId", ledgerId).not("installmentId", "is", null);
  const bySeq = new Map<string, number[]>();
  for (const r of (data ?? []) as { installmentId: string; installmentSeq: number }[]) {
    const arr = bySeq.get(r.installmentId) ?? [];
    arr.push(r.installmentSeq);
    bySeq.set(r.installmentId, arr);
  }
  const rows: Omit<Transaction, "id" | "createdAt">[] = [];
  for (const it of insts) {
    for (const seq of dueInstallmentSeqs(it.startDate, it.months, bySeq.get(it.id!) ?? [], y, m)) {
      rows.push({
        ledgerId, kind: "expense", amount: it.monthlyAmount,
        description: `${it.name} (할부 ${seq}/${it.months})`, category: it.category,
        rawText: "", date: installmentChargeDate(it.startDate, seq),
        createdBy, participantMemberIds: [],
        cardId: it.cardId, settlement: isCredit(it.cardId) ? "pending" : undefined,
        installmentId: it.id, installmentSeq: seq,
      });
    }
  }
  if (rows.length) { await supabase.from("transactions").insert(rows); touch(); }
}

// 할부 등록: installment 저장 + 즉시 밀린 회차 보충.
export async function registerInstallment(f: {
  ledgerId: string; name: string; total: number; months: number; startDate: string; category: string; cardId?: string;
}): Promise<string> {
  const monthlyAmount = Math.round(f.total / f.months);
  const { data } = await supabase.from("installments")
    .insert({ ledgerId: f.ledgerId, name: f.name, monthlyAmount, months: f.months, startDate: f.startDate, category: f.category, cardId: f.cardId ?? null })
    .select("id").single();
  const id = (data as { id: string }).id;
  await catchUpInstallments(f.ledgerId);
  return id;
}
