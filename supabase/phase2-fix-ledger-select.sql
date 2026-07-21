-- 패치: 가계부 생성 시 RLS 오류 수정
-- createLedger가 insert 직후 방금 만든 행을 되읽을 때(INSERT ... RETURNING),
-- 아직 owner 멤버십이 없어 SELECT 정책(is_ledger_member)이 그 행을 못 봐서
-- "new row violates row-level security policy" 발생. 소유자 본인도 보도록 OR 추가.

drop policy if exists "member ledgers select" on ledgers;
create policy "member ledgers select" on ledgers
  for select using (is_ledger_member(id) or "ownerId" = auth.uid());
