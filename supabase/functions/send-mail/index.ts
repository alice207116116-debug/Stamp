/**
 * send-mail — 서버(Render)가 대신 메일을 보내 달라고 부르는 함수
 * Render 무료 요금제는 메일 통로(SMTP)를 막아서, 메일은 여기서 Gmail 로 보내요.
 * - 서버의 service_role 키로만 부를 수 있어요
 * - Supabase 함수 비밀값(Secrets): SMTP_USER(보내는 Gmail) · SMTP_PASS(구글 앱 비밀번호)
 * - { ping: true } 를 보내면 메일은 안 보내고 Gmail 연결만 확인해요
 */
import nodemailer from 'npm:nodemailer@6.10.1';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const auth = req.headers.get('authorization') ?? '';
  if (!key || auth !== `Bearer ${key}`) return json(401, { error: 'unauthorized' });

  const body = await req.json().catch(() => ({}));
  if (body.ping) {
    try {
      const conn = await Deno.connectTls({ hostname: 'smtp.gmail.com', port: 465 });
      conn.close();
      return json(200, { ok: true, smtp: 'reachable', has_secrets: !!(Deno.env.get('SMTP_USER') && Deno.env.get('SMTP_PASS')) });
    } catch (e) {
      return json(502, { ok: false, smtp: 'unreachable', error: String(e) });
    }
  }

  const user = Deno.env.get('SMTP_USER'), pass = Deno.env.get('SMTP_PASS');
  if (!user || !pass) return json(503, { error: 'mail not configured' });
  const { to, subject, text, html, from } = body;
  if (!to || !subject || !(text || html)) return json(400, { error: 'to, subject, text required' });

  try {
    const tx = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass }, connectionTimeout: 15000 });
    await tx.sendMail({ from: from || `도장깨기 <${user}>`, to, subject, text, html });
    return json(200, { ok: true });
  } catch (e) {
    return json(502, { error: String((e as Error).message ?? e) });
  }
});
