-- 기존에 schema.sql을 이미 실행하셨다면 이 SQL만 SQL Editor에서 한 번 실행해 주세요.
-- 로그인(auth.users) 없이도 제출자 이름(submitter_name)으로 바로 저장·최신본 교체가 가능해집니다.

alter table submissions add column if not exists submitter_name text;
alter table submissions alter column user_id drop not null;
alter table submissions drop constraint if exists submissions_user_id_fkey;

drop index if exists idx_one_latest_per_user_cycle;
create unique index if not exists idx_one_latest_per_submitter_cycle
  on submissions (cycle_id, submitter_name)
  where is_latest = true and submitter_name is not null;
