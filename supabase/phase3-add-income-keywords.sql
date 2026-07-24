-- 빠른 추가: 수입 자동감지 키워드 (rules 패턴 복제)
create table "incomeKeywords" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  keyword text not null,
  source text not null
);

alter table "incomeKeywords" enable row level security;

create policy "member incomeKeywords" on "incomeKeywords"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

-- 기존 장부에 기본 키워드 백필
insert into "incomeKeywords" ("ledgerId", keyword, source)
select l.id, k.kw, 'default'
from ledgers l
cross join (values ('급여'),('월급'),('상여'),('보너스'),('용돈'),('이자'),('환급'),('정산'),('입금')) as k(kw);
