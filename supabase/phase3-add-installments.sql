create table if not exists "installments" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  "monthlyAmount" integer not null,
  months integer not null,
  "startDate" date not null,
  category text not null
);
alter table "installments" enable row level security;
create policy "member installments" on "installments"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

alter table transactions add column if not exists "installmentId" uuid references installments(id) on delete set null;
alter table transactions add column if not exists "installmentSeq" integer;
