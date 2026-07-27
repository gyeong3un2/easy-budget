import { useEffect, useRef, useState } from "react";
import { useTransactions, useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { monthlyTotal, monthlyTrend, fixedVsVariable, biggestCategoryChange } from "../lib/aggregate";
import { budgetForMonth, budgetStatus, pacePosition } from "../lib/budget";
import CategoryDonutList from "../components/CategoryDonutList";
import BudgetBar from "../components/BudgetBar";
import AnimatedNumber from "../components/AnimatedNumber";
import Header from "../components/Header";

// 월별 분석: 히어로(총액·문장형 비교·한 줄 고정·라인) + 인사이트 + 카테고리 도넛+목록.
// 월 라벨 탭으로 달 전환(선을 따라 이동), ‹ › 로 6개월 창을 앞뒤로 넘김.
export default function CategorySummary() {
  const txs = useTransactions();
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const [sel, setSel] = useState({ y: curY, m: curM });
  const [winEnd, setWinEnd] = useState({ y: curY, m: curM }); // 6개월 창의 마지막(오른쪽) 달
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setDrawn(true)); return () => cancelAnimationFrame(id); }, []);

  const trend = monthlyTrend(txs, winEnd.y, winEnd.m, 6);
  const maxTrend = Math.max(1, ...trend.map((t) => t.total));
  const avg = Math.round(trend.reduce((s, t) => s + t.total, 0) / trend.length);

  const total = monthlyTotal(txs, sel.y, sel.m);
  const budgets = useBudgets();
  const budgetCfg = useBudgetConfig();
  const selBudget = budgetForMonth(budgets, sel.y, sel.m);
  const budgetOn = budgetCfg.enabled && selBudget != null;
  const selStatus = budgetOn ? budgetStatus(total, selBudget!, budgetCfg.warnPct) : "ok";
  const selPct = budgetOn && selBudget! > 0 ? Math.round((total / selBudget!) * 100) : 0;
  const selPace = budgetOn ? pacePosition(sel.y, sel.m, new Date()) : null;
  const withinBudget = budgetOn && total < selBudget!;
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
  const selIdx = Math.max(0, trend.findIndex((t) => t.year === sel.y && t.month === sel.m));

  // 점을 선(폴리라인)을 따라 이동시킨다: 실수 인덱스 pos를 selIdx로 rAF 트윈,
  // 각 구간은 인접 꼭짓점 사이 선형 보간이라 점이 정확히 선 위를 지난다.
  const posRef = useRef(selIdx);
  const [pos, setPos] = useState(selIdx);
  const rafRef = useRef(0);
  useEffect(() => {
    const start = posRef.current;
    const target = selIdx;
    if (start === target) return;
    let t0 = 0;
    const dur = 320 + Math.min(4, Math.abs(target - start)) * 80;
    const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
    const step = (t: number) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / dur);
      const p = start + (target - start) * ease(k);
      posRef.current = p;
      setPos(p);
      if (k < 1) rafRef.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [selIdx]);

  const cp = Math.max(0, Math.min(pts.length - 1, pos));
  const i0 = Math.floor(cp), i1 = Math.min(pts.length - 1, Math.ceil(cp)), f = cp - i0;
  const dotX = pts[i0].x + (pts[i1].x - pts[i0].x) * f;
  const dotY = pts[i0].y + (pts[i1].y - pts[i0].y) * f;

  // 창 넘기기(6개월 단위). 앞으로는 이번 달을 넘지 않는다.
  const canFwd = winEnd.y < curY || (winEnd.y === curY && winEnd.m < curM);
  const earliest = txs.length ? txs.reduce((min, t) => (t.date < min ? t.date : min), txs[0].date) : null;
  const first = trend[0];
  const canBack = earliest
    ? first.year > +earliest.slice(0, 4) || (first.year === +earliest.slice(0, 4) && first.month > +earliest.slice(5, 7))
    : false;
  const shift = (d: number) => {
    const dt = new Date(winEnd.y, winEnd.m - 1 + d, 1);
    let ny = dt.getFullYear(), nm = dt.getMonth() + 1;
    if (d > 0 && (ny > curY || (ny === curY && nm > curM))) { ny = curY; nm = curM; }
    setWinEnd({ y: ny, m: nm });
    setSel({ y: ny, m: nm });
  };

  return (
    <>
      <Header title="월별 분석" />
      <div className="p-4 flex flex-col gap-3">

        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card">
          <p className="text-[12px] text-[color:var(--sub)]">{sel.m}월 지출</p>
          <p className="text-[30px] font-extrabold tracking-tight leading-tight tabular-nums"><AnimatedNumber value={total} /><span className="text-[15px] text-[color:var(--sub)] font-semibold">원</span></p>
          {budgetOn && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full mt-2"
              style={{ background: withinBudget ? "#e7f7ef" : "#fdecee", color: withinBudget ? "#0a7f4e" : "#c0303b" }}>
              <i className={`ti ${withinBudget ? "ti-check" : "ti-alert-triangle"} text-[11px]`} aria-hidden="true" />
              {withinBudget ? "예산 내" : "예산 초과"}
            </span>
          )}
          {prevTotal > 0 && (
            <p className={`text-xs mt-1 font-medium ${delta <= 0 ? "text-[color:var(--good)]" : "text-[color:var(--up)]"}`}>
              지난달보다 {Math.abs(delta).toLocaleString()}원 {delta <= 0 ? "덜" : "더"} 썼어요{vsAvg != null && <span className="text-[color:var(--sub)] font-normal"> · 평균 대비 {vsAvg >= 0 ? "+" : ""}{vsAvg}%</span>}
            </p>
          )}
          {fv.fixed > 0 && (
            <p className="text-[11px] text-[color:var(--sub)] mt-1.5 pt-2 border-t border-[color:var(--line)]">이 중 구독·할부 <b className="text-[color:var(--ink)]">{fv.fixed.toLocaleString()}원</b> · {fixedPct}%</p>
          )}

          {budgetOn && (
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[12px] text-[color:var(--sub)]">예산 {selBudget!.toLocaleString()}원</span>
                <span className="text-[12px] font-medium" style={{ color: selStatus === "over" ? "var(--up)" : selStatus === "warn" ? "#b06f00" : "var(--accent)" }}>{selPct}% 사용</span>
              </div>
              <BudgetBar spent={total} budget={selBudget!} status={selStatus} pace={selPace} />
            </div>
          )}

          <div className="flex items-center justify-between mt-3 mb-1">
            <button aria-label="이전 6개월" disabled={!canBack} onClick={() => shift(-6)} className="p-1 -ml-1 disabled:opacity-25">
              <i className="ti ti-chevron-left text-[color:var(--sub)] text-base" aria-hidden="true" />
            </button>
            <span className="text-[11px] text-[color:var(--faint)]">{first.year}.{first.month} – {trend[n - 1].year}.{trend[n - 1].month}</span>
            <button aria-label="다음 6개월" disabled={!canFwd} onClick={() => shift(6)} className="p-1 -mr-1 disabled:opacity-25">
              <i className="ti ti-chevron-right text-[color:var(--sub)] text-base" aria-hidden="true" />
            </button>
          </div>

          {/* 컨테이너 종횡비를 viewBox와 동일하게 맞춰 균일 축소 → x가 전체폭에 선형 매핑(라벨 정렬)되고
              점(circle)도 원형·선 위에 정확히 붙는다. preserveAspectRatio 기본값(meet) 그대로 사용. */}
          <div className="w-full" style={{ aspectRatio: `${W} / ${H + 6}` }}>
            <svg viewBox={`0 0 ${W} ${H + 6}`} className="block w-full h-full overflow-visible">
              <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                pathLength={100} strokeDasharray={100} strokeDashoffset={drawn ? 0 : 100} style={{ transition: "stroke-dashoffset 0.7s ease-out" }} />
              <circle cx={dotX} cy={dotY} r={4.5} fill="var(--accent)" stroke="#fff" strokeWidth={2}
                style={{ transition: "opacity 0.3s ease-out 0.4s", opacity: drawn ? 1 : 0 }} />
            </svg>
          </div>
          <div className="flex">
            {trend.map((t) => {
              const on = t.year === sel.y && t.month === sel.m;
              return <button key={`${t.year}-${t.month}`} onClick={() => setSel({ y: t.year, m: t.month })}
                className={`flex-1 text-center text-[10px] transition-colors ${on ? "text-[color:var(--accent)] font-bold" : "text-[color:var(--faint)]"}`}>{t.month}월</button>;
            })}
          </div>
        </div>

        {insight && (
          <div className="flex gap-2 items-center bg-[color:var(--bg-accent)] rounded-xl p-3">
            <i className="ti ti-bulb text-lg shrink-0 text-[#0c447c]" aria-hidden="true" />
            <p className="text-[12px] leading-relaxed text-[#0c447c]"><b>{insight.category}</b>가 지난달보다 <b>+{insight.delta.toLocaleString()}원</b> 늘어 가장 많이 증가했어요.</p>
          </div>
        )}

        <CategoryDonutList key={`${sel.y}-${sel.m}`} year={sel.y} month={sel.m} />
      </div>
    </>
  );
}
