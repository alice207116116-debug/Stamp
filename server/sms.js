import crypto from 'node:crypto';

/**
 * 휴대폰 문자 인증
 * - 인증번호와 인증 완료 표시는 서버 메모리에 잠깐만 들고 있어요 (서버를 다시 켜면 사라져요)
 * - SOLAPI_API_KEY / SOLAPI_API_SECRET / SMS_SENDER 가 .env 에 있으면 솔라피로 실제 문자를 보내요
 * - 없으면 개발 모드: 문자 대신 서버 콘솔에 인증번호를 찍고, 응답에도 dev_code 로 알려 줘요
 */

const CODE_TTL = 3 * 60 * 1000; // 인증번호 3분
const TOKEN_TTL = 15 * 60 * 1000; // 인증 완료 후 15분 안에 가입/찾기
const RESEND_GAP = 30 * 1000; // 다시 보내기 30초 간격
const MAX_TRIES = 5;

const codes = new Map(); // key(purpose:phone) → { code, exp, tries, sentAt }
const tokens = new Map(); // token → { phone, purpose, exp }

export const PHONE_RE = /^01\d{8,9}$/;
export const onlyDigits = (v) => String(v ?? '').replace(/\D/g, '');

const hasSolapi = () => !!(process.env.SOLAPI_API_KEY && process.env.SOLAPI_API_SECRET && process.env.SMS_SENDER);
export const smsDevMode = () => !hasSolapi() && process.env.NODE_ENV !== 'production';

async function sendSolapi(to, text) {
  const date = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const signature = crypto.createHmac('sha256', process.env.SOLAPI_API_SECRET).update(date + salt).digest('hex');
  const res = await fetch('https://api.solapi.com/messages/v4/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `HMAC-SHA256 apiKey=${process.env.SOLAPI_API_KEY}, date=${date}, salt=${salt}, signature=${signature}`,
    },
    body: JSON.stringify({ message: { to, from: onlyDigits(process.env.SMS_SENDER), text } }),
  });
  if (!res.ok) throw new Error(`SMS ${res.status}`);
}

/** 인증번호 보내기 → { ok, dev_code? } 또는 { error, status } */
export async function sendCode(phone, purpose) {
  const key = `${purpose}:${phone}`;
  const now = Date.now();
  const prev = codes.get(key);
  if (prev && now - prev.sentAt < RESEND_GAP) {
    return { status: 429, error: `${Math.ceil((RESEND_GAP - (now - prev.sentAt)) / 1000)}초 뒤에 다시 받을 수 있어요` };
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  codes.set(key, { code, exp: now + CODE_TTL, tries: 0, sentAt: now });

  const text = purpose === 'guardian'
    ? `[도장깨기] 자녀 회원가입 보호자 동의 인증번호 ${code} (3분 안에 입력해 주세요)`
    : `[도장깨기] 인증번호 ${code} (3분 안에 입력해 주세요)`;
  if (hasSolapi()) {
    try {
      await sendSolapi(phone, text);
    } catch (e) {
      codes.delete(key);
      return { status: 502, error: '문자를 보내지 못했어요. 잠시 뒤 다시 시도해 주세요' };
    }
    return { ok: true };
  }
  if (!smsDevMode()) {
    codes.delete(key);
    return { status: 503, error: '지금은 문자 인증을 쓸 수 없어요' };
  }
  console.log(`[SMS 개발 모드] ${phone} → ${code}`);
  return { ok: true, dev_code: code };
}

/** 인증번호 확인 → { token } 또는 { error, status } */
export function verifyCode(phone, purpose, code) {
  const key = `${purpose}:${phone}`;
  const rec = codes.get(key);
  if (!rec || rec.exp < Date.now()) {
    codes.delete(key);
    return { status: 400, error: '인증번호가 만료됐어요. 다시 받아 주세요' };
  }
  rec.tries += 1;
  if (rec.tries > MAX_TRIES) {
    codes.delete(key);
    return { status: 429, error: '너무 많이 틀렸어요. 인증번호를 다시 받아 주세요' };
  }
  if (onlyDigits(code) !== rec.code) return { status: 400, error: '인증번호가 맞지 않아요' };
  codes.delete(key);
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, { phone, purpose, exp: Date.now() + TOKEN_TTL });
  return { token };
}

/** 인증 완료 표시 쓰기 (한 번 쓰면 사라져요) */
export function useToken(token, phone, purpose) {
  const rec = tokens.get(String(token ?? ''));
  if (!rec) return false;
  tokens.delete(String(token));
  return rec.phone === phone && rec.purpose === purpose && rec.exp > Date.now();
}

// 오래된 기록 정리
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of codes) if (v.exp < now) codes.delete(k);
  for (const [k, v] of tokens) if (v.exp < now) tokens.delete(k);
}, 60 * 1000).unref();
