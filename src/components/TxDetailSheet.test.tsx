import { describe, test, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import TxDetailSheet from "./TxDetailSheet";
import { Transaction } from "../types";

const { me } = vi.hoisted(() => ({ me: { current: { id: "M2", role: "member", nickname: "나" } } }));
vi.mock("../hooks/useLiveData", () => ({
  useCategories: () => [], useCards: () => [],
  useMembers: () => [{ id: "M1", nickname: "방장" }, { id: "M2", nickname: "나" }],
  useMyMembership: () => me.current,
}));
vi.mock("./TxEditSheet", () => ({ default: () => <p>수정 폼</p> }));
vi.mock("../lib/api", () => ({ deleteTransaction: vi.fn(), updateTransaction: vi.fn() }));
import { deleteTransaction, updateTransaction } from "../lib/api";

const plain: Transaction = { id: "T1", ledgerId: "L1", amount: 1000, description: "커피", category: "식비", rawText: "", date: "2026-12-01", createdBy: "M2", participantMemberIds: [] };
const seq: Transaction = { ...plain, createdBy: "M1", installmentId: "I1", installmentSeq: 1 };
const Loc = () => <p>{`이동:${JSON.stringify(useLocation().state)}`}</p>;
const onClose = vi.fn();
const show = (tx: Transaction) => render(
  <MemoryRouter><Routes>
    <Route path="/" element={<TxDetailSheet tx={tx} onClose={onClose} />} />
    <Route path="/subscriptions" element={<Loc />} />
  </Routes></MemoryRouter>);

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, "confirm").mockReturnValue(true); });

describe("할부 회차", () => {
  test("삭제·수정 버튼이 없고 할부 관리가 해당 할부로 이동한다", () => {
    show(seq);
    expect(screen.queryByText("삭제")).toBeNull();
    expect(screen.queryByText("수정")).toBeNull();
    fireEvent.click(screen.getByText("할부 관리"));
    expect(screen.getByText('이동:{"installmentId":"I1"}')).toBeInTheDocument();
  });
  test("작성자가 아닌 멤버도 함께한 사람만 수정한다", async () => {
    show(seq);
    fireEvent.click(screen.getByText("함께한 사람 수정"));
    fireEvent.click(screen.getByText("방장"));
    fireEvent.click(screen.getByText("저장"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(updateTransaction).toHaveBeenCalledWith("T1", { participantMemberIds: ["M1"] });
  });
});

describe("일반 거래", () => {
  test("작성자는 삭제·수정할 수 있다", async () => {
    show(plain);
    fireEvent.click(screen.getByText("삭제"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(deleteTransaction).toHaveBeenCalledWith("T1");
  });
  test("수정 버튼은 수정 폼을 연다", () => {
    show(plain);
    fireEvent.click(screen.getByText("수정"));
    expect(screen.getByText("수정 폼")).toBeInTheDocument();
  });
  test("남의 거래는 읽기 전용", () => {
    show({ ...plain, createdBy: "M1" });
    expect(screen.queryByText("삭제")).toBeNull();
    expect(screen.queryByText("할부 관리")).toBeNull();
    expect(screen.getByText(/작성자와 방장만/)).toBeInTheDocument();
  });
  test("삭제 실패 시 닫지 않고 알린다", async () => {
    vi.mocked(deleteTransaction).mockRejectedValueOnce({ message: "db down" });
    show(plain);
    fireEvent.click(screen.getByText("삭제"));
    expect(await screen.findByRole("alert")).toHaveTextContent("처리하지 못했어요");
    expect(onClose).not.toHaveBeenCalled();
  });
});
