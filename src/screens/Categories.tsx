import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addCategory, updateCategory, deleteCategory, countTxByCategory, addUserRule, deleteRule, getRules, getIncomeKeywords, addIncomeKeyword, deleteIncomeKeyword } from "../lib/api";
import { useCategories, useCurrentLedgerId, useIsOwner } from "../hooks/useLiveData";
import CategoryEditSheet, { ICON_CHOICES } from "../components/CategoryEditSheet";
import Header from "../components/Header";
import SlideToggle from "../components/SlideToggle";
import ChipSelect from "../components/ChipSelect";
import { catHex } from "../lib/categoryColor";
import { CategoryRule, IncomeKeyword, TxKind } from "../types";

type Editing = { id?: string; name: string; icon: string; color: string } | null;

export default function Categories() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const categories = useCategories();
  const isOwner = useIsOwner();
  const [side, setSide] = useState<TxKind>("expense");
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [q, setQ] = useState("");
  const [kw, setKw] = useState("");
  const [ruleCat, setRuleCat] = useState("");
  const [incomeKws, setIncomeKws] = useState<IncomeKeyword[]>([]);
  const [ikw, setIkw] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

  const reloadRules = () => { if (lid) getRules(lid).then(setRules); };
  useEffect(reloadRules, [lid]);
  const reloadKw = () => { if (lid) getIncomeKeywords(lid).then(setIncomeKws); };
  useEffect(reloadKw, [lid]);

  const filteredRules = rules.filter((r) => r.keyword.includes(q) || r.category.includes(q));

  async function remove(id: string, name: string) {
    if (name === "기타" || !lid) return;
    const n = await countTxByCategory(lid, name);
    const msg = n > 0
      ? `'${name}'에 지출 ${n}건이 있어요. 삭제하면 그 지출은 '기타'로 옮겨집니다. 그래도 삭제할까요?`
      : `'${name}' 카테고리를 삭제할까요?`;
    if (confirm(msg)) await deleteCategory(id, lid, name);
  }

  const cardCls = "bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] overflow-hidden shadow-card mb-3";
  const capCls = "px-3 py-2.5 text-[11px] text-[color:var(--sub)] border-b border-[color:var(--line)]";
  const fieldCls = "bg-[color:var(--chip)] border border-[color:var(--line)] rounded-xl px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]";
  const addBtnCls = "flex items-center justify-center gap-1 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl text-xs font-semibold";

  return (
    <>
      <Header title="분류 · 자동 인식" onBack={() => nav(-1)} />
      <div className="p-4">
        {/* 지출/수입 축: 화면 전체를 이 기준으로 가른다 (빠른 추가 칩과 동일 은유) */}
        <SlideToggle value={side} onChange={setSide} textClass="text-[13px]" className="mb-4"
          options={[
            { key: "expense", label: "지출", activeText: "text-[color:var(--up)]" },
            { key: "income", label: "수입", activeText: "text-[color:var(--good)]" },
          ]} />

        {side === "expense" ? (
          <div className="anim-pop">
            {/* 카테고리 */}
            <div className={cardCls}>
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-[color:var(--line)]">
                <span className="text-[11px] text-[color:var(--sub)]">카테고리</span>
                {isOwner && (
                  <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
                    onClick={() => setEditing({ name: "", icon: ICON_CHOICES[0], color: "blue" })}>
                    <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
                  </button>
                )}
              </div>
              {categories.map((c) => {
                const hex = catHex(c.color);
                return (
                  <div key={c.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm border-b border-[color:var(--line)] last:border-0">
                    <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                      <i className={`ti ti-${c.icon} text-lg`} aria-hidden="true" />
                    </span>
                    <span className="flex-1 font-medium">{c.name}</span>
                    {isOwner && <button aria-label="수정" onClick={() => setEditing({ id: c.id, name: c.name, icon: c.icon, color: c.color })}><i className="ti ti-edit text-[color:var(--sub)] text-base" aria-hidden="true" /></button>}
                    {isOwner && c.name !== "기타" && (
                      <button aria-label="삭제" onClick={() => remove(c.id!, c.name)}><i className="ti ti-trash text-[color:var(--faint)] text-base" aria-hidden="true" /></button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 자동 분류 규칙 (키워드 → 카테고리) */}
            <div className={cardCls}>
              <p className={capCls}>자동 분류 규칙 · 키워드 → 카테고리</p>
              <div className="px-3 py-2 border-b border-[color:var(--line)]">
                <div className="flex items-center gap-1.5 px-2 py-1.5 bg-[color:var(--chip)] border border-[color:var(--line)] rounded-full">
                  <i className="ti ti-search text-[color:var(--sub)] text-sm" aria-hidden="true" />
                  <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="키워드·카테고리 검색"
                    className="flex-1 text-xs outline-none bg-transparent" />
                </div>
              </div>
              <div>
                {filteredRules.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 px-3 py-2 text-xs border-b border-[color:var(--line)] last:border-0">
                    <span className="flex-1">{r.keyword}{r.source === "user" && <span className="text-[color:var(--sub)]"> ·직접</span>}</span>
                    <span className="text-[color:var(--sub)]">{r.category}</span>
                    {isOwner && <button aria-label="규칙 삭제" onClick={async () => { await deleteRule(r.id!); reloadRules(); }}><i className="ti ti-x text-[color:var(--faint)] text-sm" aria-hidden="true" /></button>}
                  </div>
                ))}
                {filteredRules.length === 0 && <p className="px-3 py-3 text-xs text-[color:var(--sub)]">검색 결과 없음</p>}
              </div>
              {isOwner && (
                <div className="px-3 py-2.5 border-t border-[color:var(--line)] space-y-2.5">
                  <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="키워드"
                    className={`w-full ${fieldCls}`} />
                  <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                    isActive={(id) => id === (ruleCat || categories[0]?.name)} onPick={setRuleCat} />
                  <button disabled={!kw.trim()} className={`w-full py-2.5 ${addBtnCls}`}
                    onClick={async () => {
                      const cat = ruleCat || categories[0]?.name;
                      if (kw.trim() && cat && lid) { await addUserRule(lid, kw.trim(), cat); setKw(""); reloadRules(); }
                    }}><i className="ti ti-plus text-sm" aria-hidden="true" /> 규칙 추가</button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="anim-pop">
            {/* 수입 감지 키워드 */}
            <div className={cardCls}>
              <p className={capCls}>수입 감지 키워드</p>
              <p className="px-3 py-2 text-[11px] text-[color:var(--sub)] border-b border-[color:var(--line)]">
                이 단어가 들어오면 자동으로 <b className="text-[color:var(--good)]">수입</b>으로 인식해요.
              </p>
              {incomeKws.map((k) => (
                <div key={k.id} className="flex items-center gap-2 px-3 py-2 text-xs border-b border-[color:var(--line)] last:border-0">
                  <span className="flex-1">{k.keyword}{k.source === "user" && <span className="text-[color:var(--sub)]"> ·직접</span>}</span>
                  {isOwner && <button aria-label="키워드 삭제" onClick={async () => { await deleteIncomeKeyword(k.id!); reloadKw(); }}><i className="ti ti-x text-[color:var(--faint)] text-sm" aria-hidden="true" /></button>}
                </div>
              ))}
              {incomeKws.length === 0 && <p className="px-3 py-3 text-xs text-[color:var(--sub)]">키워드 없음</p>}
              {isOwner && (
                <div className="flex items-center gap-2 px-3 py-2.5 border-t border-[color:var(--line)]">
                  <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={ikw} onChange={(e) => setIkw(e.target.value)} placeholder="예: 부업, 배당"
                    className={`flex-1 ${fieldCls}`} />
                  <button disabled={!ikw.trim()} className={`px-4 py-2 shrink-0 ${addBtnCls}`}
                    onClick={async () => { const v = ikw.trim(); if (v && lid) { await addIncomeKeyword(lid, v); setIkw(""); reloadKw(); } }}>추가</button>
                </div>
              )}
            </div>
          </div>
        )}

        {editing && (
          <CategoryEditSheet
            title={editing.id == null ? "카테고리 추가" : "카테고리 수정"}
            initialName={editing.name}
            initialIcon={editing.icon}
            initialColor={editing.color}
            onClose={() => setEditing(null)}
            onSave={async (name, icon, color) => {
              if (!lid) return;
              if (editing.id == null) await addCategory(lid, name, icon, color);
              else await updateCategory(editing.id, lid, editing.name, name, icon, color);
              setEditing(null);
            }}
          />
        )}
      </div>
    </>
  );
}
