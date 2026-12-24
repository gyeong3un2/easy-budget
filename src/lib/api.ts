import { supabase } from "./supabase";
import { Transaction, CategoryRule, IncomeKeyword, Ledger, Card, LedgerMember, JoinRequest, Category, IncomeSource, Subscription, Installment, Budget, BudgetConfig } from "../types";
import { DEFAULT_RULES, DEFAULT_CATEGORIES, DEFAULT_INCOME_KEYWORDS } from "./defaults";
import { pickLedgerId } from "./ledgerPrefs";
import { dueInstallmentSeqs, installmentChargeDate, planInstallmentEdit, InstallmentForm, InstallmentEditPlan } from "./installments";
import { UserError } from "./errors";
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
// 등록 id별로 저장을 시도한(응답을 못 받아 서버에 남았을 수 있는) 종류. 성공하면 지운다.
const attempted = new Map<string, Set<"tx" | "installment">>();
function markAttempt(id: string, kind: "tx" | "installment") {
  attempted.set(id, (attempted.get(id) ?? new Set()).add(kind));
}
// 같은 등록을 다른 종류(일반/할부)로 다시 저장할 때, 앞서 저장됐을 수 있는 것을 먼저 지운다.
// 지우기를 먼저 해야 도중에 실패하거나 시트를 닫아도 2건이 되지 않는다. 실패하면 던지고, 재시도하면 이어서 정리한다.
async function clearOtherAttempt(id: string, other: "tx" | "installment") {
  const kinds = attempted.get(id);
  if (!kinds?.has(other)) return;
  if (other === "tx") await deleteTransaction(id);
  else {
    const found = await loadInstallment(id).catch((e) => {
      if ((e as Error).message === "installment_not_found") return null; // 앞선 시도가 저장되지 않았음
      throw e;
    });
    if (found) await deleteInstallmentWithRecords(id, { count: found.records.length, sum: found.records.reduce((s, r) => s + r.amount, 0) });
  }
  kinds.delete(other);
}

// id를 넘기면 같은 id로 다시 저장해도 1건만 남는다(응답 유실 후 재시도 대비).
export async function addTransaction(t: Omit<Transaction, "createdAt">) {
  if (t.id) {
    await clearOtherAttempt(t.id, "installment");
    markAttempt(t.id, "tx");
  }
  const { error } = await supabase.from("transactions").insert(t);
  if (error?.code === "23505" && t.id) {
    // 앞선 시도가 이미 저장됨 → 그 사이 고친 내용만 맞춘다. (undefined는 전송에서 빠지므로 null로)
    const { id, ...rest } = t;
    await updateTransaction(id!, { ...rest, cardId: t.cardId ?? null, settlement: t.settlement ?? null } as unknown as Partial<Transaction>);
    attempted.delete(id!);
    return;
  }
  if (error) throw error;
  if (t.id) attempted.delete(t.id);
  touch();
}
// RLS로 거부되면 오류 없이 0건이 되므로 결과 건수까지 확인한다.
export async function updateTransaction(id: string, patch: Partial<Transaction>) {
  const { data, error } = await supabase.from("transactions").update(patch).eq("id", id).select("id");
  if (error) throw error;
  touch();
  if (!data?.length) throw new UserError("수정할 권한이 없거나 이미 삭제된 내역이에요.");
}
export async function deleteTransaction(id: string) {
  const { data, error } = await supabase.from("transactions").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) {
    // 이미 지워졌으면 성공, 남아 있으면 권한 거부.
    const still = await supabase.from("transactions").select("id").eq("id", id);
    if (still.error) throw still.error;
    if (still.data?.length) throw new UserError("삭제할 권한이 없어요.");
  }
  touch();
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
  const { data, error } = await supabase.from("installments").select("*").eq("ledgerId", ledgerId);
  if (error) throw error;
  return data ?? [];
}
// 할부 원본과 연결된 회차 거래를 서버에서 새로 읽는다(수정·삭제 확인창의 건수·합계 기준).
export async function loadInstallment(id: string): Promise<{ inst: Installment; records: Transaction[] }> {
  const { data: inst, error } = await supabase.from("installments").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!inst) { touch(); throw new Error("installment_not_found"); }
  const tx = await supabase.from("transactions").select("*").eq("installmentId", id).eq("ledgerId", inst.ledgerId);
  if (tx.error) throw tx.error;
  return { inst: inst as Installment, records: (tx.data ?? []) as Transaction[] };
}
// 앞으로만 중단: from(다음 달 1일)부터의 회차와 원본을 DB 함수 1회로 지운다.
// 그 전 기록은 연결이 끊긴 일반 지출로 남는다(FK on delete set null).
export async function stopInstallment(id: string, from: string, expected: { count: number; sum: number }) {
  const { error } = await supabase.rpc("stop_installment", {
    p_id: id, p_from: from, p_expected_count: expected.count, p_expected_sum: expected.sum,
  });
  touch();
  if (error) throw error;
}
// 기록까지 전부 삭제: DB 함수 1회(트랜잭션)로 처리해 일부만 지워지지 않는다.
export async function deleteInstallmentWithRecords(id: string, expected: { count: number; sum: number }) {
  const { error } = await supabase.rpc("delete_installment_with_records", {
    p_id: id, p_expected_count: expected.count, p_expected_sum: expected.sum,
  });
  touch();
  if (error) throw error;
}

// 할부 수정: 있는 거래를 필요한 부분만 고치고(DB 함수 1회), 새로 생긴 회차만 보충한다.
export async function updateInstallment(inst: Installment, f: InstallmentForm, plan: InstallmentEditPlan): Promise<void> {
  const { error } = await supabase.rpc("update_installment_with_records", {
    p_id: inst.id, p_name: f.name, p_category: f.category, p_months: f.months, p_start_date: f.startDate,
    p_monthly: plan.monthly, p_card_id: f.cardId ?? null, p_amount_all: plan.amountAll, p_card_all: plan.cardAll,
    p_expected_count: plan.recordedCount, p_expected_sum: plan.recordedSum,
  });
  touch();
  if (error) throw error;
  await catchUpAfterSave(inst.ledgerId);
}
async function catchUpAfterSave(ledgerId: string) {
  try { await catchUpInstallments(ledgerId); }
  catch { throw new UserError("할부는 저장됐지만 회차 기록을 만들지 못했어요. 다시 저장해 주세요."); }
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
  // 조회 실패를 "기록 없음"으로 보면 전 회차가 중복 생성되므로 반드시 중단한다.
  const { data, error } = await supabase.from("transactions")
    .select("installmentId,installmentSeq").eq("ledgerId", ledgerId).not("installmentId", "is", null);
  if (error) throw error;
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
  if (rows.length) {
    const { error: insertError } = await supabase.from("transactions").insert(rows);
    if (insertError) throw insertError;
    touch();
  }
}

// 할부 등록: installment 저장 + 즉시 밀린 회차 보충.
// id는 등록 1회마다 클라이언트가 만든다. 같은 id로 다시 저장하면 원본은 1건으로 유지된다.
export async function registerInstallment(f: InstallmentForm & { id: string; ledgerId: string }): Promise<string> {
  await clearOtherAttempt(f.id, "tx");
  markAttempt(f.id, "installment");
  const monthlyAmount = Math.round(f.total / f.months);
  const { error } = await supabase.from("installments")
    .insert({ id: f.id, ledgerId: f.ledgerId, name: f.name, monthlyAmount, months: f.months, startDate: f.startDate, category: f.category, cardId: f.cardId ?? null });
  if (error && error.code !== "23505") throw error;
  touch(); // 첫 결제일이 미래라 만들 회차가 없어도 목록에 바로 보이게
  if (error) {
    // 앞선 시도가 이미 저장됨. 그 사이 입력을 고쳤으면 그 내용으로 맞춘다.
    const { inst, records } = await loadInstallment(f.id);
    if (inst.ledgerId !== f.ledgerId) throw new UserError("이 할부는 이미 다른 가계부에 등록됐어요. 고정 지출에서 확인해 주세요.");
    const plan = planInstallmentEdit(inst, records, f, { amountTouched: monthlyAmount !== inst.monthlyAmount, amountScope: "all", cardScope: "all" });
    if (plan.amountChanged || plan.cardChanged || plan.monthsChanged || plan.startChanged || f.name !== inst.name || f.category !== inst.category) {
      await updateInstallment(inst, f, plan);
      attempted.delete(f.id);
      return f.id;
    }
  }
  await catchUpAfterSave(f.ledgerId);
  attempted.delete(f.id);
  return f.id;
}
