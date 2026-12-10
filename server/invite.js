import crypto from 'node:crypto';

/* 초대 코드: 코드를 아는 사람만 새로 가입할 수 있어요.
   Render(또는 server/.env)에 INVITE_CODES=코드1,코드2 처럼 적어요. 비워 두면 누구나 가입할 수 있어요.
   이미 가입한 사람은 코드 없이 그대로 로그인해요. */
const codes = () =>
  String(process.env.INVITE_CODES ?? '')
    .split(',')
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);

export const inviteOn = () => codes().length > 0;

/** 대소문자 · 앞뒤 빈칸은 따지지 않아요 */
export function inviteOk(code) {
  const list = codes();
  if (!list.length) return true;
  const a = crypto.createHash('sha256').update(String(code ?? '').trim().toLowerCase()).digest();
  return list.some((c) => crypto.timingSafeEqual(a, crypto.createHash('sha256').update(c).digest()));
}

export const INVITE_NEEDED = { error: '초대 코드가 맞지 않아요. 초대받은 사람만 가입할 수 있어요', code: 'invite_required' };
