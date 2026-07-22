-- 할부 자동이체 출금처(카드) 연결.
alter table installments add column if not exists "cardId" uuid references cards(id) on delete set null;
