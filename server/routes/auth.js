import { Router } from 'express';
import { supabase } from '../supabase.js';
import { q1 } from '../db.js';
import { requireAuth, wrap } from '../middleware/auth.js';

const r = Router();

const TAKEN = { error: '이미 가입된 이메일이에요', code: 'email_taken' };

/** 서비스 프로필을 미리 만들어 둔다 (첫 로그인 대응) */
async function ensureProfile(authUid, email) {
  const user = await q1('SELECT id FROM public.users WHERE auth_uid = $1', [authUid]);
  if (user) return;
  const created = await q1(
    `INSERT INTO public.users (auth_uid, email)
     VALUES ($1, lower($2))
     ON CONFLICT (auth_uid) DO UPDATE SET auth_uid = EXCLUDED.auth_uid
     RETURNING id`,
    [authUid, email]
  );
  await q1(
    `INSERT INTO public.profiles (user_id, email)
     VALUES ($1, lower($2))
     ON CONFLICT (user_id) DO NOTHING`,
    [created.id, email]
  );
}

/** POST /api/auth/register  { email, password } */
r.post(
  '/register',
  wrap(async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: '이메일과 비밀번호를 입력해 주세요' });
    if (String(password).length < 6) return res.status(400).json({ error: '비밀번호는 6자 이상이에요' });

    const { data, error } = await supabase().auth.signUp({ email, password });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return res.status(409).json(TAKEN);
      return res.status(400).json({ error: error.message });
    }
    // 이메일 확인을 켜 둔 프로젝트는 이미 있는 이메일이어도 에러 없이 identities 가 빈 채로 와요
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return res.status(409).json(TAKEN);
    }

    res.status(201).json({
      access_token: data.session?.access_token ?? null,
      refresh_token: data.session?.refresh_token ?? null,
      user: { id: data.user?.id, email },
      needs_confirm: !data.session, // 이메일 확인을 켜 둔 프로젝트면 여기서 끝나요
    });
  })
);

/** POST /api/auth/login  { email, password, keep } */
r.post(
  '/login',
  wrap(async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: '이메일과 비밀번호를 입력해 주세요' });

    const { data, error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) return res.status(401).json({ error: '이메일 또는 비밀번호가 맞지 않아요' });

    await ensureProfile(data.user.id, email);

    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: { id: data.user.id, email },
    });
  })
);

/** GET /api/auth/oauth/:provider → 카카오 · 구글 로그인 주소 */
r.get(
  '/oauth/:provider',
  wrap(async (req, res) => {
    const provider = req.params.provider;
    if (!['kakao', 'google'].includes(provider)) return res.status(400).json({ error: '지원하지 않는 로그인이에요' });
    const { data, error } = await supabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${process.env.APP_URL ?? 'http://localhost:4000'}/login.html`, skipBrowserRedirect: true },
    });
    if (error || !data?.url) return res.status(400).json({ error: '지금은 이 방법으로 로그인할 수 없어요' });
    res.json({ url: data.url });
  })
);

/** POST /api/auth/oauth/finish  { access_token } → 소셜 로그인 마무리 */
r.post(
  '/oauth/finish',
  wrap(async (req, res) => {
    const token = req.body?.access_token;
    if (!token) return res.status(400).json({ error: '로그인 정보가 없어요' });
    const { data, error } = await supabase().auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: '로그인이 만료됐어요. 다시 시도해 주세요' });
    const email = data.user.email ?? `${data.user.id}@oauth.local`;
    await ensureProfile(data.user.id, email);
    res.json({ user: { id: data.user.id, email } });
  })
);

/** POST /api/auth/logout */
r.post(
  '/logout',
  wrap(async (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (token) await supabase().auth.admin.signOut(token).catch(() => {});
    res.json({ ok: true });
  })
);

/** POST /api/auth/reset-password  { email } → 재설정 메일 */
r.post(
  '/reset-password',
  wrap(async (req, res) => {
    const { email } = req.body ?? {};
    if (!email) return res.status(400).json({ error: '이메일을 입력해 주세요' });
    await supabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.APP_URL ?? 'http://localhost:4000'}/login.html`,
    });
    // 이메일 존재 여부를 알리지 않도록 항상 성공으로 응답
    res.json({ ok: true });
  })
);

/** GET /api/auth/me → 로그인 상태 + 프로필 요약 */
r.get(
  '/me',
  requireAuth,
  wrap(async (req, res) => {
    const profile = await q1(
      `SELECT u.id, u.email, p.name, p.salary, p.payday, p.saving_goal, p.daily_budget,
              p.notify_pay, p.notify_daily, p.notify_over, p.notify_report,
              p.setup_completed_at, p.created_at
         FROM public.users u
         LEFT JOIN public.profiles p ON p.user_id = u.id
        WHERE u.id = $1`,
      [req.userId]
    );
    res.json(profile);
  })
);

export default r;
