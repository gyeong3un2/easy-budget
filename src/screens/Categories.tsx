import { useEffect, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { addCategory, updateCategory, deleteCategory, countTxByCategory, addUserRule, deleteRule, getRules, getIncomeKeywords, addIncomeKeyword, deleteIncomeKeyword, setCategoryOrder } from "../lib/api";
import { useCategories, useCurrentLedgerId, useIsOwner } from "../hooks/useLiveData";
import CategoryEditSheet, { ICON_CHOICES } from "../components/CategoryEditSheet";
import Header from "../components/Header";
import SlideToggle from "../components/SlideToggle";
import { catHex } from "../lib/categoryColor";
import { Category, CategoryRule, IncomeKeyword, TxKind } from "../types";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

type Editing = { id?: string; name: string; icon: string; color: string } | null;

function CatRow({ c, kws, open, isOwner, adding, newKw, setNewKw,
  onToggle, onMenu, onStartAdd, onAddWord, onDeleteRule }: {
  c: Category; kws: CategoryRule[]; open: boolean; isOwner: boolean; adding: boolean;
  newKw: string; setNewKw: (v: string) => void;
  onToggle: () => void; onMenu: (e: MouseEvent<HTMLButtonElement>) => void;
  onStartAdd: () => void; onAddWord: () => void; onDeleteRule: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id! });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.9 : 1 };
  const hex = catHex(c.color);
  return (
    <div ref={setNodeRef} style={style}
      className={`border-b border-[color:var(--line)] last:border-0 bg-[color:var(--card)] ${open ? "bg-[color:color-mix(in_srgb,var(--accent)_3%,var(--card))]" : ""}`}>
      <div className="flex items-center gap-1 pl-1.5 pr-2.5 py-1">
        <button aria-label="순서 변경" className="p-1 text-[color:var(--faint)] touch-none cursor-grab active:cursor-grabbing" {...attributes} {...listeners}>
          <i className="ti ti-dots-vertical text-base" aria-hidden="true" />
        </button>
        <button onClick={onToggle} className="flex-1 min-w-0 flex items-center gap-3 py-1.5 text-sm text-left">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
            <i className={`ti ti-${c.icon} text-lg`} aria-hidden="true" />
          </span>
          <span className="flex-1 font-medium truncate">{c.name}</span>
          {kws.length > 0 && <span className="text-[11px] text-[color:var(--faint)] shrink-0">단어 {kws.length}</span>}
          <i className={`ti ti-chevron-${open ? "up" : "down"} text-sm text-[color:var(--faint)] shrink-0`} aria-hidden="true" />
        </button>
        {isOwner && (
          <button aria-label="더보기" className="p-1.5 text-[color:var(--sub)]" onClick={onMenu}>
            <i className="ti ti-dots-vertical text-base" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="pl-[52px] pr-3.5 pb-3 anim-pop">
          <div className="flex flex-wrap gap-1.5 items-center">
            {kws.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1.5 text-xs bg-[color:var(--chip)] border border-[color:var(--line)] rounded-full pl-3 pr-2 py-1">
                {r.keyword}
                {isOwner && <button aria-label="단어 삭제" onClick={() => onDeleteRule(r.id!)}><i className="ti ti-x text-[color:var(--faint)] text-[11px]" aria-hidden="true" /></button>}
              </span>
            ))}
            {kws.length === 0 && !adding && <span className="text-[11px] text-[color:var(--faint)]">감지 단어 없음</span>}

            {isOwner && (adding ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--accent)] bg-[color:var(--card)] pl-3 pr-1 py-0.5">
                <input autoFocus autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  value={newKw} onChange={(e) => setNewKw(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") onAddWord(); }}
                  placeholder="예: 김밥" className="w-20 text-xs outline-none bg-transparent" />
                <button aria-label="단어 추가" onClick={onAddWord} className="w-5 h-5 rounded-full bg-[color:var(--accent)] text-white flex items-center justify-center">
                  <i className="ti ti-check text-[11px]" aria-hidden="true" />
                </button>
              </span>
            ) : (
              <button onClick={onStartAdd}
                className="inline-flex items-center gap-1 text-xs text-[color:var(--accent)] border border-dashed border-[color:color-mix(in_srgb,var(--accent)_55%,var(--line))] bg-[color:var(--bg-accent)] rounded-full px-3 py-1">
                <i className="ti ti-plus text-[11px]" aria-hidden="true" /> 단어
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Categories() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const categories = useCategories();
  const isOwner = useIsOwner();
  const [side, setSide] = useState<TxKind>("expense");
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [openCat, setOpenCat] = useState<string | null>(null); // 감지 단어를 펼친 카테고리 (단일 열림)
  const [addingCat, setAddingCat] = useState<string | null>(null); // 단어 입력 중인 카테고리
  const [newKw, setNewKw] = useState("");
  const [menu, setMenu] = useState<{ name: string; x: number; y: number } | null>(null); // ⋮ 떠있는 메뉴(화면 기준 좌표)
  const [incomeKws, setIncomeKws] = useState<IncomeKeyword[]>([]);
  const [ikw, setIkw] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

  const reloadRules = () => { if (lid) getRules(lid).then(setRules); };
  useEffect(reloadRules, [lid]);
  const reloadKw = () => { if (lid) getIncomeKeywords(lid).then(setIncomeKws); };
  useEffect(reloadKw, [lid]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const rulesFor = (name: string) => rules.filter((r) => r.category === name);

  const toggleCat = (name: string) => {
    setOpenCat((c) => (c === name ? null : name));
    setAddingCat(null); setNewKw(""); setMenu(null);
  };
  const openMenu = (e: MouseEvent<HTMLButtonElement>, name: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenu((m) => (m?.name === name ? null : { name, x: r.right, y: r.bottom }));
  };
  const startAdd = (name: string) => { setAddingCat(name); setNewKw(""); };
  async function addWord(catName: string) {
    const v = newKw.trim();
    if (!v || !lid) return;
    await addUserRule(lid, v, catName);
    setNewKw(""); reloadRules(); // 연속 입력을 위해 입력 상태 유지
  }
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id || !lid) return;
    const ids = categories.map((c) => c.id!);
    const next = arrayMove(ids, ids.indexOf(active.id as string), ids.indexOf(over.id as string));
    setCategoryOrder(lid, next);
    window.dispatchEvent(new Event("categoryorder"));
  };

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
        <SlideToggle value={side} onChange={setSide} textClass="text-[13px]" className="mb-4"
          options={[
            { key: "expense", label: "지출", activeText: "text-[color:var(--up)]" },
            { key: "income", label: "수입", activeText: "text-[color:var(--good)]" },
          ]} />

        {side === "expense" ? (
          <div className="anim-pop">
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

              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={categories.map((c) => c.id!)} strategy={verticalListSortingStrategy}>
                  {categories.map((c) => (
                    <CatRow key={c.id} c={c} kws={rulesFor(c.name)} open={openCat === c.name} isOwner={isOwner}
                      adding={addingCat === c.name} newKw={newKw} setNewKw={setNewKw}
                      onToggle={() => toggleCat(c.name)}
                      onMenu={(e) => openMenu(e, c.name)}
                      onStartAdd={() => startAdd(c.name)}
                      onAddWord={() => addWord(c.name)}
                      onDeleteRule={async (id) => { await deleteRule(id); reloadRules(); }} />
                  ))}
                </SortableContext>
              </DndContext>
            </div>
            <p className="px-1 text-[11px] text-[color:var(--sub)] leading-relaxed">
              카테고리를 열고 감지 단어를 넣으면, 빠른 추가에서 그 단어가 이 카테고리로 자동 분류돼요. 왼쪽 손잡이를 끌어 순서를 바꿀 수 있어요.
            </p>
          </div>
        ) : (
          <div className="anim-pop">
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

        {menu && (() => {
          const c = categories.find((x) => x.name === menu.name);
          if (!c) return null;
          return (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} aria-hidden="true" />
              <div className="fixed z-50 bg-[color:var(--card)] border border-[color:var(--line)] rounded-xl shadow-card py-1 min-w-[128px] anim-pop"
                style={{ top: menu.y + 6, right: Math.max(8, window.innerWidth - menu.x) }}>
                <button className="w-full flex items-center gap-2 px-3.5 py-2.5 text-xs text-left"
                  onClick={() => { setMenu(null); setEditing({ id: c.id, name: c.name, icon: c.icon, color: c.color }); }}>
                  <i className="ti ti-edit text-sm text-[color:var(--sub)]" aria-hidden="true" /> 수정
                </button>
                {c.name !== "기타" && (
                  <button className="w-full flex items-center gap-2 px-3.5 py-2.5 text-xs text-left text-[color:var(--up)]"
                    onClick={() => { setMenu(null); remove(c.id!, c.name); }}>
                    <i className="ti ti-trash text-sm" aria-hidden="true" /> 삭제
                  </button>
                )}
              </div>
            </>
          );
        })()}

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
