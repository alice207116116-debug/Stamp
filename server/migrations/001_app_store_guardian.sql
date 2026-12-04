-- 도장깨기: 계정별 시험·공부 기록 저장 + 만 14세 미만 보호자 동의
CREATE TABLE IF NOT EXISTS public.app_store (
  user_id    uuid        PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  data       jsonb       NOT NULL DEFAULT '{}'::jsonb,   -- 시험, 공부 기록, 점수, 설정 등
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_store ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.app_store IS '도장깨기 화면 데이터(시험·공부 기록·점수·설정)를 계정별로 통째로 저장';

CREATE TABLE IF NOT EXISTS public.guardian_consents (
  user_id        uuid        PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  guardian_name  text        NOT NULL,
  guardian_phone text        NOT NULL,                  -- 문자 인증을 마친 보호자 번호
  consented_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.guardian_consents ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.guardian_consents IS '만 14세 미만 가입자의 법정대리인(보호자) 동의 기록';

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS under14 boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
