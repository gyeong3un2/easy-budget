import { describe, test, expect } from "vitest";
import { buildTxEditFields } from "./buildTxEditFields";
import { Card } from "../types";

const credit: Card = { id: "c1", ledgerId: "l1", name: "신용", type: "credit" } as Card;
const check: Card = { id: "c2", ledgerId: "l1", name: "체크", type: "check" } as Card;

const base = {
  kind: "expense" as const,
  amount: 5000,
  description: "점심",
  category: "식비",
  date: "2026-07-22",
  cardId: undefined as string | undefined,
  participantIds: ["m1"],
  cards: [credit, check],
  prevSettlement: undefined as "pending" | "prefunded" | "paid" | undefined,
};

describe("buildTxEditFields", () => {
  test("지출 + 신용카드: 기존 settlement 보존", () => {
    const f = buildTxEditFields({ ...base, cardId: "c1", prevSettlement: "paid" });
    expect(f.settlement).toBe("paid");
    expect(f.cardId).toBe("c1");
    expect(f.category).toBe("식비");
    expect(f.participantMemberIds).toEqual(["m1"]);
  });

  test("지출 + 신용카드, 기존 settlement 없음: pending 기본값", () => {
    const f = buildTxEditFields({ ...base, cardId: "c1", prevSettlement: undefined });
    expect(f.settlement).toBe("pending");
  });

  test("지출 + 체크카드: settlement 없음", () => {
    const f = buildTxEditFields({ ...base, cardId: "c2", prevSettlement: "paid" });
    expect(f.settlement).toBeUndefined();
  });

  test("수입: category '수입', 카드·참여자 비움, settlement 없음", () => {
    const f = buildTxEditFields({ ...base, kind: "income", cardId: "c1", prevSettlement: "paid" });
    expect(f.category).toBe("수입");
    expect(f.cardId).toBeUndefined();
    expect(f.participantMemberIds).toEqual([]);
    expect(f.settlement).toBeUndefined();
    expect(f.amount).toBe(5000);
  });
});
