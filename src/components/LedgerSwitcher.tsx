import { useState } from "react";
import { useNavigate } from "react-router-dom";
import BottomSheet from "./BottomSheet";
import { useLedgers, useCurrentLedgerId, useMyProfile, useLedgerMeta, LedgerMeta } from "../hooks/useLiveData";
import {
  setCurrentLedger, createLedger,
  getDefaultLedgerId, setDefaultLedgerId, clearDefaultLedgerId, setLedgerOrder,
} from "../lib/api";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Ledger } from "../types";
import JoinSheet from "./JoinSheet";

const switchTo = (id: string) => { setCurrentLedger(id); window.dispatchEvent(new Event("ledgerchange")); };

function LedgerRow({ l, info, isCurrent, isDefault, onSwitch, onManage, onToggleDefault }: {
  l: Ledger; info?: LedgerMeta; isCurrent: boolean; isDefault: boolean;
  onSwitch: () => void; onManage: () => void; onToggleDefault: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: l.id! });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined, opacity: isDragging ? 0.9 : 1 };
  const isOwner = info?.myRole === "owner";
  const count = info?.count ?? 1;
  return (
    <div ref={setNodeRef} style={style}
      className={`flex items-center gap-2 rounded-xl px-2 py-2.5 mb-1.5 border bg-[color:var(--card)] ${isCurrent ? "border-[color:var(--accent)] bg-[color:var(--bg-accent)]" : "border-[color:var(--line)]"}`}>
      <button aria-label="순서 변경" className="p-1 text-[color:var(--faint)] touch-none cursor-grab active:cursor-grabbing" {...attributes} {...listeners}>
        <i className="ti ti-grip-vertical text-base" aria-hidden="true" />
      </button>
      <i className={`ti ti-${l.icon ?? "book"} text-lg ${isCurrent ? "text-[color:var(--accent)]" : "text-[color:var(--sub)]"}`} aria-hidden="true" />
      <button className="flex-1 min-w-0 text-left" onClick={onSwitch}>
        <p className={`text-sm truncate ${isCurrent ? "text-[color:var(--accent)] font-medium" : ""}`}>{l.name}</p>
        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[color:var(--sub)] flex-wrap">
          {isDefault && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-1.5">기본</span>}
          <span className={`rounded-full px-1.5 py-0.5 ${isOwner ? "text-[color:var(--accent)] bg-[color:var(--card)]" : "text-[color:var(--sub)] bg-[color:var(--chip)]"}`}>
            {isOwner ? "소유자" : "공유됨"}
          </span>
          <span className="flex items-center gap-0.5"><i className="ti ti-users text-xs" aria-hidden="true" />{count > 1 ? `멤버 ${count}` : "나만"}</span>
          {info && info.pending > 0 && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--card)] rounded-full px-1.5">요청 {info.pending}</span>}
        </div>
      </button>
      <button aria-label={isDefault ? "기본 해제" : "기본으로 설정"} className="p-1" onClick={onToggleDefault}>
        <i className={`ti ti-star text-base ${isDefault ? "text-[color:var(--accent)]" : "text-[color:var(--faint)]"}`} aria-hidden="true" />
      </button>
      <button aria-label={isCurrent ? "가계부 관리" : "가계부 수정"} className="p-1" onClick={onManage}>
        <i className={`ti ${isCurrent ? "ti-settings" : "ti-edit"} text-[color:var(--sub)] text-base`} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function LedgerSwitcher({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const ledgers = useLedgers();
  const currentId = useCurrentLedgerId();
  const meta = useLedgerMeta();
  const me = useMyProfile();
  const [newName, setNewName] = useState("");
  const [join, setJoin] = useState(false);
  const [defaultId, setDefId] = useState<string | null>(getDefaultLedgerId());

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const totalPending = Object.values(meta).reduce((s, m) => s + m.pending, 0);

  const manage = (id: string) => { if (id !== currentId) switchTo(id); nav("/ledger"); onClose(); };
  const toggleDefault = (id: string) => {
    if (defaultId === id) { clearDefaultLedgerId(); setDefId(null); }
    else { setDefaultLedgerId(id); setDefId(id); }
  };
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = ledgers.map((l) => l.id!);
    const next = arrayMove(ids, ids.indexOf(active.id as string), ids.indexOf(over.id as string));
    setLedgerOrder(next);
    window.dispatchEvent(new Event("ledgerorder"));
  };

  return (
    <>
      <BottomSheet onClose={onClose}>
        <div className="flex items-center justify-between mb-2.5">
          <p className="text-sm font-medium">가계부</p>
          {totalPending > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-[color:var(--sub)]">
              <i className="ti ti-bell text-sm" aria-hidden="true" /> 대기 요청
              <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-1.5">{totalPending}</span>
            </span>
          )}
        </div>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ledgers.map((l) => l.id!)} strategy={verticalListSortingStrategy}>
            {ledgers.map((l) => (
              <LedgerRow key={l.id} l={l} info={meta[l.id!]} isCurrent={l.id === currentId} isDefault={l.id === defaultId}
                onSwitch={() => { switchTo(l.id!); onClose(); }}
                onManage={() => manage(l.id!)}
                onToggleDefault={() => toggleDefault(l.id!)} />
            ))}
          </SortableContext>
        </DndContext>

        <div className="flex items-center gap-2 mt-2 pt-3 border-t border-[color:var(--line)]">
          <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="새 가계부 이름"
            className="flex-1 text-sm border border-[color:var(--line)] rounded-lg px-3 py-2 outline-none" />
          <button className="text-sm text-[color:var(--accent)]"
            onClick={async () => { if (newName) { const id = await createLedger(newName); switchTo(id); setNewName(""); onClose(); } }}>추가</button>
        </div>
        <button className="w-full flex items-center justify-center gap-1.5 mt-2 text-sm text-[color:var(--sub)] py-2"
          onClick={() => setJoin(true)}>
          <i className="ti ti-ticket text-base" aria-hidden="true" /> 초대 코드로 참여
        </button>
      </BottomSheet>
      {join && <JoinSheet defaultName={me.name ?? ""} onClose={() => setJoin(false)} />}
    </>
  );
}
