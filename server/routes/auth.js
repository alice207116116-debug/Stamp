import { Router } from 'express';
import { supabase, freshClient } from '../supabase.js';
import { q1 } from '../db.js';
import { requireAuth, wrap } from '../middleware/auth.js';
import crypto from 'node:crypto';
import { sendMail, mailDevMode, canMail } from '../mail.js';
import { inviteOn, inviteOk, INVITE_NEEDED } from '../invite.js';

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
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONSENT_DAYS = 7; // 보호자가 이 안에 동의하지 않으면 가입 정보를 지워요
/* 만 14세 미만 가입: 보호자 메일을 보낼 수 있을 때만 열어요.
   실제 서비스(Render 무료)는 메일 통로가 막혀서 지금은 닫아 둬요. 열려면 Render 에 UNDER14_OPEN=1 */
const under14Open = () => process.env.NODE_ENV !== 'production' || process.env.UNDER14_OPEN === '1';
const U14_CLOSED = { error: '지금은 만 14세 미만은 가입할 수 없어요', code: 'u14_closed' };
const PENDING = { error: '보호자 동의를 기다리고 있어요. 보호자 메일의 링크에서 동의하면 로그인할 수 있어요', code: 'guardian_pending' };

/** 나이 확인 상태: ok(쓸 수 있음) · pending(보호자 동의 기다림) · ask(만 14세 이상인지 아직 안 물어봄) */
async function ageState(userId) {
  const p = await q1('SELECT age_ok FROM public.profiles WHERE user_id = $1', [userId]);
  if (p?.age_ok) return 'ok';
  const g = await q1('SELECT 1 FROM public.guardian_consents WHERE user_id = $1 AND consented_at IS NULL AND token IS NOT NULL', [userId]);
  return g ? 'pending' : 'ask';
}
const appUserId = async (authUid) => (await q1('SELECT id FROM public.users WHERE auth_uid = $1', [authUid]))?.id;

/** 보호자에게 동의 메일 보내기 → { ok, dev_link? } 또는 { error, status } */
async function requestGuardian(req, userId, childEmail, gName, gEmail) {
  const token = crypto.randomBytes(24).toString('base64url');
  const link = `${appUrl(req)}/guardian.html?t=${token}`;
  const out = await sendMail({
    to: gEmail,
    subject: `[도장깨기] ${gName}님, 자녀의 가입 동의를 부탁드려요`,
    text: `${gName}님, 안녕하세요.\n\n만 14세 미만 자녀가 시험 공부 계획 서비스 '도장깨기'에 가입하려고 해요 (가입 이메일: ${maskEmail(childEmail)}).\n법에 따라 보호자의 동의가 있어야 가입할 수 있어요.\n\n아래 링크에서 내용을 확인하고 동의하거나 거절해 주세요. 링크는 ${CONSENT_DAYS}일 동안 쓸 수 있고, 그 안에 동의하지 않으면 가입 정보는 지워져요.\n\n${link}\n\n자녀가 가입을 요청한 적이 없다면 이 메일은 무시해 주세요.`,
    html: `<div style="font-family:sans-serif;line-height:1.7;color:#222;max-width:520px">
<p>${esc(gName)}님, 안녕하세요.</p>
<p>만 14세 미만 자녀가 시험 공부 계획 서비스 <b>도장깨기</b>에 가입하려고 해요<br>(가입 이메일: ${esc(maskEmail(childEmail))}).<br>법에 따라 보호자의 동의가 있어야 가입할 수 있어요.</p>
<p><a href="${link}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#141414;color:#fff;text-decoration:none;font-weight:700">내용 확인하고 동의하기</a></p>
<p style="font-size:13px;color:#888">링크는 ${CONSENT_DAYS}일 동안 쓸 수 있고, 그 안에 동의하지 않으면 가입 정보는 지워져요.<br>자녀가 가입을 요청한 적이 없다면 이 메일은 무시해 주세요.</p></div>`,
  });
  if (out.error) return out; // 메일이 안 나가면 저장도 안 해요 (다시 시도할 수 있게)
  await q1(
    `INSERT INTO public.guardian_consents (user_id, guardian_name, guardian_email, token, requested_at, consented_at, guardian_phone)
     VALUES ($1, $2, lower($3), $4, now(), NULL, NULL)
     ON CONFLICT (user_id) DO UPDATE SET guardian_name = EXCLUDED.guardian_name, guardian_email = EXCLUDED.guardian_email,
       token = EXCLUDED.token, requested_at = now(), consented_at = NULL, guardian_phone = NULL`,
    [userId, gName, gEmail, token]
  );
  await q1('UPDATE public.profiles SET under14 = true, age_ok = false WHERE user_id = $1', [userId]);
  return mailDevMode() ? { ok: true, dev_link: link } : { ok: true };
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** 보호자가 기한 안에 동의하지 않은 계정은 지워요 (서버가 켜질 때 + 6시간마다) */
export async function cleanupPending() {
  try {
    const { rows } = await import('../db.js').then((m) => m.pool.query(
      `SELECT u.auth_uid FROM public.guardian_consents g JOIN public.users u ON u.id = g.user_id
        WHERE g.consented_at IS NULL AND g.token IS NOT NULL AND g.requested_at < now() - interval '${CONSENT_DAYS} days'`
    ));
    for (const r0 of rows) await supabase().auth.admin.deleteUser(r0.auth_uid).catch(() => {});
    if (rows.length) console.log(`보호자 동의가 없는 계정 ${rows.length}개를 지웠어요`);
  } catch (e) {
    console.error('동의 기한 정리 실패:', e.message);
  }
}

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

/** POST /api/auth/register  { email, password, invite_code, under14, guardian: { name, email } } */
r.post(
  '/register',
  wrap(async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: '이메일과 비밀번호를 입력해 주세요' });
    if (!MAIL_RE.test(String(email))) return res.status(400).json({ error: '이메일 형식을 확인해 주세요' });
    if (String(password).length < 6) return res.status(400).json({ error: '비밀번호는 6자 이상이에요' });
    if (!inviteOk(req.body?.invite_code)) return res.status(403).json(INVITE_NEEDED);
    /* 만 14세 미만: 보호자 이름 + 보호자 이메일 → 보호자가 메일에서 동의해야 쓸 수 있어요 */
    const under14 = req.body?.under14 === true;
    const g = req.body?.guardian ?? {};
    const gName = String(g.name ?? '').trim().slice(0, 20);
    const gEmail = String(g.email ?? '').trim().slice(0, 120);
    if (under14 && !under14Open()) return res.status(403).json(U14_CLOSED);
    if (under14) {
      if (!gName) return res.status(400).json({ error: '보호자 이름을 적어 주세요' });
      if (!MAIL_RE.test(gEmail) || gEmail.toLowerCase() === String(email).trim().toLowerCase()) {
        return res.status(400).json({ error: '보호자 이메일을 확인해 주세요 (내 이메일과 달라야 해요)' });
      }
      if (!canMail()) return res.status(503).json({ error: '지금은 보호자 메일을 보낼 수 없어요. 잠시 뒤 다시 시도해 주세요' });
    }

    const { data, error } = await supabase().auth.signUp({ email, password, options: { emailRedirectTo: `${appUrl(req)}/login.html?verified=1` } });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return res.status(409).json(TAKEN);
      return res.status(400).json({ error: error.message });
    }
    // 이메일 확인을 켜 둔 프로젝트는 이미 있는 이메일이어도 에러 없이 identities 가 빈 채로 와요
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return res.status(409).json(TAKEN);
    }

    await ensureProfile(data.user.id, email);
    const uid = await appUserId(data.user.id);
    if (!under14) {
      await q1('UPDATE public.profiles SET age_ok = true WHERE user_id = $1', [uid]);
    } else {
      const out = await requestGuardian(req, uid, email, gName, gEmail);
      if (out.error) {
        /* 보호자 메일이 안 나가면 방금 만든 계정을 지워서 다시 가입할 수 있게 해요 */
        await supabase().auth.admin.deleteUser(data.user.id).catch(() => {});
        await q1('DELETE FROM public.users WHERE id = $1', [uid]);
        return res.status(out.status).json({ error: out.error });
      }
      return res.status(201).json({ guardian_pending: true, dev_link: out.dev_link });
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
    const age = await ageState(await appUserId(data.user.id));
    if (age === 'pending') return res.status(403).json(PENDING);

    res.json({
      age, // ask 면 만 14세 이상인지 먼저 물어봐요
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

/** POST /api/auth/oauth/finish  { access_token, invite_code } → 소셜 로그인 마무리 */
r.post(
  '/oauth/finish',
  wrap(async (req, res) => {
    const token = req.body?.access_token;
    if (!token) return res.status(400).json({ error: '로그인 정보가 없어요' });
    const { data, error } = await supabase().auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: '로그인이 만료됐어요. 다시 시도해 주세요' });
    const email = data.user.email ?? `${data.user.id}@oauth.local`;
    /* 카카오 · 구글로 처음 온 사람: 초대 코드가 없으면 방금 생긴 로그인 계정을 지우고 돌려보내요 */
    if (!(await appUserId(data.user.id)) && !inviteOk(req.body?.invite_code)) {
      await supabase().auth.admin.deleteUser(data.user.id).catch(() => {});
      return res.status(403).json(INVITE_NEEDED);
    }
    await ensureProfile(data.user.id, email);
    const age = await ageState(await appUserId(data.user.id));
    if (age === 'pending') return res.status(403).json(PENDING);
    res.json({ user: { id: data.user.id, email }, age });
  })
);

/** GET /api/auth/config → 화면이 미리 알아야 하는 것 (만 14세 미만 가입을 받는지 · 초대 코드가 필요한지) */
r.get('/config', (_req, res) => res.json({ under14: under14Open(), invite: inviteOn() }));

/** POST /api/auth/age  { over14: true } → 카카오 · 구글로 처음 온 사람이 만 14세 이상이라고 확인 */
r.post(
  '/age',
  requireAuth,
  wrap(async (req, res) => {
    if (req.body?.over14 !== true) return res.status(400).json({ error: '잘못된 요청이에요' });
    const age = await ageState(req.userId);
    if (age === 'pending') return res.status(403).json(PENDING);
    await q1('UPDATE public.profiles SET age_ok = true WHERE user_id = $1', [req.userId]);
    res.json({ ok: true });
  })
);

/** POST /api/auth/guardian  { name, email } → 만 14세 미만(카카오 · 구글 가입)이 보호자 동의 메일 요청 */
r.post(
  '/guardian',
  requireAuth,
  wrap(async (req, res) => {
    if ((await ageState(req.userId)) === 'ok') return res.status(400).json({ error: '이미 쓸 수 있는 계정이에요' });
    if (!under14Open()) return res.status(403).json(U14_CLOSED);
    const gName = String(req.body?.name ?? '').trim().slice(0, 20);
    const gEmail = String(req.body?.email ?? '').trim().slice(0, 120);
    if (!gName) return res.status(400).json({ error: '보호자 이름을 적어 주세요' });
    if (!MAIL_RE.test(gEmail) || gEmail.toLowerCase() === String(req.userEmail).toLowerCase()) {
      return res.status(400).json({ error: '보호자 이메일을 확인해 주세요 (내 이메일과 달라야 해요)' });
    }
    const last = await q1('SELECT requested_at FROM public.guardian_consents WHERE user_id = $1 AND requested_at > now() - interval \'1 minute\'', [req.userId]);
    if (last) return res.status(429).json({ error: '조금 뒤 다시 시도해 주세요' });
    if (!canMail()) return res.status(503).json({ error: '지금은 보호자 메일을 보낼 수 없어요. 잠시 뒤 다시 시도해 주세요' });
    const out = await requestGuardian(req, req.userId, req.userEmail, gName, gEmail);
    if (out.error) return res.status(out.status).json({ error: out.error });
    res.json({ ok: true, dev_link: out.dev_link });
  })
);

/* 보호자 동의 링크(guardian.html?t=…)에서 쓰는 곳 — 로그인 없이 링크 토큰으로 확인해요 */
async function consentByToken(t) {
  if (!t || String(t).length < 20) return null;
  return q1(
    `SELECT g.user_id, g.guardian_name, g.consented_at, g.requested_at < now() - interval '${CONSENT_DAYS} days' AS expired, u.email, u.auth_uid
       FROM public.guardian_consents g JOIN public.users u ON u.id = g.user_id WHERE g.token = $1`,
    [String(t)]
  );
}

/** GET /api/auth/guardian/info?t=… → { child, guardian, status: wait | done } */
r.get(
  '/guardian/info',
  wrap(async (req, res) => {
    const c = await consentByToken(req.query.t);
    if (!c) return res.status(404).json({ error: '링크가 맞지 않거나 이미 거절한 요청이에요' });
    if (!c.consented_at && c.expired) return res.status(410).json({ error: `동의 기한(${CONSENT_DAYS}일)이 지났어요. 자녀가 다시 가입해야 해요` });
    res.json({ child: maskEmail(c.email), guardian: c.guardian_name, status: c.consented_at ? 'done' : 'wait' });
  })
);

/** POST /api/auth/guardian/answer  { t, agree } → 동의하면 쓸 수 있게, 거절하면 가입 정보를 바로 지워요 */
r.post(
  '/guardian/answer',
  wrap(async (req, res) => {
    const c = await consentByToken(req.body?.t);
    if (!c) return res.status(404).json({ error: '링크가 맞지 않거나 이미 거절한 요청이에요' });
    if (c.consented_at) return res.json({ ok: true, status: 'done' });
    if (c.expired) return res.status(410).json({ error: `동의 기한(${CONSENT_DAYS}일)이 지났어요. 자녀가 다시 가입해야 해요` });
    if (req.body?.agree === true) {
      await q1('UPDATE public.guardian_consents SET consented_at = now() WHERE user_id = $1', [c.user_id]);
      await q1('UPDATE public.profiles SET age_ok = true WHERE user_id = $1', [c.user_id]);
      return res.json({ ok: true, status: 'done' });
    }
    await q1('DELETE FROM public.support_tickets WHERE user_id = $1', [c.user_id]);
    const { error } = await supabase().auth.admin.deleteUser(c.auth_uid);
    if (error) throw error;
    await q1('DELETE FROM public.users WHERE id = $1', [c.user_id]);
    res.json({ ok: true, status: 'refused' });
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

/**
 * POST /api/auth/withdraw  { confirm: '탈퇴' } → 회원 탈퇴
 * 로그인 계정(auth.users)을 지우면 users → 프로필 · 기록 · 점수 · 알림 · 공유 · 보호자 동의까지 줄줄이 지워져요.
 * 문의 내용은 자동으로 안 지워져서 먼저 지워요. 테스트 계정은 지울 수 없어요.
 */
r.post(
  '/withdraw',
  requireAuth,
  wrap(async (req, res) => {
    if (req.body?.confirm !== '탈퇴') return res.status(400).json({ error: "'탈퇴'라고 적어 주세요" });
    const p = await q1('SELECT is_test FROM public.profiles WHERE user_id = $1', [req.userId]);
    if (p?.is_test) return res.status(403).json({ error: '테스트 계정은 탈퇴할 수 없어요' });

    await q1('DELETE FROM public.support_tickets WHERE user_id = $1', [req.userId]);
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (token) await supabase().auth.admin.signOut(token, 'global').catch(() => {});
    const { error } = await supabase().auth.admin.deleteUser(req.authUid);
    if (error) throw error;
    /* 혹시 auth 쪽만 지워지고 남은 게 있으면 마저 지워요 */
    await q1('DELETE FROM public.users WHERE id = $1', [req.userId]);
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
