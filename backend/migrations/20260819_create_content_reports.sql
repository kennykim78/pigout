-- AI 생성 콘텐츠 신고 테이블
--
-- Google Play 생성형 AI 정책은 "앱 안에서 부적절한 AI 생성 결과를 신고할 수 있는 수단"을
-- 요구한다. 앱의 분석 결과 화면에서 신고 버튼을 누르면 이 테이블에 1건이 쌓인다.
--
-- 적용: Supabase SQL Editor 에서 실행. (릴리스 전에 반드시 적용할 것 —
--       테이블이 없으면 POST /api/users/report-content 가 500 을 반환한다.)

create table if not exists public.content_reports (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.users (id) on delete set null,
  device_id     text,
  -- 신고 대상: 'food' | 'medicine'
  target_type   text not null,
  -- 분석 ID 등 결과 식별자(있으면). 없으면 null.
  target_id     text,
  -- 신고 사유 코드: 'inaccurate' | 'harmful' | 'offensive' | 'other'
  reason        text not null,
  -- 사용자가 직접 적은 상세 내용(선택)
  detail        text,
  -- 문제가 된 결과 텍스트 스냅샷(재현·확인용, 최대 4000자로 잘라 저장)
  content_snapshot text,
  -- 운영 처리 상태: 'open' | 'reviewing' | 'resolved' | 'rejected'
  status        text not null default 'open',
  created_at    timestamptz not null default now()
);

create index if not exists content_reports_created_at_idx
  on public.content_reports (created_at desc);
create index if not exists content_reports_status_idx
  on public.content_reports (status);
create index if not exists content_reports_user_id_idx
  on public.content_reports (user_id);

-- 백엔드는 service_role 키로 접근하므로 RLS 를 켜고 익명 접근은 막는다.
alter table public.content_reports enable row level security;
