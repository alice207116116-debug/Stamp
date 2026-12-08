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
 * 링크 코드는 app_store.data['share-token'], 점수 보여 주기는 data['share-scores'] 에 둬요
 */
const r = Router();

async function setKeys(userId, obj) {
  await q(
    `INSERT INTO public.app_store (user_id, data, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (user_id) DO UPDATE SET data = public.app_store.data || $2::jsonb`,
    [userId, JSON.stringify(obj)]
  );
}
const mine = async (userId) => {
  const row = await q1(`SELECT data->>'share-token' AS token, data->'share-scores' AS scores FROM public.app_store WHERE user_id = $1`, [userId]);
  return { token: row?.token || null, scores: row?.scores !== false };
};

r.get('/me', requireAuth, wrap(async (req, res) => {
  const cur = await mine(req.userId);
  /* 테스트 계정은 늘 공유 중인 모습으로 보여 줘요 (링크가 없으면 만들어 둬요) */
  if (!cur.token) {
    const p = await q1('SELECT is_test FROM public.profiles WHERE user_id = $1', [req.userId]);
    if (p?.is_test) {
      const token = crypto.randomBytes(18).toString('base64url');
      await setKeys(req.userId, { 'share-token': token, 'share-scores': cur.scores });
      return res.json({ token, scores: cur.scores });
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
  res.json({ token, scores });
}));

r.post('/options', requireAuth, wrap(async (req, res) => {
  const scores = req.body?.scores !== false;
  await setKeys(req.userId, { 'share-scores': scores });
  res.json({ ...(await mine(req.userId)), scores });
}));

r.delete('/', requireAuth, wrap(async (req, res) => {
  await q(`UPDATE public.app_store SET data = data - 'share-token' WHERE user_id = $1`, [req.userId]);
  res.json({ token: null });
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
  se = se.filter((s) => s && s.day >= from).map((s) => ({ day: s.day, mins: s.mins }));
  const scores = row.show !== false;
  res.set('Cache-Control', 'no-store');
  res.json({
    scores,
    data: { 'stamp-exams': row.ex || '[]', 'stamp-sessions': JSON.stringify(se), 'stamp-scores': scores ? row.sc || '[]' : '[]' },
  });
}));

export default r;
