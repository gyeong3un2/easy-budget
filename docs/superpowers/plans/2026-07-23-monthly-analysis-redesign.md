# 월별 분석 재디자인 Implementation Plan

> REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use `- [ ]`.

**Goal:** 월별 분석을 히어로+라인 / 인사이트 / 카테고리 도넛+목록으로 재디자인. 홈 막대 화면은 유지.

**Note:** Node 22: `export PATH="$HOME/.nvm/versions/node/v22.17.1/bin:$PATH"`. 라이브러리·마이그레이션 없음(SVG 직접).
**참조 스펙:** `docs/superpowers/specs/2026-07-23-monthly-analysis-design.md`

---

## Task 1: `topNWithRest` (TDD)

**Files:** Modify `src/lib/aggregate.ts`, `tests/aggregate.test.ts`

- [ ] Step 1: 테스트 추가 — import에 `topNWithRest` 추가, describe 안에:
```typescript
  it("topNWithRest: 상위 n + 기타", () => {
    const b = [{ category: "a", amount: 50 }, { category: "b", amount: 30 }, { category: "c", amount: 20 }, { category: "d", amount: 10 }];
    expect(topNWithRest(b, 2)).toEqual([{ category: "a", amount: 50 }, { category: "b", amount: 30 }, { category: "기타", amount: 30 }]);
    expect(topNWithRest(b, 10)).toEqual(b);
  });
```
- [ ] Step 2: 실패 확인 `npx vitest run tests/aggregate.test.ts`
- [ ] Step 3: 구현 — aggregate.ts 끝에:
```typescript
export function topNWithRest(breakdown: { category: string; amount: number }[], n: number): { category: string; amount: number }[] {
  if (breakdown.length <= n) return breakdown;
  const top = breakdown.slice(0, n);
  const rest = breakdown.slice(n).reduce((s, c) => s + c.amount, 0);
  return rest > 0 ? [...top, { category: "기타", amount: rest }] : top;
}
```
- [ ] Step 4: 통과 확인
- [ ] Step 5: 커밋 `feat(v3): topNWithRest 집계 함수 + 테스트`

---

## Task 2: `CategoryDonutList` 컴포넌트

**Files:** Create `src/components/CategoryDonutList.tsx` (스펙의 전체 코드; 색 팔레트·도넛 pathLength=100·전체 목록 색점/%/금액/펼침·TxDetailSheet). 타입체크 후 커밋 `feat(v3): CategoryDonutList(도넛+목록) 컴포넌트`.

---

## Task 3: `CategorySummary` 재작성 (월별 분석)

**Files:** Modify `src/screens/CategorySummary.tsx` — 히어로(총액+문장형 비교+한 줄 고정+라인, 월 라벨 버튼 탭 → 달 전환) + 인사이트 + `<CategoryDonutList key year month />`. 헤더 뒤로가기 없음. 타입체크·빌드 후 커밋.

---

## Task 4: 검증
- [ ] `npx vitest run && npx tsc --noEmit && npm run build` 통과.
- [ ] 격리 렌더로 도넛 슬라이스·라인 좌표 시각 확인.
- [ ] 수동: 월 라벨 탭 달 전환, 비교 문구(덜/더·평균), 한 줄 고정, 인사이트, 카테고리 펼침→상세.

## Self-Review
- 스펙 대응(히어로·라인·한줄고정·인사이트·도넛목록). topNWithRest TDD. 홈 막대 유지(MonthCategoryList 불변). `--text-accent` 대신 읽기 쉬운 하드코드 파랑 사용.
