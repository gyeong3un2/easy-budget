-- 패치: profiles.username NOT NULL 제거
-- username은 미사용(표시 이름은 name 컬럼). 라이브 DB에 NOT NULL 제약이 남아 있어
-- 프로필 생성 시 "null value in column username violates not-null constraint" 발생.
alter table profiles alter column username drop not null;
