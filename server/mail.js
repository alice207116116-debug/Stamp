/**
 * 메일 보내기 (보호자 동의 메일)
 * - .env 에 SMTP_HOST · SMTP_USER · SMTP_PASS 가 있으면 진짜로 보내요
 *   (Gmail 이면 SMTP_HOST=smtp.gmail.com, SMTP_PASS 는 구글 '앱 비밀번호')
 * - 없으면 개발 모드: 메일 대신 서버 콘솔에 내용을 찍고, 응답에 dev_link 로 알려 줘요
 * - 실제 서비스(production)에서 설정이 없으면 보내지 못했다고 알려요
 */
import nodemailer from 'nodemailer';

const hasSmtp = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
export const mailDevMode = () => !hasSmtp() && process.env.NODE_ENV !== 'production';
/** 지금 메일을 보낼 수 있나 (개발 모드 포함) */
export const canMail = () => hasSmtp() || mailDevMode();

let tx = null;
function transport() {
  if (tx) return tx;
  const port = Number(process.env.SMTP_PORT || 465);
  tx = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return tx;
}

/** → { ok } · { ok, dev: true } · { error, status } */
export async function sendMail({ to, subject, text, html }) {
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
