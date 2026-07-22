-- 고정지출(구독) 자동이체 출금처(카드) 표시용 연결.
alter table subscriptions add column if not exists "cardId" uuid references cards(id) on delete set null;
