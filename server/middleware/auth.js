import jwt from 'jsonwebtoken';
import { q1 } from '../db.js';
import { supabase } from '../supabase.js';
import { inviteOn } from '../invite.js';

const JWT_SECRET = process.env.SUPABASE_JWT_SECRET;

/**
 * 액세스 토큰 → auth.users.id
 * - 예전 프로젝트(HS256)는 JWT 비밀키로 바로 확인
 * - 새 프로젝트(ES256 등 비대칭 키)는 Supabase 에 물어봐서 확인 (결과는 토큰이 끝날 때까지 잠깐 기억)
 */
const seen = new Map(); // token → { sub, exp(ms) }
async function verifyToken(token) {
  try {
    if (JWT_SECRET) return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }).sub;
  } catch {
    /* HS256 이 아니면 아래로 */
  }
  const hit = seen.get(token);
  if (hit && hit.exp > Date.now()) return hit.sub;
  const { data, error } = await supabase().auth.getUser(token);
  if (error || !data?.user) return null;
  const exp = (jwt.decode(token)?.exp ?? 0) * 1000 || Date.now() + 60000;
  if (seen.size > 500) seen.clear();
  seen.set(token, { sub: data.user.id, exp });
  return data.user.id;
}

/** 비동기 라우터용 try/catch 래퍼 */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** auth.users.id → 서비스 users.id 매핑 (없으면 첫 로그인이라 새로 만든다) */
async function resolveAppUser(authUid) {
  const existing = await q1(
    'SELECT u.id, u.email, p.age_ok FROM public.users u LEFT JOIN public.profiles p ON p.user_id = u.id WHERE u.auth_uid = $1',
    [authUid]
  );
  if (existing) return existing;
  /* 초대 코드를 받는 중이면 가입 화면을 거치지 않은 새 계정은 만들지 않아요 */
  if (inviteOn()) return null;

  const { data, error } = await supabase().auth.admin.getUserById(authUid);
  if (error) throw error;
  const email = data.user?.email ?? `${authUid}@no-email.local`;

  const created = await q1(
    `INSERT INTO public.users (auth_uid, email)
     VALUES ($1, lower($2))
     ON CONFLICT (auth_uid) DO UPDATE SET auth_uid = EXCLUDED.auth_uid
     RETURNING id, email, false AS age_ok`,
    [authUid, email]
  );
  await q1(
    `INSERT INTO public.profiles (user_id, email)
     VALUES ($1, lower($2))
     ON CONFLICT (user_id) DO NOTHING`,
    [created.id, email]
  );
  return created;
}

/**
 * Supabase Auth 액세스 토큰 검증 미들웨어
 * 헤더: Authorization: Bearer <access_token>
 * req.authUid = Supabase auth.users.id / req.userId = public.users.id
 */
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: '로그인이 필요해요' });

    const sub = await verifyToken(token).catch(() => null);
    if (!sub) return res.status(401).json({ error: '로그인 정보가 만료됐어요. 다시 로그인해 주세요' });

    req.authUid = sub;
    const user = await resolveAppUser(req.authUid);
    if (!user) return res.status(403).json({ error: '초대받은 사람만 가입할 수 있어요', code: 'invite_required' });
    req.userId = user.id;
    req.userEmail = user.email;
    /* 만 14세 확인(또는 보호자 동의) 전에는 로그인 · 나이 확인 말고는 못 써요 */
    if (!user.age_ok && !req.originalUrl.startsWith('/api/auth/')) {
      return res.status(403).json({ error: '만 14세 이상인지 먼저 확인해 주세요', code: 'age_check' });
    }
    next();
  } catch (err) {
    next(err);
  }
}

/** 로그인 여부를 모르는 공개 라우트용 (있으면만 채운다) */
export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    /* 토큰이 이상해도 공개 라우트는 그냥 진행 */
    req.authUid = (await verifyToken(header.slice(7)).catch(() => null)) || undefined;
  }
  next();
}
