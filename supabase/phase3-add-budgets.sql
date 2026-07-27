-- 월 예산: 금액 이력(budgets, effective-dated) + 가계부당 설정(budgetConfig)
-- 여러 번 실행해도 안전(idempotent). rules/incomeKeywords 정책 패턴 복제.

create table if not exists "budgets" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  amount integer not null,
  "effectiveFrom" text not null,
  unique ("ledgerId", "effectiveFrom")
);

alter table "budgets" enable row level security;
drop policy if exists "member budgets" on "budgets";
create policy "member budgets" on "budgets"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

create table if not exists "budgetConfig" (
  "ledgerId" uuid primary key references ledgers(id) on delete cascade,
  enabled boolean not null default false,
  "warnPct" integer not null default 80
);

alter table "budgetConfig" enable row level security;
drop policy if exists "member budgetConfig" on "budgetConfig";
create policy "member budgetConfig" on "budgetConfig"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));
