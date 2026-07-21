import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addCategory, updateCategory, deleteCategory, countTxByCategory, addUserRule, deleteRule, getRules } from "../lib/api";
import { useCategories, useCurrentLedgerId } from "../hooks/useLiveData";
import CategoryEditSheet, { ICON_CHOICES } from "../components/CategoryEditSheet";
import Header from "../components/Header";
import { CategoryRule } from "../types";

type Editing = { id?: string; name: string; icon: string } | null;

export default function Categories() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const categories = useCategories();
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [q, setQ] = useState("");
  const [kw, setKw] = useState("");
  const [ruleCat, setRuleCat] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

  const reloadRules = () => { if (lid) getRules(lid).then(setRules); };
  useEffect(reloadRules, [lid]);

  const filteredRules = rules.filter((r) => r.keyword.includes(q) || r.category.includes(q));

  async function remove(id: string, name: string) {
    if (name === "기타" || !lid) return;
    const n = await countTxByCategory(lid, name);
    const msg = n > 0
      ? `'${name}'에 지출 ${n}건이 있어요. 삭제하면 그 지출은 '기타'로 옮겨집니다. 그래도 삭제할까요?`
      : `'${name}' 카테고리를 삭제할까요?`;
    if (confirm(msg)) await deleteCategory(id, lid, name);
  }

  return (
    <>
      <Header title="카테고리 · 자동분류" onBack={() => nav(-1)} />
      <div className="p-4">
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-4">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
          <span className="text-[11px] text-neutral-500">카테고리</span>
          <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
            onClick={() => setEditing({ name: "", icon: ICON_CHOICES[0] })}>
            <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
          </button>
        </div>
        {categories.map((c) => (
          <div key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm border-b border-neutral-100 last:border-0">
            <i className={`ti ti-${c.icon} text-base text-neutral-500`} aria-hidden="true" />
            <span className="flex-1">{c.name}</span>
            <button aria-label="수정" onClick={() => setEditing({ id: c.id, name: c.name, icon: c.icon })}><i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" /></button>
            {c.name !== "기타" && (
              <button aria-label="삭제" onClick={() => remove(c.id!, c.name)}><i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" /></button>
            )}
          </div>
        ))}
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">자동 분류 규칙 (사전)</p>
        <div className="px-3 py-2 border-b border-neutral-100">
          <div className="flex items-center gap-1.5 px-2 py-1.5 bg-neutral-50 border border-neutral-200 rounded-full">
            <i className="ti ti-search text-neutral-400 text-sm" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="키워드·카테고리 검색"
              className="flex-1 text-xs outline-none bg-transparent" />
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {filteredRules.map((r) => (
            <div key={r.id} className="flex items-center gap-2 px-3 py-2 text-xs border-b border-neutral-100 last:border-0">
              <span className="flex-1">{r.keyword}{r.source === "user" && <span className="text-neutral-400"> ·직접</span>}</span>
              <span className="text-neutral-500">{r.category}</span>
              <button aria-label="규칙 삭제" onClick={async () => { await deleteRule(r.id!); reloadRules(); }}><i className="ti ti-x text-neutral-300 text-sm" aria-hidden="true" /></button>
            </div>
          ))}
          {filteredRules.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">검색 결과 없음</p>}
        </div>
        <div className="flex items-center gap-2 px-3 py-2 border-t border-neutral-200">
          <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="키워드"
            className="flex-1 text-xs border border-neutral-200 rounded px-2 py-1 outline-none" />
          <select value={ruleCat || categories[0]?.name || ""} onChange={(e) => setRuleCat(e.target.value)} className="text-xs">
            {categories.map((c) => <option key={c.id}>{c.name}</option>)}
          </select>
          <button className="text-xs text-[color:var(--accent)]"
            onClick={async () => {
              const cat = ruleCat || categories[0]?.name;
              if (kw && cat && lid) { await addUserRule(lid, kw, cat); setKw(""); reloadRules(); }
            }}>추가</button>
        </div>
      </div>

      {editing && (
        <CategoryEditSheet
          title={editing.id == null ? "카테고리 추가" : "카테고리 수정"}
          initialName={editing.name}
          initialIcon={editing.icon}
          onClose={() => setEditing(null)}
          onSave={async (name, icon) => {
            if (!lid) return;
            if (editing.id == null) await addCategory(lid, name, icon);
            else await updateCategory(editing.id, lid, editing.name, name, icon);
            setEditing(null);
          }}
        />
      )}
      </div>
    </>
  );
}
