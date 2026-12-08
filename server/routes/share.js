import crypto from 'node:crypto';
import { Router } from 'express';
import { q, q1 } from '../db.js';
import { requireAuth, wrap } from '../middleware/auth.js';

/**
 * 부모님과 공유 — 학생이 만든 링크로 공부 기록을 보기 전용으로 보여 줘요
 * GET    /api/share/me        (로그인) → { token, scores }
 * POST   /api/share           (로그인) { scores? } → 링크 만들기 (이미 있으면 그대로)
 * POST   /api/share/options   (로그인) { scores } → 점수도 보여 줄지
 * DELETE /api/share           (로그인) → 공유 끊기 (그 링크는 바로 안 열려요)
 * GET    /api/share/:token    (누구나, 초·중·고 유형일 때만) → { data, scores } 시험·도장·공부 시간·(점수)만, 이름·이메일은 안 보내요
 * POST   /api/share/:token/bye (누구나) → 부모님이 화면을 닫았어요
 * 링크 코드는 app_store.data['share-token'], 점수 보여 주기는 'share-scores', 홈 표시는 'share-badge',
 * 부모님이 마지막으로 본 때는 'share-seen', 닫은 때는 'share-bye' 에 둬요
 */
const r = Router();

async function setKeys(userId, obj) {
  await q(
    `INSERT INTO public.app_store (user_id, data, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (user_id) DO UPDATE SET data = public.app_store.data || $2::jsonb`,
    [userId, JSON.stringify(obj)]
  );
}
/* 부모님이 보고 있는지: 부모님 화면은 보는 동안 1분마다 기록을 받아 가요 → 90초 안에 받아 갔고, 그 뒤로 닫지 않았으면 "보는 중" */
const WATCH_MS = 90 * 1000;
const mine = async (userId) => {
  const row = await q1(
    `SELECT data->>'share-token' AS token, data->'share-scores' AS scores, data->'share-badge' AS badge,
            data->>'share-seen' AS seen, data->>'share-bye' AS bye
       FROM public.app_store WHERE user_id = $1`,
    [userId]
  );
  const seen = row?.seen ? Date.parse(row.seen) : 0, bye = row?.bye ? Date.parse(row.bye) : 0;
  /* 테스트 계정은 부모님이 보고 있을 때도, 아닐 때도 있게 보여 줘요 (5분마다 랜덤으로 바뀌어요, 그 5분 동안은 그대로) */
  if (row?.token) {
    const p = await q1('SELECT is_test FROM public.profiles WHERE user_id = $1', [userId]);
    if (p?.is_test) {
      const SLOT = 5 * 60 * 1000, slot = Math.floor(Date.now() / SLOT);
      const roll = (n) => crypto.createHash('sha256').update(`${userId}:${n}`).digest()[0] % 2 === 0;
      const watching = roll(slot);
      /* 안 보고 있으면 마지막으로 본 때 = 가장 최근에 "보고 있던" 5분이 끝난 때 (방금까지 보고 있었으면 방금) */
      let seen = Date.now();
      if (!watching) {
        let k = slot - 1;
        while (k > slot - 600 && !roll(k)) k--;
        seen = (k + 1) * SLOT;
      }
      return { token: row.token, scores: row.scores !== false, badge: row.badge !== false, seenAt: new Date(seen).toISOString(), watching };
    }
  }
  return {
    token: row?.token || null, scores: row?.scores !== false, badge: row?.badge !== false,
    seenAt: seen ? new Date(seen).toISOString() : null,
    watching: !!(row?.token && seen && Date.now() - seen < WATCH_MS && seen > bye),
  };
};

r.get('/me', requireAuth, wrap(async (req, res) => {
  const cur = await mine(req.userId);
  /* 테스트 계정은 늘 공유 중인 모습으로 보여 줘요 (링크가 없으면 만들어 둬요) */
  if (!cur.token) {
    const p = await q1('SELECT is_test FROM public.profiles WHERE user_id = $1', [req.userId]);
    if (p?.is_test) {
      const token = crypto.randomBytes(18).toString('base64url');
      await setKeys(req.userId, { 'share-token': token, 'share-scores': cur.scores });
      return res.json(await mine(req.userId));
    }
  }
  res.json(cur);
}));

r.post('/', requireAuth, wrap(async (req, res) => {
  const cur = await mine(req.userId);
  if (cur.token) return res.json(cur);
  const token = crypto.randomBytes(18).toString('base64url');   // 24글자, 짐작할 수 없게
  const scores = req.body?.scores !== false;
  await setKeys(req.userId, { 'share-token': token, 'share-scores': scores });
  res.json({ ...cur, token, scores });
}));

r.post('/options', requireAuth, wrap(async (req, res) => {
  const patch = {};
  if (typeof req.body?.scores === 'boolean') patch['share-scores'] = req.body.scores;   // 점수도 보여 주기
  if (typeof req.body?.badge === 'boolean') patch['share-badge'] = req.body.badge;      // 보고 있을 때 홈에 표시하기
  if (Object.keys(patch).length) await setKeys(req.userId, patch);
  res.json(await mine(req.userId));
}));

r.delete('/', requireAuth, wrap(async (req, res) => {
  await q(`UPDATE public.app_store SET data = data - 'share-token' - 'share-seen' - 'share-bye' WHERE user_id = $1`, [req.userId]);
  res.json(await mine(req.userId));
}));

r.get('/:token', wrap(async (req, res) => {
  const t = String(req.params.token || '');
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(t)) return res.status(404).json({ error: '공유가 끝난 링크예요' });
  const row = await q1(
    `SELECT data->>'stamp-exams' AS ex, data->>'stamp-sessions' AS se, data->>'stamp-scores' AS sc, data->'share-scores' AS show, data->>'stamp-user' AS u
       FROM public.app_store WHERE data->>'share-token' = $1`,
    [t]
  );
  if (!row) return res.status(404).json({ error: '공유가 끝난 링크예요' });
  /* 초·중·고 학생일 때만 열려요 (다른 유형으로 바꾸면 링크도 멈춰요, 다시 학생으로 바꾸면 그대로 열려요) */
  let type = null;
  try { type = JSON.parse(row.u || '{}').type || null; } catch { type = null; }
  if (!['elem', 'mid', 'high'].includes(type)) return res.status(404).json({ error: '공유가 끝난 링크예요' });
  /* 공부 기록은 최근 400일만 (연속 공부 계산용) */
  let se = [];
  try { se = JSON.parse(row.se || '[]') || []; } catch { se = []; }
  const from = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  se = se.filter((s) => s && s.day >= from).map((s) => (s.kind === 'aca' ? { day: s.day, mins: s.mins, kind: 'aca' } : { day: s.day, mins: s.mins }));   // 학원 시간은 따로 보여 줘요
  const scores = row.show !== false;
  /* 부모님이 봤어요 (학생 화면의 "보고 있어요" · "마지막으로 본 때") */
  await q(`UPDATE public.app_store SET data = data || jsonb_build_object('share-seen', $2::text) WHERE data->>'share-token' = $1`, [t, new Date().toISOString()]);
  res.set('Cache-Control', 'no-store');
  res.json({
    scores,
    data: { 'stamp-exams': row.ex || '[]', 'stamp-sessions': JSON.stringify(se), 'stamp-scores': scores ? row.sc || '[]' : '[]' },
  });
}));

/* 부모님이 화면을 닫거나 다른 데로 가면 바로 "보는 중"을 꺼요 */
r.post('/:token/bye', wrap(async (req, res) => {
  const t = String(req.params.token || '');
  if (/^[A-Za-z0-9_-]{20,40}$/.test(t)) {
    await q(`UPDATE public.app_store SET data = data || jsonb_build_object('share-bye', $2::text) WHERE data->>'share-token' = $1`, [t, new Date().toISOString()]);
  }
  res.status(204).end();
}));

export default r;
