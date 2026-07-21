-- 가계부에 이모지 아이콘 컬럼 추가 (구분용, nullable)
-- 기존 행은 icon = null 이며 UI에서 기본 이모지(📒)로 폴백한다.
-- RLS: ledgers 의 기존 update 정책이 owner 의 행 수정을 이미 허용하므로 추가 정책 불필요.
alter table ledgers add column if not exists icon text;
