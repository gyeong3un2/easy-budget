import { describe, test, expect } from "vitest";
import { pickLedgerId, orderLedgers } from "./ledgerPrefs";
import { Ledger } from "../types";

const L = (id: string): Ledger => ({ id, name: id });

describe("pickLedgerId", () => {
  const ls = [L("a"), L("b"), L("c")];
  test("기본이 유효하면 기본", () => expect(pickLedgerId(ls, "b", "c")).toBe("c"));
  test("기본 무효면 현재", () => expect(pickLedgerId(ls, "b", "zzz")).toBe("b"));
  test("기본·현재 무효면 첫 번째", () => expect(pickLedgerId(ls, null, null)).toBe("a"));
  test("빈 목록이면 null", () => expect(pickLedgerId([], "a", "a")).toBeNull());
});

describe("orderLedgers", () => {
  const ls = [L("a"), L("b"), L("c")];
  test("저장 순서대로 정렬", () => {
    expect(orderLedgers(ls, ["c", "a", "b"]).map((l) => l.id)).toEqual(["c", "a", "b"]);
  });
  test("미등록 항목은 원래 순서로 뒤에", () => {
    expect(orderLedgers(ls, ["c"]).map((l) => l.id)).toEqual(["c", "a", "b"]);
  });
  test("빈 순서면 원본 순서", () => {
    expect(orderLedgers(ls, []).map((l) => l.id)).toEqual(["a", "b", "c"]);
  });
});
