import { Router } from 'express';
import { supabase, freshClient } from '../supabase.js';
import { q1 } from '../db.js';
import { requireAuth, wrap } from '../middleware/auth.js';
import { PHONE_RE, onlyDigits, sendCode, verifyCode, useToken } from '../sms.js';

const r = Router();

/* 로그인·메일 링크가 돌아올 주소: 지금 접속한 주소(임시 링크·집 안 주소)로 돌려보내요.
   아무 주소나 믿지 않고, 이 컴퓨터·집 안·임시 링크·Render 주소만 써요 */
const OK_HOST = /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|[a-z0-9-]+\.trycloudflare\.com|dojangkkaegi\.onrender\.com)(:\d+)?$/i;
function appUrl(req) {
  const fallback = process.env.APP_URL ?? 'http://localhost:4000';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (!OK_HOST.test(host)) return fallback;
  const proto = /(trycloudflare|onrender)\.com$/i.test(host.split(':')[0]) ? 'https' : (req.headers['x-forwarded-proto'] || req.protocol || 'http');
  return `${proto}://${host}`;
}

/** yeoyu@mail.com → ye***@mail.com */
function maskEmail(m) {
  const [id, host] = String(m).split('@');
  if (!host) return m;
  const keep = id.length <= 2 ? 1 : 2;
  return id.slice(0, keep) + '*'.repeat(Math.max(id.length - keep, 1)) + '@' + host;
}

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
    const phone = onlyDigits(req.body?.phone);
    if (!email || !password) return res.status(400).json({ error: '이메일과 비밀번호를 입력해 주세요' });
    if (String(password).length < 6) return res.status(400).json({ error: '비밀번호는 6자 이상이에요' });
    if (!PHONE_RE.test(phone)) return res.status(400).json({ error: '휴대폰 번호를 확인해 주세요' });
    /* 만 14세 미만: 보호자 이름 + 보호자 휴대폰 인증 + 동의가 있어야 가입 */
    const under14 = req.body?.under14 === true;
    const g = req.body?.guardian ?? {};
    const gName = String(g.name ?? '').trim().slice(0, 20);
    const gPhone = onlyDigits(g.phone);
    if (under14) {
      if (!gName) return res.status(400).json({ error: '보호자 이름을 적어 주세요' });
      if (!PHONE_RE.test(gPhone) || gPhone === phone) return res.status(400).json({ error: '보호자 휴대폰 번호를 확인해 주세요' });
    }
    if (!useToken(req.body?.phone_token, phone, 'signup')) {
      return res.status(400).json({ error: '휴대폰 인증을 다시 해 주세요', code: 'phone_unverified' });
    }
    if (under14 && !useToken(g.phone_token, gPhone, 'guardian')) {
      return res.status(400).json({ error: '보호자 휴대폰 인증을 다시 해 주세요', code: 'guardian_unverified' });
    }

    const { data, error } = await supabase().auth.signUp({ email, password, options: { data: { phone }, emailRedirectTo: `${appUrl(req)}/login.html?verified=1` } });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return res.status(409).json(TAKEN);
      return res.status(400).json({ error: error.message });
    }
    // 이메일 확인을 켜 둔 프로젝트는 이미 있는 이메일이어도 에러 없이 identities 가 빈 채로 와요
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return res.status(409).json(TAKEN);
    }

    if (under14 && data.user?.id) {
      await ensureProfile(data.user.id, email);
      const u = await q1('SELECT id FROM public.users WHERE auth_uid = $1', [data.user.id]);
      await q1(
        `INSERT INTO public.guardian_consents (user_id, guardian_name, guardian_phone) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET guardian_name = EXCLUDED.guardian_name, guardian_phone = EXCLUDED.guardian_phone, consented_at = now()`,
        [u.id, gName, gPhone]
      );
      await q1('UPDATE public.profiles SET under14 = true WHERE user_id = $1', [u.id]);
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
    if (error) {
      if (/not confirmed/i.test(error.message)) {
        return res.status(403).json({ error: '메일함에서 인증 링크를 먼저 눌러 주세요', code: 'email_unconfirmed' });
      }
      return res.status(401).json({ error: '이메일 또는 비밀번호가 맞지 않아요' });
    }

    await ensureProfile(data.user.id, email);

    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: { id: data.user.id, email },
    });
  })
);

/** POST /api/auth/refresh  { refresh_token } → 새 access_token (로그인 1시간이 지나도 계속 쓰게) */
r.post(
  '/refresh',
  wrap(async (req, res) => {
    const refresh_token = String(req.body?.refresh_token ?? '');
    if (!refresh_token) return res.status(400).json({ error: '다시 로그인해 주세요' });
    const { data, error } = await freshClient().auth.refreshSession({ refresh_token });
    if (error || !data?.session) return res.status(401).json({ error: '로그인 정보가 만료됐어요. 다시 로그인해 주세요' });
    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
    });
  })
);

/** POST /api/auth/sms/send  { phone, purpose: 'signup' | 'find-id' } → 인증번호 문자 */
r.post(
  '/sms/send',
  wrap(async (req, res) => {
    const phone = onlyDigits(req.body?.phone);
    const purpose = req.body?.purpose;
    if (!PHONE_RE.test(phone)) return res.status(400).json({ error: '휴대폰 번호를 확인해 주세요' });
    if (!['signup', 'find-id', 'guardian'].includes(purpose)) return res.status(400).json({ error: '잘못된 요청이에요' });
    const out = await sendCode(phone, purpose);
    if (out.error) return res.status(out.status).json({ error: out.error });
    res.json(out);
  })
);

/** POST /api/auth/sms/verify  { phone, purpose, code } → { phone_token } */
r.post(
  '/sms/verify',
  wrap(async (req, res) => {
    const phone = onlyDigits(req.body?.phone);
    const out = verifyCode(phone, req.body?.purpose, req.body?.code);
    if (out.error) return res.status(out.status).json({ error: out.error });
    res.json({ phone_token: out.token });
  })
);

/** POST /api/auth/resend  { email } → 가입 인증 메일 다시 보내기 */
r.post(
  '/resend',
  wrap(async (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    if (!email) return res.status(400).json({ error: '이메일을 입력해 주세요' });
    await supabase()
      .auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: `${appUrl(req)}/login.html?verified=1` },
      })
      .catch(() => {});
    res.json({ ok: true });
  })
);

/** POST /api/auth/find-id  { phone } → 그 번호로 가입한 이메일(가려서) */
r.post(
  '/find-id',
  wrap(async (req, res) => {
    const phone = onlyDigits(req.body?.phone);
    if (!PHONE_RE.test(phone)) return res.status(400).json({ error: '휴대폰 번호를 확인해 주세요' });
    if (!useToken(req.body?.phone_token, phone, 'find-id')) {
      return res.status(400).json({ error: '휴대폰 인증을 다시 해 주세요', code: 'phone_unverified' });
    }
    const accounts = [];
    for (let page = 1; page <= 50; page++) {
      const { data, error } = await supabase().auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return res.status(503).json({ error: '지금은 아이디를 찾을 수 없어요. 잠시 뒤 다시 시도해 주세요' });
      for (const u of data.users) {
        if (u.email && onlyDigits(u.user_metadata?.phone) === phone) accounts.push({ email: maskEmail(u.email), joined: u.created_at });
      }
      if (data.users.length < 1000) break;
    }
    res.json({ accounts, emails: accounts.map((a) => a.email) });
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
      options: { redirectTo: `${appUrl(req)}/login.html`, skipBrowserRedirect: true },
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
      redirectTo: `${appUrl(req)}/login.html`,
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
