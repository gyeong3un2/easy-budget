import { useEffect, useState } from "react";
import { useTransactions } from "../hooks/useLiveData";
import { monthlyTotal, monthlyTrend, fixedVsVariable, biggestCategoryChange } from "../lib/aggregate";
import CategoryDonutList from "../components/CategoryDonutList";
import Header from "../components/Header";

// 월별 분석: 히어로(총액·문장형 비교·한 줄 고정·라인) + 인사이트 + 카테고리 도넛+목록. 월 라벨 탭으로 달 전환.
export default function CategorySummary() {
  const txs = useTransactions();
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const [sel, setSel] = useState({ y: curY, m: curM });
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setDrawn(true)); return () => cancelAnimationFrame(id); }, []);

  const trend = monthlyTrend(txs, curY, curM, 6);
  const maxTrend = Math.max(1, ...trend.map((t) => t.total));
  const avg = Math.round(trend.reduce((s, t) => s + t.total, 0) / trend.length);

  const total = monthlyTotal(txs, sel.y, sel.m);
  const [py, pm] = sel.m === 1 ? [sel.y - 1, 12] : [sel.y, sel.m - 1];
  const prevTotal = monthlyTotal(txs, py, pm);
  const delta = total - prevTotal;
  const vsAvg = avg > 0 ? Math.round(((total - avg) / avg) * 100) : null;
  const fv = fixedVsVariable(txs, sel.y, sel.m);
  const fixedPct = total ? Math.round((fv.fixed / total) * 100) : 0;
  const insight = biggestCategoryChange(txs, sel.y, sel.m);

  const W = 300, H = 60, PADY = 6;
  const n = trend.length;
  // x는 월 라벨(균등 6칸)의 각 칸 중앙에 맞춘다.
  const pts = trend.map((t, i) => ({
    x: ((i + 0.5) / n) * W,
    y: H - PADY - (t.total / maxTrend) * (H - PADY * 2),
    t,
  }));
  const pathD = "M " + pts.map((p) => `${p.x} ${p.y}`).join(" L ");
  // 누적 길이로 선택 점의 경로상 위치(%) 계산 → 점이 선을 타고 이동
  const segLen = pts.map((p, i) => (i === 0 ? 0 : Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y)));
  const cum = segLen.reduce<number[]>((a, l, i) => [...a, (a[i - 1] ?? 0) + l], []);
  const totalLen = cum[cum.length - 1] || 1;
  const selIdx = pts.findIndex((p) => p.t.year === sel.y && p.t.month === sel.m);
  const dotPct = selIdx >= 0 ? (cum[selIdx] / totalLen) * 100 : 0;

  return (
    <>
      <Header title="월별 분석" />
      <div className="p-4 flex flex-col gap-3">

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-[11px] text-neutral-400">{sel.m}월 지출</p>
          <p className="text-[30px] font-semibold tracking-tight leading-tight">{total.toLocaleString()}<span className="text-[15px] text-neutral-400 font-normal">원</span></p>
          {prevTotal > 0 && (
            <p className={`text-xs mt-1 ${delta <= 0 ? "text-green-600" : "text-red-500"}`}>
              지난달보다 {Math.abs(delta).toLocaleString()}원 {delta <= 0 ? "덜" : "더"} 썼어요{vsAvg != null && <span className="text-neutral-500"> · 평균 대비 {vsAvg >= 0 ? "+" : ""}{vsAvg}%</span>}
            </p>
          )}
          {fv.fixed > 0 && (
            <p className="text-[11px] text-neutral-400 mt-1.5 pt-2 border-t border-neutral-100">이 중 구독·할부 <b className="text-neutral-600">{fv.fixed.toLocaleString()}원</b> · {fixedPct}%</p>
          )}
          <svg viewBox={`0 0 ${W} ${H + 6}`} className="w-full h-[58px] mt-3">
            <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
              pathLength={100} strokeDasharray={100} strokeDashoffset={drawn ? 0 : 100} style={{ transition: "stroke-dashoffset 0.7s ease-out" }} />
            <circle r="4.5" fill="var(--accent)"
              style={{ offsetPath: `path('${pathD}')`, offsetRotate: "0deg", offsetDistance: `${dotPct}%`, transition: "offset-distance 0.4s ease-out, opacity 0.3s ease-out 0.4s", opacity: drawn ? 1 : 0 }} />
          </svg>
          <div className="flex justify-between gap-1">
            {trend.map((t) => {
              const on = t.year === sel.y && t.month === sel.m;
              return <button key={`${t.year}-${t.month}`} onClick={() => setSel({ y: t.year, m: t.month })}
                className={`flex-1 text-center text-[10px] transition-colors ${on ? "text-[color:var(--accent)] font-medium" : "text-neutral-400"}`}>{t.month}월</button>;
            })}
          </div>
        </div>

        {insight && (
          <div className="flex gap-2 items-start bg-[color:var(--bg-accent)] rounded-xl p-3">
            <i className="ti ti-bulb text-lg mt-0.5 shrink-0 text-[#0c447c]" aria-hidden="true" />
            <p className="text-[12px] leading-relaxed text-[#0c447c]"><b>{insight.category}</b>가 지난달보다 <b>+{insight.delta.toLocaleString()}원</b> 늘어 가장 많이 증가했어요.</p>
          </div>
        )}

        <CategoryDonutList key={`${sel.y}-${sel.m}`} year={sel.y} month={sel.m} />
      </div>
    </>
  );
}
