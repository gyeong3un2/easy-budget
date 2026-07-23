import { useNavigate } from "react-router-dom";
import { useTransactions } from "../hooks/useLiveData";
import { monthlyTotal } from "../lib/aggregate";
import MonthCategoryList from "../components/MonthCategoryList";
import Header from "../components/Header";

// 홈 "어디서 많이 나갔나" 진입: 이번 달 카테고리별 지출(기존 화면).
export default function CategoryMonth() {
  const nav = useNavigate();
  const txs = useTransactions();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const total = monthlyTotal(txs, y, m);

  return (
    <>
      <Header title={`카테고리별 · ${m}월`} onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-[color:var(--sub)]">이번 달 지출</p>
          <p className="text-3xl font-medium tracking-tight">{total.toLocaleString()}<span className="text-lg text-[color:var(--sub)]">원</span></p>
        </div>
        <MonthCategoryList year={y} month={m} />
      </div>
    </>
  );
}
