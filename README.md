# UNA 작업심의 취합 허브 (온라인 웹 앱)

실제 **`작업심의 세부데이터` (`.xlsm` / `.xlsx`)** 양식을 기반으로 만든 배포용 Next.js + Supabase + Vercel Cron 풀스택 프로젝트입니다.

## 포함된 기능
- **로그인 / 회원가입** (`Supabase Auth`)
- **실제 `.xlsm` / `.xlsx` 업로드 파서** (`작업심의 세부데이터` 시트, 4행 헤더 검증, 빈 행 자동 스킵, 중복 `담당자` 컬럼 분리)
- **동일 사용자 최신본만 반영** (재업로드 시 이전 제출 건은 `is_latest = false`로 이력 보관)
- **정기 자동 마감 스케줄** (`vercel.json` Cron → `/api/cron/close-cycle`)
- **실시간 대시보드 + 통합 엑셀 다운로드** (`/api/export` → `작업심의_통합데이터`, `요약집계`, `제출이력` 3개 시트)

## 5분 온라인 배포 순서
1. **Supabase**에서 무료 프로젝트 생성 → `SQL Editor`에서 `supabase/schema.sql` 실행
2. 이 폴더를 GitHub 저장소에 업로드
3. **Vercel**에서 GitHub 저장소 연결 후 환경변수 등록 (`.env.example` 참고)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CRON_SECRET`
4. **Deploy** 버튼 클릭 → 발급된 `https://xxx.vercel.app` 주소로 팀원들과 즉시 공유!
