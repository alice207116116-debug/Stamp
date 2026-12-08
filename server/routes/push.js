import { Router } from 'express';
import webpush from 'web-push';
import { q, q1 } from '../db.js';
import { requireAuth, wrap } from '../middleware/auth.js';

/**
 * 알림(웹 푸시) — 설정의 알림 스위치대로 폰·PC에 알림을 보내요
 * GET  /api/push/key          → { key }  (알림 받기에 쓰는 공개 키)
 * POST /api/push/subscribe    { sub }    → 이 기기를 알림 받을 곳으로 저장
 * POST /api/push/unsubscribe  { endpoint }
 * POST /api/push/test         → 지금 바로 시험 알림 한 번
 * 받을 곳은 app_store.data['push-subs'], 보낸 날은 data['push-sent'] 에 둬요 (화면에는 안 보내요)
 * 서버가 켜져 있을 때만 보내져요.
 */
const PUB = process.env.VAPID_PUBLIC_KEY, PRIV = process.env.VAPID_PRIVATE_KEY;
const on = !!(PUB && PRIV);
if (on) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:noreply@example.com', PUB, PRIV);

const r = Router();
r.get('/key', (_req, res) => res.json({ key: on ? PUB : null }));
r.use(requireAuth);

const subsOf = async (userId) => (await q1('SELECT data->\'push-subs\' AS s FROM public.app_store WHERE user_id = $1', [userId]))?.s || [];
async function setSubs(userId, subs) {
  await q(
    `INSERT INTO public.app_store (user_id, data, updated_at) VALUES ($1, jsonb_build_object('push-subs', $2::jsonb), now())
     ON CONFLICT (user_id) DO UPDATE SET data = public.app_store.data || jsonb_build_object('push-subs', $2::jsonb)`,
    [userId, JSON.stringify(subs)]
  );
}

r.post('/subscribe', wrap(async (req, res) => {
  const s = req.body?.sub;
  if (!on) return res.status(503).json({ error: '알림을 아직 보낼 수 없어요' });
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) {
    return res.status(400).json({ error: '알림 정보가 이상해요' });
  }
  const sub = { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } };
  const list = (await subsOf(req.userId)).filter((x) => x.endpoint !== sub.endpoint);
  list.push(sub);
  await setSubs(req.userId, list.slice(-5));   // 기기 5대까지
  res.json({ ok: true });
}));

r.post('/unsubscribe', wrap(async (req, res) => {
  const ep = req.body?.endpoint;
  await setSubs(req.userId, (await subsOf(req.userId)).filter((x) => x.endpoint !== ep));
  res.json({ ok: true });
}));

r.post('/test', wrap(async (req, res) => {
  const subs = await subsOf(req.userId);
  if (!subs.length) return res.status(400).json({ error: '이 계정에 알림 받을 기기가 없어요' });
  const n = await sendAll(req.userId, subs, { title: '도장깨기', body: '알림이 잘 와요! 이제 도장 시간을 알려 드릴게요', tag: 'test' });
  res.json({ ok: true, sent: n });
}));

export default r;

/* ---------- 보내기 ---------- */
async function sendAll(userId, subs, msg) {
  let sent = 0;
  const dead = [];
  for (const s of subs) {
    try { await webpush.sendNotification(s, JSON.stringify(msg), { TTL: 3600 }); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint); else console.error('[push]', e.statusCode || e.message); }
  }
  if (dead.length) await setSubs(userId, subs.filter((x) => !dead.includes(x.endpoint)));   // 지운 기기는 빼요
  return sent;
}

/* ---------- 정해진 시간에 보내기 (1분마다 확인) ---------- */
function seoul() {
  const d = new Date(Date.now() + 9 * 3600 * 1000), pad = (n) => String(n).padStart(2, '0');
  return { ymd: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, h: d.getUTCHours(), wd: d.getUTCDay() };
}
const parse = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const daysLeft = (date, today) => Math.round((parse(date) - parse(today)) / 86400000);
const json = (s, d) => { try { return JSON.parse(s ?? '') ?? d; } catch { return d; } };
const stamped = (lg) => !!(lg && lg.g > 0 && lg.a >= lg.g);

/* 사람마다 지금 보낼 알림 고르기 */
export function pick({ exams, notify, sent, now }) {
  const out = [];
  const up = exams.filter((e) => e?.date && daysLeft(e.date, now.ymd) >= 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  const want = (k, def) => (notify[k] === undefined ? def : !!notify[k]);
  if (now.h >= 8 && now.h < 11) {
    if (want('morning', true) && sent.morning !== now.ymd && up.length) {
      const e = up[0], L = daysLeft(e.date, now.ymd);
      out.push({ k: 'morning', msg: { title: '오늘도 도장 받으러 가요', body: `${e.name} ${L ? `D-${L}` : 'D-DAY'}${up.length > 1 ? ` 외 ${up.length - 1}개` : ''} · 오늘 할 분량을 확인해 보세요`, tag: 'morning' } });
    }
    if (want('dday', true) && sent.dday !== now.ymd) {
      const soon = up.filter((e) => [7, 1].includes(daysLeft(e.date, now.ymd)));
      if (soon.length) {
        const e = soon[0], L = daysLeft(e.date, now.ymd);
        out.push({ k: 'dday', msg: { title: L === 1 ? '내일이 시험이에요' : '시험이 일주일 남았어요', body: L === 1 ? `${e.name} 내일이에요. 오늘은 정리하면서 푹 자요` : `${e.name}까지 7일! 남은 분량을 끝까지 같이 가요`, tag: 'dday' } });
      }
    }
  }
  if (now.h >= 21 && now.h < 23 && want('evening', true) && sent.evening !== now.ymd) {
    const left = up.filter((e) => daysLeft(e.date, now.ymd) > 0 && !stamped(e.log?.[now.ymd]));
    if (left.length) out.push({ k: 'evening', msg: { title: '아직 오늘 도장이 남았어요', body: `${left.map((e) => e.name).slice(0, 2).join(', ')}${left.length > 2 ? ` 외 ${left.length - 2}개` : ''} · 조금만 해도 도장에 가까워져요`, tag: 'evening' } });
  }
  if (now.wd === 0 && now.h >= 20 && now.h < 23 && want('weekly', false) && sent.weekly !== now.ymd) {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const k = new Date(parse(now.ymd) - i * 86400000).toISOString().slice(0, 10);
      exams.forEach((e) => { if (stamped(e.log?.[k])) n++; });
    }
    out.push({ k: 'weekly', msg: { title: '이번 주 도장 정리', body: n ? `이번 주에 도장 ${n}개를 받았어요. 다음 주도 같이 모아요` : '이번 주는 도장이 없었어요. 다음 주는 하루 하나부터 시작해요', tag: 'weekly', url: './record.html' } });
  }
  return out;
}

let busy = false;
async function tick() {
  if (!on || busy) return;
  const now = seoul();
  const inWindow = (now.h >= 8 && now.h < 11) || (now.h >= 20 && now.h < 23);
  if (!inWindow) return;
  busy = true;
  try {
    const { rows } = await q(
      `SELECT user_id, data->'push-subs' AS subs, data->>'stamp-exams' AS ex, data->>'stamp-user' AS u, data->'push-sent' AS sent
         FROM public.app_store WHERE jsonb_array_length(COALESCE(data->'push-subs', '[]'::jsonb)) > 0`
    );
    for (const row of rows) {
      const sent = row.sent || {};
      const todo = pick({ exams: json(row.ex, []), notify: json(row.u, {}).notify || {}, sent, now });
      if (!todo.length) continue;
      for (const t of todo) { await sendAll(row.user_id, row.subs, t.msg); sent[t.k] = now.ymd; }
      await q(`UPDATE public.app_store SET data = data || jsonb_build_object('push-sent', $2::jsonb) WHERE user_id = $1`, [row.user_id, JSON.stringify(sent)]);
    }
  } catch (e) { console.error('[push] tick', e.message); }
  finally { busy = false; }
}
if (on) { setInterval(tick, 60 * 1000); setTimeout(tick, 5000); }
