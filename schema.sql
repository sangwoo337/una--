-- UNA 작업심의 취합 허브 DB 스키마 + RLS 보안 정책
-- Supabase SQL Editor에 그대로 붙여넣어 실행하세요.

create extension if not exists pgcrypto;

-- 1) 사용자 프로필 & 권한
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null,
  department text default '수도권안전/구축팀',
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

-- 신규 가입 시 profiles 자동 생성 트리거
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    'member'
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2) 정기 취합 스케줄 (매일 / 매주)
create table if not exists schedules (
  id uuid primary key default gen_random_uuid(),
  title text not null default '주간 작업심의 대상 취합',
  frequency text not null default 'weekly' check (frequency in ('daily', 'weekly')),
  day_of_week int default 2, -- 0(일)~6(토), 기본 화요일(2)
  cutoff_time time not null default '17:00',
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into schedules (title, frequency, day_of_week, cutoff_time)
select '주간 작업심의 대상 취합', 'weekly', 2, '17:00'
where not exists (select 1 from schedules);

-- 3) 취합 회차 (Open / Closed)
create table if not exists collection_cycles (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid references schedules(id),
  title text not null,
  cutoff_date date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

insert into collection_cycles (schedule_id, title, cutoff_date, status)
select s.id, '초기 심의 회차 (' || to_char(current_date, 'YYYY-MM-DD') || ')', current_date, 'open'
from schedules s
where not exists (select 1 from collection_cycles where status = 'open')
limit 1;

-- 4) 제출 이력 (동일 회차·동일 사용자 최신본 1건만 is_latest = true)
create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references collection_cycles(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  version int not null default 1,
  file_name text not null,
  row_count int not null default 0,
  s_risk_count int not null default 0,
  is_latest boolean not null default true,
  uploaded_at timestamptz not null default now()
);

create unique index if not exists idx_one_latest_per_user_cycle
  on submissions (cycle_id, user_id)
  where is_latest = true;

-- 5) 파싱된 작업심의 세부데이터 행
create table if not exists submission_rows (
  id bigserial primary key,
  submission_id uuid not null references submissions(id) on delete cascade,
  cycle_id uuid not null references collection_cycles(id) on delete cascade,
  author_name text,
  work_owner text,
  work_date text,
  work_time text,
  work_field text,
  work_level text,
  work_name text,
  target_scope text,
  service_impact text,
  work_detail text,
  work_reason text,
  owner_team text,
  owner_manager text,
  bp_company text,
  bp_manager text,
  contractor text,
  final_reviewer text,
  impact_team text,
  sub_category text,
  safety_grade text,
  worker_risk text,
  citizen_risk text,
  work_location text
);

create index if not exists idx_rows_cycle on submission_rows(cycle_id);
create index if not exists idx_rows_submission on submission_rows(submission_id);

-- RLS 활성화
alter table profiles enable row level security;
alter table schedules enable row level security;
alter table collection_cycles enable row level security;
alter table submissions enable row level security;
alter table submission_rows enable row level security;

-- 정책: 로그인한 사용자 조회/업로드 허용 (상세 관리자 제어는 API Route에서도 검증)
create policy "profiles_read_auth" on profiles for select to authenticated using (true);
create policy "profiles_update_self" on profiles for update to authenticated using (auth.uid() = id);
create policy "schedules_read_auth" on schedules for select to authenticated using (true);
create policy "cycles_read_auth" on collection_cycles for select to authenticated using (true);
create policy "submissions_read_auth" on submissions for select to authenticated using (true);
create policy "rows_read_auth" on submission_rows for select to authenticated using (true);
