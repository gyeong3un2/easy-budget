-- 할부 원본·회차 거래를 가계부 멤버 누구나 수정·삭제 + 전부 삭제/수정을 한 번에 처리하는 함수.
-- 여러 번 실행해도 안전(idempotent). 테이블 데이터는 바꾸지 않는다.
--
-- 실행 순서
--   1) 먼저 적용돼 있어야 하는 파일: phase2-migration.sql(또는 schema.sql),
--      phase3-add-installments.sql, phase3-add-installment-card.sql
--   2) 이 파일 전체를 Supabase SQL Editor에서 실행
--   3) 그 다음 새 앱 배포(main 푸시)
--
-- 호환성
--   - 구버전 앱: 이 SQL을 먼저 적용해도 그대로 동작한다(정책이 넓어질 뿐, 구버전이 쓰는 요청은 막지 않음).
--     단, 구버전의 "회차 1건 삭제 후 되살아남"과 "할부 수정 시 전부 재생성"은 앱을 갱신해야 사라진다.
--   - 새 앱을 먼저 배포하면: 할부 등록·일반 결제는 동작한다.
--     할부 수정, "앞으로만 중단", "기록까지 전부 삭제"는 함수가 없어 실패 안내가 뜨고 데이터는 바뀌지 않는다.
--     작성자·방장이 아닌 멤버의 회차 수정(함께한 사람·결제 상태)도 실패 안내가 뜬다.

begin;

-- 1) 원본: 멤버면 전부 가능 (phase3-add-installments.sql과 동일, 운영 DB 상태 확인 겸 재적용)
alter table installments enable row level security;
drop policy if exists "member installments" on installments;
create policy "member installments" on installments
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

-- 2) 회차 거래: 같은 가계부의 할부에 연결된 거래만 멤버에게 연다.
--    일반 거래용 기존 정책("member tx update"/"member tx delete")은 건드리지 않는다.
drop policy if exists "member installment tx update" on transactions;
create policy "member installment tx update" on transactions for update
  using (is_ledger_member("ledgerId") and exists (
    select 1 from installments i where i.id = transactions."installmentId" and i."ledgerId" = transactions."ledgerId"))
  with check (is_ledger_member("ledgerId") and exists (
    select 1 from installments i where i.id = transactions."installmentId" and i."ledgerId" = transactions."ledgerId"));

drop policy if exists "member installment tx delete" on transactions;
create policy "member installment tx delete" on transactions for delete
  using (is_ledger_member("ledgerId") and exists (
    select 1 from installments i where i.id = transactions."installmentId" and i."ledgerId" = transactions."ledgerId"));

-- 3) 우회 방지: RLS는 수정 전후 값을 함께 비교하지 못하므로 트리거로 막는다.
--    일반 거래 <-> 회차 전환, 다른 할부·가계부로 이동, 회차의 작성자 변경을 update로 할 수 없다.
--    원본/멤버가 지워질 때 FK(on delete set null)가 비우는 것만 허용. SQL Editor(auth.uid() 없음)는 제외.
create or replace function guard_installment_tx() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if old."installmentId" is null and new."installmentId" is null then return new; end if;

  if new."installmentId" is distinct from old."installmentId"
     and not (new."installmentId" is null
              and not exists (select 1 from installments i where i.id = old."installmentId")) then
    raise exception 'installment_link_locked';
  end if;
  if new."installmentSeq" is distinct from old."installmentSeq"
     or new."ledgerId" is distinct from old."ledgerId" then
    raise exception 'installment_link_locked';
  end if;
  if new."createdBy" is distinct from old."createdBy"
     and not (new."createdBy" is null
              and not exists (select 1 from ledger_members m where m.id = old."createdBy")) then
    raise exception 'installment_link_locked';
  end if;
  return new;
end $$;

drop trigger if exists guard_installment_tx on transactions;
create trigger guard_installment_tx before update on transactions
  for each row execute function guard_installment_tx();

-- 4) 기록까지 전부 삭제. 함수 1회 = 트랜잭션 1개라 중간에 실패하면 모두 되돌아간다.
--    SECURITY INVOKER: 호출한 멤버의 RLS가 그대로 적용된다.
--    p_expected_*: 확인창에 보여준 건수·합계. 그 사이 달라졌으면 지우지 않는다.
create or replace function delete_installment_with_records(
  p_id uuid, p_expected_count integer, p_expected_sum bigint
) returns void language plpgsql security invoker set search_path = public as $$
declare v_ledger uuid; v_count integer; v_sum bigint; v_done integer;
begin
  select "ledgerId" into v_ledger from installments where id = p_id for update; -- 동시 보충(insert)도 대기시킨다
  if not found then raise exception 'installment_not_found'; end if;

  select count(*), coalesce(sum(amount), 0) into v_count, v_sum
    from transactions where "installmentId" = p_id and "ledgerId" = v_ledger;
  if v_count <> p_expected_count or v_sum <> p_expected_sum then raise exception 'installment_changed'; end if;

  delete from transactions where "installmentId" = p_id and "ledgerId" = v_ledger;
  get diagnostics v_done = row_count;
  if v_done <> v_count then raise exception 'installment_partial'; end if;

  delete from installments where id = p_id;
  get diagnostics v_done = row_count;
  if v_done <> 1 then raise exception 'installment_partial'; end if;
end $$;

-- 5) 앞으로만 중단: p_from(앱 기준 다음 달 1일) 이후 회차만 지우고 원본을 지운다.
--    나머지 기록은 FK(on delete set null)로 연결만 끊겨 일반 지출로 남는다.
--    p_expected_*: 확인창에 보여준, 지워질 회차의 건수·합계.
create or replace function stop_installment(
  p_id uuid, p_from date, p_expected_count integer, p_expected_sum bigint
) returns void language plpgsql security invoker set search_path = public as $$
declare v_ledger uuid; v_count integer; v_sum bigint; v_done integer;
begin
  if p_from is null then raise exception 'invalid_from'; end if;
  select "ledgerId" into v_ledger from installments where id = p_id for update;
  if not found then raise exception 'installment_not_found'; end if;

  select count(*), coalesce(sum(amount), 0) into v_count, v_sum
    from transactions where "installmentId" = p_id and "ledgerId" = v_ledger and date >= p_from;
  if v_count <> p_expected_count or v_sum <> p_expected_sum then raise exception 'installment_changed'; end if;

  delete from transactions where "installmentId" = p_id and "ledgerId" = v_ledger and date >= p_from;
  get diagnostics v_done = row_count;
  if v_done <> v_count then raise exception 'installment_partial'; end if;

  delete from installments where id = p_id;
  get diagnostics v_done = row_count;
  if v_done <> 1 then raise exception 'installment_partial'; end if;
end $$;

-- 6) 할부 수정. 거래를 다시 만들지 않고 바뀐 항목만 고친다(함께한 사람·결제 상태는 손대지 않음).
--    p_amount_all / p_card_all: 금액·카드를 지난 기록까지 반영할지. 개월 수가 바뀌면 금액은 항상 전부.
create or replace function update_installment_with_records(
  p_id uuid, p_name text, p_category text, p_months integer, p_start_date date,
  p_monthly integer, p_card_id uuid, p_amount_all boolean, p_card_all boolean,
  p_expected_count integer, p_expected_sum bigint
) returns void language plpgsql security invoker set search_path = public as $$
declare v installments%rowtype; v_count integer; v_sum bigint; v_removed integer; v_done integer;
begin
  select * into v from installments where id = p_id for update;
  if not found then raise exception 'installment_not_found'; end if;

  select count(*), coalesce(sum(amount), 0) into v_count, v_sum
    from transactions where "installmentId" = p_id and "ledgerId" = v."ledgerId";
  if v_count <> p_expected_count or v_sum <> p_expected_sum then raise exception 'installment_changed'; end if;

  update installments set name = p_name, category = p_category, months = p_months,
    "startDate" = p_start_date, "monthlyAmount" = p_monthly, "cardId" = p_card_id
    where id = p_id;
  get diagnostics v_done = row_count;
  if v_done <> 1 then raise exception 'installment_partial'; end if;

  -- 줄어든 개월 수를 넘는 회차만 지운다. 미래로 밀린 회차는 남긴다.
  delete from transactions
    where "installmentId" = p_id and "ledgerId" = v."ledgerId" and "installmentSeq" > p_months;
  get diagnostics v_removed = row_count;

  update transactions t set
    -- 자동 생성된 "이름 (할부 n/N)"으로 시작할 때만 그 부분을 바꾸고, 뒤에 덧붙인 글은 남긴다.
    description = case
      when starts_with(t.description, v.name || ' (할부 ' || t."installmentSeq" || '/' || v.months || ')')
      then p_name || ' (할부 ' || t."installmentSeq" || '/' || p_months || ')'
           || substr(t.description, length(v.name || ' (할부 ' || t."installmentSeq" || '/' || v.months || ')') + 1)
      else t.description end,
    category = case when p_category is distinct from v.category then p_category else t.category end,
    amount = case when p_amount_all or p_months <> v.months then p_monthly else t.amount end,
    "cardId" = case when p_card_all then p_card_id else t."cardId" end,
    date = case when p_start_date <> v."startDate" and t."installmentSeq" is not null
      then (p_start_date + make_interval(months => t."installmentSeq" - 1))::date else t.date end
    where t."installmentId" = p_id and t."ledgerId" = v."ledgerId";
  get diagnostics v_done = row_count;
  if v_done + v_removed <> v_count then raise exception 'installment_partial'; end if;
end $$;

revoke all on function stop_installment(uuid, date, integer, bigint) from public, anon;
grant execute on function stop_installment(uuid, date, integer, bigint) to authenticated;
revoke all on function delete_installment_with_records(uuid, integer, bigint) from public, anon;
grant execute on function delete_installment_with_records(uuid, integer, bigint) to authenticated;
revoke all on function update_installment_with_records(uuid, text, text, integer, date, integer, uuid, boolean, boolean, integer, bigint) from public, anon;
grant execute on function update_installment_with_records(uuid, text, text, integer, date, integer, uuid, boolean, boolean, integer, bigint) to authenticated;

commit;

-- PostgREST가 새 함수를 바로 인식하도록 스키마 캐시 갱신
notify pgrst, 'reload schema';
