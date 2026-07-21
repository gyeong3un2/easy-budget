-- 카드에 결제 통장/은행 필드 추가 (자유 입력, nullable)
-- 삼성카드라도 실제 출금 통장은 다른 은행일 수 있어 사용자가 직접 적는다.
alter table cards add column if not exists "bankAccount" text;
