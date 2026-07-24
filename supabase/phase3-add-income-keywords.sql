-- 빠른 추가: 수입 자동감지 키워드 (rules 패턴 복제)
-- 여러 번 실행해도 안전(idempotent).
create table if not exists "incomeKeywords" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  keyword text not null,
  source text not null
);

alter table "incomeKeywords" enable row level security;

drop policy if exists "member incomeKeywords" on "incomeKeywords";
create policy "member incomeKeywords" on "incomeKeywords"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

-- 기존 장부에 기본 키워드 백필 (이미 있는 장부·키워드는 건너뜀)
insert into "incomeKeywords" ("ledgerId", keyword, source)
select l.id, k.kw, 'default'
from ledgers l
cross join (values ('월급'), ('용돈'), ('입금')) as k(kw)
where not exists (
  select 1 from "incomeKeywords" ik
  where ik."ledgerId" = l.id and ik.keyword = k.kw
);
