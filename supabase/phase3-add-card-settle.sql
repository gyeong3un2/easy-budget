-- 카드 정산 방식: 건별(item, 기본) / 금액(amount)
-- 금액 모드는 이번 결제 회차에 통장에 넣어둔 금액만 저장하고, 회차가 바뀌면(prepaidCycle 불일치) 0으로 취급.
alter table cards add column if not exists "settleMode" text not null default 'item';
alter table cards add column if not exists "prepaidAmount" integer not null default 0;
alter table cards add column if not exists "prepaidCycle" text;
