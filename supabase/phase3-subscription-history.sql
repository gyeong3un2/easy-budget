-- 고정지출을 실제 지출 거래로 기록: 구독에 카테고리, 거래에 소속 구독 링크.
alter table subscriptions add column if not exists category text;
alter table transactions add column if not exists "subscriptionId" uuid references subscriptions(id) on delete set null;
