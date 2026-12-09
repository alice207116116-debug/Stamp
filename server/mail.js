/**
 * 메일 보내기 (보호자 동의 메일)
 * - .env 에 SMTP_HOST · SMTP_USER · SMTP_PASS 가 있으면 진짜로 보내요
 *   (Gmail 이면 SMTP_HOST=smtp.gmail.com, SMTP_PASS 는 구글 '앱 비밀번호')
 * - 없으면 개발 모드: 메일 대신 서버 콘솔에 내용을 찍고, 응답에 dev_link 로 알려 줘요
 * - 실제 서비스(production)는 Supabase 함수 send-mail 에 맡겨요
 *   (Render 무료 요금제는 메일 통로(SMTP)를 막아서 서버가 Gmail 에 직접 못 붙어요.
 *    Gmail 주소 · 앱 비밀번호는 Supabase 함수 비밀값 SMTP_USER · SMTP_PASS 에 넣어요)
 */
import nodemailer from 'nodemailer';

const isProd = () => process.env.NODE_ENV === 'production';
const hasSmtp = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const hasFunction = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const mailDevMode = () => !isProd() && !hasSmtp();
/** 지금 메일을 보낼 수 있나 (개발 모드 포함) */
export const canMail = () => (isProd() ? hasFunction() : true);

/** Supabase 함수로 보내기 (실제 서비스) */
async function viaFunction(msg) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(`${process.env.SUPABASE_URL}/functions/v1/send-mail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
      body: JSON.stringify(msg),
      signal: ctl.signal,
    });
    if (r.ok) return { ok: true };
    console.error('메일 보내기 실패:', r.status, (await r.text()).slice(0, 200));
  } catch (e) {
    console.error('메일 보내기 실패:', e.message);
  } finally {
    clearTimeout(t);
  }
  return { error: '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요', status: 502 };
}

let tx = null;
function transport() {
  if (tx) return tx;
  const port = Number(process.env.SMTP_PORT || 465);
  tx = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 15000,
  });
  return tx;
}

/** → { ok } · { ok, dev: true } · { error, status } */
export async function sendMail({ to, subject, text, html }) {
  if (isProd()) {
    if (!hasFunction()) return { error: '지금은 메일을 보낼 수 없어요. 잠시 뒤 다시 시도해 주세요', status: 503 };
    return viaFunction({ to, subject, text, html, from: process.env.MAIL_FROM });
  }
  if (!hasSmtp()) {
    if (mailDevMode()) {
      console.log(`\n[메일 · 개발 모드] 받는 사람: ${to}\n제목: ${subject}\n${text}\n`);
      return { ok: true, dev: true };
    }
    return { error: '지금은 메일을 보낼 수 없어요. 잠시 뒤 다시 시도해 주세요', status: 503 };
  }
  try {
    await transport().sendMail({
      from: process.env.MAIL_FROM || `도장깨기 <${process.env.SMTP_USER}>`,
      to, subject, text, html,
    });
    return { ok: true };
  } catch (e) {
    console.error('메일 보내기 실패:', e.message);
    return { error: '메일을 보내지 못했어요. 주소를 확인하고 다시 시도해 주세요', status: 502 };
  }
}
