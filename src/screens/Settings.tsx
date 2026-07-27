import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getCurrentLedgerId,
  addIncomeSource, updateIncomeSource, deleteIncomeSource,
  updateMyName, upsertBudget, upsertBudgetConfig, getBudgetConfig,
} from "../lib/api";
import { useIncomeSources, useMyProfile, useIsOwner, useBudgets, useBudgetConfig, useCurrentLedgerId } from "../hooks/useLiveData";
import { budgetForMonth } from "../lib/budget";
import { useAuth } from "../lib/auth";
import Header from "../components/Header";
import IncomeSourceEditSheet from "../components/IncomeSourceEditSheet";
import BudgetEditSheet from "../components/BudgetEditSheet";
import InlineEdit from "../components/InlineEdit";

type EditingSrc = { id?: string; name: string; amount: number; day: number } | null;

export default function Settings() {
  const nav = useNavigate();
  const { signOut } = useAuth();
  const incomeSources = useIncomeSources();
  const me = useMyProfile();
  const isOwner = useIsOwner();
  const [editingSrc, setEditingSrc] = useState<EditingSrc>(null);
  const ledgerId = useCurrentLedgerId();
  const budgets = useBudgets();
  const cfg = useBudgetConfig();
  const now = new Date();
  const curBudget = budgetForMonth(budgets, now.getFullYear(), now.getMonth() + 1);
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [budgetBusy, setBudgetBusy] = useState(false);

  const applyAmount = async (amount: number) => {
    if (!ledgerId || budgetBusy) return;
    setBudgetBusy(true);
    try {
      const eff = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      await upsertBudget(ledgerId, amount, eff);
      const fresh = await getBudgetConfig(ledgerId);
      await upsertBudgetConfig(ledgerId, { enabled: true, warnPct: fresh.warnPct });
      setBudgetSheetOpen(false);
    } finally {
      setBudgetBusy(false);
    }
  };
  const toggleEnabled = async () => {
    if (!ledgerId || budgetBusy) return;
    const fresh = await getBudgetConfig(ledgerId);
    if (!fresh.enabled) {
      if (curBudget == null) { setBudgetSheetOpen(true); return; }
    }
    setBudgetBusy(true);
    try {
      await upsertBudgetConfig(ledgerId, { enabled: !fresh.enabled, warnPct: fresh.warnPct });
    } finally {
      setBudgetBusy(false);
    }
  };
  const setWarn = async (p: number) => {
    if (!ledgerId || budgetBusy) return;
    setBudgetBusy(true);
    try {
      const fresh = await getBudgetConfig(ledgerId);
      await upsertBudgetConfig(ledgerId, { enabled: fresh.enabled, warnPct: p });
    } finally {
      setBudgetBusy(false);
    }
  };

  async function saveSource(name: string, amount: number, day: number) {
    if (editingSrc?.id != null) {
      await updateIncomeSource(editingSrc.id, { name, amount, day });
    } else {
      const lid = getCurrentLedgerId();
      if (lid) await addIncomeSource(lid, name, amount, day);
    }
    setEditingSrc(null);
  }

  return (
    <>
      <Header title="설정" />
      <div className="p-4">
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mb-3 anim-enter">
          <p className="text-[11px] text-[color:var(--sub)] mb-2">내 계정</p>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] text-[color:var(--sub)] w-10">이름</span>
            <InlineEdit key={me.id} value={me.name ?? ""} placeholder="이름"
              className="flex-1 text-sm" onSave={(v) => updateMyName(v)} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[color:var(--sub)] w-10">이메일</span>
            <span className="flex-1 text-sm text-[color:var(--sub)]">{me.email}</span>
          </div>
        </div>

        {isOwner && (
          <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mb-3 anim-enter">
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-semibold">월 예산 사용</span>
              <button
                role="switch"
                aria-checked={cfg.enabled}
                aria-label="월 예산 사용"
                disabled={budgetBusy}
                onClick={toggleEnabled}
                className={`w-11 h-6 rounded-full relative transition-colors ${cfg.enabled ? "bg-[color:var(--accent)]" : "bg-[color:var(--line)]"}`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${cfg.enabled ? "right-0.5" : "left-0.5"}`} />
              </button>
            </div>
            <p className="text-[12px] text-[color:var(--sub)] mt-1.5">홈·월별 분석이 예산 기준으로 표시돼요.</p>
            {cfg.enabled && (
              <>
                <button onClick={() => setBudgetSheetOpen(true)} className="w-full flex items-center justify-between border-t border-[color:var(--line)] mt-3 pt-3 text-left">
                  <span className="text-[14px] text-[color:var(--sub)]">월 예산</span>
                  <span className="text-[16px] font-semibold">{(curBudget ?? 0).toLocaleString()}원 <i className="ti ti-chevron-right text-[color:var(--faint)] text-sm" /></span>
                </button>
                <div className="mt-3">
                  <p className="text-[14px] text-[color:var(--sub)] mb-2">주의 알림 기준</p>
                  <div className="flex gap-1.5">
                    {[70, 80, 90].map((p) => (
                      <button key={p} onClick={() => setWarn(p)}
                        aria-pressed={cfg.warnPct === p}
                        disabled={budgetBusy}
                        className={`flex-1 py-1.5 rounded-full text-[12px] font-medium ${cfg.warnPct === p ? "bg-[color:var(--bg-accent)] text-[color:var(--accent)]" : "bg-[color:var(--line)] text-[color:var(--sub)]"}`}>
                        {p}%
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-[color:var(--faint)] mt-3">{now.getMonth() + 1}월부터 적용 · 이전 달 예산은 유지</p>
              </>
            )}
          </div>
        )}

        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] overflow-hidden shadow-card mb-3 anim-enter" style={{ animationDelay: "60ms" }}>
          <div className="flex items-center justify-between px-3.5 py-3 border-b border-[color:var(--line)]">
            <span className="text-[11px] text-[color:var(--sub)]">고정 수입 (매월)</span>
            {isOwner && (
              <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
                onClick={() => setEditingSrc({ name: "", amount: 0, day: 25 })}>
                <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
              </button>
            )}
          </div>
          {incomeSources.length === 0 && <p className="px-3 py-3 text-xs text-[color:var(--sub)]">"추가"로 월급 등 고정 수입을 등록하세요.</p>}
          {incomeSources.map((s) => (
            <div key={s.id} className="flex items-center gap-2 px-3 py-2.5 text-sm border-b border-[color:var(--line)] last:border-0">
              <div className="flex-1 min-w-0">
                <p className="truncate">{s.name}</p>
                <p className="text-[11px] text-[color:var(--sub)]">매월 {s.day}일 입금</p>
              </div>
              <span className="text-sm font-medium">{s.amount.toLocaleString()}</span>
              {isOwner && (
                <>
                  <button aria-label="수정" onClick={() => setEditingSrc({ id: s.id, name: s.name, amount: s.amount, day: s.day })}>
                    <i className="ti ti-edit text-[color:var(--sub)] text-base" aria-hidden="true" />
                  </button>
                  <button aria-label="삭제" onClick={() => deleteIncomeSource(s.id!)}>
                    <i className="ti ti-trash text-[color:var(--faint)] text-base" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>

        <button onClick={() => nav("/categories")}
          className="w-full flex items-center justify-between bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card px-4 py-3.5 text-sm mb-3">
          <span>분류 · 자동 인식 관리</span>
          <i className="ti ti-chevron-right text-[color:var(--sub)]" aria-hidden="true" />
        </button>

        <button onClick={signOut} className="w-full flex items-center gap-2 bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card px-3 py-3 text-sm text-red-500">
          <i className="ti ti-logout text-base" aria-hidden="true" /> 로그아웃
        </button>
      </div>

      {editingSrc && (
        <IncomeSourceEditSheet
          title={editingSrc.id == null ? "고정 수입 추가" : "고정 수입 수정"}
          initialName={editingSrc.name}
          initialAmount={editingSrc.amount}
          initialDay={editingSrc.day}
          onClose={() => setEditingSrc(null)}
          onSave={saveSource}
        />
      )}

      {budgetSheetOpen && (
        <BudgetEditSheet initial={curBudget ?? 0} onSave={applyAmount} onClose={() => setBudgetSheetOpen(false)} />
      )}
    </>
  );
}
