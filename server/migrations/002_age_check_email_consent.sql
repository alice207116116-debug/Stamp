-- 만 14세 확인 + 보호자 동의를 문자 대신 이메일로
-- age_ok: 만 14세 이상이라고 확인했거나, 보호자가 동의를 마친 계정만 true (그 전에는 앱을 못 써요)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS age_ok boolean NOT NULL DEFAULT false;
UPDATE public.profiles SET age_ok = true WHERE age_ok = false; -- 이미 있던 계정은 그대로 쓰게

ALTER TABLE public.guardian_consents ALTER COLUMN guardian_phone DROP NOT NULL;
ALTER TABLE public.guardian_consents ALTER COLUMN consented_at DROP NOT NULL;
ALTER TABLE public.guardian_consents ALTER COLUMN consented_at DROP DEFAULT;
ALTER TABLE public.guardian_consents ADD COLUMN IF NOT EXISTS guardian_email text;
ALTER TABLE public.guardian_consents ADD COLUMN IF NOT EXISTS token text UNIQUE;
ALTER TABLE public.guardian_consents ADD COLUMN IF NOT EXISTS requested_at timestamptz NOT NULL DEFAULT now();
