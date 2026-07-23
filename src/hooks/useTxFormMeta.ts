import { useEffect, useState } from "react";
import { getCurrentLedgerId, listCards, listLedgerMembers } from "../lib/api";
import { supabase } from "../lib/supabase";
import { Card, LedgerMember } from "../types";

// 거래 입력 폼(추가/수정)이 공유하는 메타데이터 로딩.
// 자동 분류 규칙(getRules)·기본 카드(getDefaultCard)는 추가 전용이라 여기 넣지 않는다.
export function useTxFormMeta(ledgerId?: string) {
  const [cards, setCards] = useState<Card[]>([]);
  const [members, setMembers] = useState<LedgerMember[]>([]);
  const [myMemberId, setMyMemberId] = useState<string | undefined>();

  useEffect(() => {
    const lid = ledgerId ?? getCurrentLedgerId();
    if (!lid) return;
    listCards(lid).then(setCards);
    listLedgerMembers(lid).then(async (ms) => {
      setMembers(ms);
      const { data: { user } } = await supabase.auth.getUser();
      setMyMemberId(ms.find((m) => m.userId === user?.id)?.id);
    });
  }, [ledgerId]);

  return { cards, members, myMemberId };
}
