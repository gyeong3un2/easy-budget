import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addCategory, updateCategory, deleteCategory, countTxByCategory, addUserRule, deleteRule, getRules, getIncomeKeywords, addIncomeKeyword, deleteIncomeKeyword } from "../lib/api";
import { useCategories, useCurrentLedgerId, useIsOwner } from "../hooks/useLiveData";
import CategoryEditSheet, { ICON_CHOICES } from "../components/CategoryEditSheet";
import Header from "../components/Header";
import SlideToggle from "../components/SlideToggle";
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
  const [openCat, setOpenCat] = useState<string | null>(null); // 감지 단어를 펼친 카테고리 (단일 열림)
  const [newKw, setNewKw] = useState("");                       // 펼친 카테고리에 추가할 단어
  const [incomeKws, setIncomeKws] = useState<IncomeKeyword[]>([]);
  const [ikw, setIkw] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

  const reloadRules = () => { if (lid) getRules(lid).then(setRules); };
  useEffect(reloadRules, [lid]);
  const reloadKw = () => { if (lid) getIncomeKeywords(lid).then(setIncomeKws); };
  useEffect(reloadKw, [lid]);

  const rulesFor = (name: string) => rules.filter((r) => r.category === name);
  const toggleCat = (name: string) => { setOpenCat((c) => (c === name ? null : name)); setNewKw(""); };

  async function addWord(catName: string) {
    const v = newKw.trim();
    if (!v || !lid) return;
    await addUserRule(lid, v, catName);
    setNewKw("");
    reloadRules();
  }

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
            {/* 카테고리 + 감지 단어: 규칙(키워드→카테고리)을 카테고리에 묶어 보여준다 */}
            <div className={cardCls}>
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-[color:var(--line)]">
                <span className="text-[11px] text-[color:var(--sub)]">카테고리 · 감지 단어</span>
                {isOwner && (
                  <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
                    onClick={() => setEditing({ name: "", icon: ICON_CHOICES[0], color: "blue" })}>
                    <i className="ti ti-plus text-sm" aria-hidden="true" /> 카테고리
                  </button>
                )}
              </div>

              {categories.map((c) => {
                const hex = catHex(c.color);
                const kws = rulesFor(c.name);
                const open = openCat === c.name;
                return (
                  <div key={c.id} className={`border-b border-[color:var(--line)] last:border-0 ${open ? "bg-[color:color-mix(in_srgb,var(--accent)_3%,transparent)]" : ""}`}>
                    <button onClick={() => toggleCat(c.name)} className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm text-left">
                      <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                        <i className={`ti ti-${c.icon} text-lg`} aria-hidden="true" />
                      </span>
                      <span className="flex-1 font-medium">{c.name}</span>
                      {kws.length > 0 && <span className="text-[11px] text-[color:var(--faint)]">단어 {kws.length}</span>}
                      <i className={`ti ti-chevron-${open ? "up" : "down"} text-sm text-[color:var(--faint)]`} aria-hidden="true" />
                    </button>

                    {open && (
                      <div className="pl-[52px] pr-3.5 pb-3 anim-pop space-y-2.5">
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {kws.map((r) => (
                            <span key={r.id} className="inline-flex items-center gap-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--line)] rounded-full pl-3 pr-2 py-1">
                              {r.keyword}
                              {isOwner && <button aria-label="단어 삭제" onClick={async () => { await deleteRule(r.id!); reloadRules(); }}><i className="ti ti-x text-[color:var(--faint)] text-[11px]" aria-hidden="true" /></button>}
                            </span>
                          ))}
                          {kws.length === 0 && <span className="text-[11px] text-[color:var(--faint)]">감지 단어 없음</span>}
                        </div>

                        {isOwner && (
                          <div className="flex items-center gap-2">
                            <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={newKw} onChange={(e) => setNewKw(e.target.value)}
                              onKeyDown={(e) => { if (e.key === "Enter") addWord(c.name); }}
                              placeholder="단어 추가 (예: 김밥)" className={`flex-1 ${fieldCls}`} />
                            <button disabled={!newKw.trim()} className={`px-4 py-2 shrink-0 ${addBtnCls}`} onClick={() => addWord(c.name)}>추가</button>
                          </div>
                        )}

                        {isOwner && (
                          <div className="flex justify-end gap-3 pt-0.5 text-[11px]">
                            <button className="text-[color:var(--sub)]" onClick={() => setEditing({ id: c.id, name: c.name, icon: c.icon, color: c.color })}>카테고리 수정</button>
                            {c.name !== "기타" && <button className="text-[color:var(--up)]" onClick={() => remove(c.id!, c.name)}>삭제</button>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="px-1 text-[11px] text-[color:var(--sub)] leading-relaxed">
              카테고리를 열고 감지 단어를 넣으면, 빠른 추가에서 그 단어가 이 카테고리로 자동 분류돼요.
            </p>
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
