import { Router } from 'express';
import { q1 } from '../db.js';
import { requireAuth, wrap } from '../middleware/auth.js';
import { seedFor } from './demoSeeds.js';

/**
 * 도장깨기 화면 데이터(시험·공부 기록·점수·설정)를 계정별로 저장해요
 * GET /api/store → { data, updated_at, setup_done, is_test }
 * PUT /api/store { data } → { ok, updated_at }
 */
const r = Router();
r.use(requireAuth);

/* 화면이 쓰는 키만 받아요 */
const KEYS = ['stamp-exams', 'stamp-focus', 'stamp-sessions', 'stamp-scores', 'stamp-user', 'stamp-avatar',
  'stamp-timer', 'wolyeoyu-name'];

/* ---------- 테스트 계정(profiles.is_test): 지난 180일 공부 기록이 날마다 저절로 쌓여요 ---------- */
function seoulNow() {
  const d = new Date(Date.now() + 9 * 3600 * 1000); // 한국 시간
  const pad = (n) => String(n).padStart(2, '0');
  return { d, ymd: (x) => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`, pad };
}
function rnd(seed) {
  let x = 2166136261;
  for (let i = 0; i < seed.length; i++) x = Math.imul(x ^ seed.charCodeAt(i), 16777619) >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* 테스트 계정 예시: 1.24등급 고2 학생 (오늘 날짜 기준으로 만들어요) */
function seedHigh() {
  const { d: now, ymd } = seoulNow();
  const T = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const add = (n) => new Date(T.getTime() + n * 86400000);
  const subs = [
    { n: '국어', s: 1, total: 150, done: 0 },
    { n: '수학', s: 1, total: 160, done: 0 },
    { n: '영어', s: 1, total: 110, done: 0 },
    { n: '과학', s: 1, total: 140, done: 0 },
  ];
  const gs = [7, 8, 5, 7];
  const final = { id: 'd1', name: '고2 2학기 기말고사', date: ymd(add(9)), total: 560, unit: '쪽', done: 0, subs, log: {}, mins: {} };
  for (let i = 14; i >= 1; i--) {
    const k = ymd(add(-i));
    const dg = gs.map((v, j) => Math.max(2, v + ((i * 5 + j * 3) % 7) - 3));
    let st = dg.slice();
    if (i === 9) st = [dg[0], dg[1], 3, 4]; // 딱 하루 못 채운 날
    st.forEach((v, j) => { subs[j].done += v; });
    final.log[k] = { s: st, gs: dg, g: dg.reduce((a, v) => a + v, 0), a: st.reduce((a, v, j) => a + Math.min(v, dg[j]), 0) };
    final.mins[k] = 150 + ((i * 37) % 90);
  }
  final.done = subs.reduce((a, x) => a + x.done, 0);
  const simple = (id, name, inDays, total, unit, backs, ns, extra = 0) => {
    const ex = { id, name, date: ymd(add(inDays)), total, unit, done: extra, log: {} };
    backs.forEach((b, i) => { const n = ns[i]; ex.log[ymd(add(-b))] = { a: n, g: n }; ex.done += n; });
    return ex;
  };
  const mock = simple('d2', '12월 학력평가', 16, 12, '회', [7, 6, 5, 4, 3, 2, 1], [2, 1, 2, 1, 1, 2, 1]);
  const word = simple('d3', '영어 단어 시험', 4, 10, '회', [6, 5, 4, 3, 2, 1], [1, 1, 2, 1, 2, 1]);
  const hist = simple('d4', '한국사능력검정 심화', 38, 40, '강', [6, 5, 4, 3, 2, 1], [3, 4, 2, 3, 4, 2], 8);

  return {
    'stamp-exams': JSON.stringify([final, mock, word, hist]),
    'stamp-focus': 'd1',
    'stamp-scores': JSON.stringify(seedScores()),
    'stamp-user': JSON.stringify({ name: '테스트', type: 'high', goalMins: 180 }),
    'wolyeoyu-name': '테스트',
    'stamp-sessions': '[]', // 아래에서 시험별로 다시 채워요
  };
}
const SCORE_VER = 3;
/* 테스트 계정 점수: 내신 7번 + 모의고사 4번, 등급까지 */
function seedScores() {
  const { d: now, ymd } = seoulNow();
  const T = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const add = (n) => ymd(new Date(T.getTime() + n * 86400000));
  const SUB = ['국어', '수학', '영어', '한국사', '과학', '사회'], GOAL = [95, 95, 98, 95, 95, 95];
  const rows = [
    ['고1 1학기 중간고사', 620, [92, 89, 96, 94, 90, 93]],
    ['고1 1학기 기말고사', 560, [94, 91, 97, 96, 92, 94]],
    ['고1 2학기 중간고사', 430, [93, 94, 98, 95, 93, 95]],
    ['고1 2학기 기말고사', 370, [95, 92, 97, 98, 94, 96]],
    ['고2 1학기 중간고사', 220, [96, 95, 98, 97, 95, 96]],
    ['고2 1학기 기말고사', 160, [97, 94, 100, 98, 96, 97]],
    ['고2 2학기 중간고사', 60, [98, 97, 99, 100, 97, 98]],
  ];
  const school = rows.map((r, i) => ({ id: 'ds' + i, name: r[0], date: add(-r[1]),
    items: SUB.map((b, j) => ({ sub: b, s: r[2][j], g: GOAL[j], r: 1 })) }));
  /* 모의고사: 한국사·탐구는 50점 만점. 2등급은 10월 수학·과학 두 개뿐. 영어·한국사 등급은 점수로 정해져요 */
  const MS = ['국어', '수학', '영어', '한국사', '과학', '사회'], MM = [100, 100, 100, 50, 50, 50], MG = [95, 95, 95, 45, 45, 45];
  const abs = (sub, v) => (sub === '영어' ? Math.min(9, Math.max(1, 10 - Math.floor(v / 10)))
    : Math.min(9, Math.max(1, 9 - Math.floor(v / 5))));
  const mocks = [
    ['고2 3월 모의고사', 253, [92, 88, 94, 44, 43, 45], [1, 1, 0, 0, 1, 1]],
    ['고2 6월 모의고사', 183, [94, 91, 96, 46, 45, 46], [1, 1, 0, 0, 1, 1]],
    ['고2 9월 모의고사', 92, [95, 93, 97, 47, 46, 47], [1, 1, 0, 0, 1, 1]],
    ['고2 10월 모의고사', 44, [97, 95, 98, 48, 47, 48], [1, 2, 0, 0, 2, 1]],
  ].map((r, i) => ({ id: 'dm' + i, v: SCORE_VER, name: r[0], date: add(-r[1]),
    items: MS.map((b, j) => {
      const it = { sub: b, s: r[2][j], g: MG[j], r: r[3][j] || abs(b, r[2][j]) };
      if (MM[j] !== 100) it.m = MM[j];
      return it;
    }) }));
  return school.concat(mocks);
}
/* 예전 예시 점수(등급·모의고사 없음)면 새 예시로 바꿔요. 직접 적은 점수는 그대로 둬요 */
function needScores(data) {
  let list = [];
  try { list = JSON.parse(data['stamp-scores'] || '[]'); } catch { list = []; }
  if (!Array.isArray(list)) return null;
  const dm = list.find((t) => t.id === 'dm0');
  const old = dm?.v !== SCORE_VER; // 예시를 바꿀 때마다 숫자를 올려요
  if (!old) return null;
  const own = list.filter((t) => !/^d[sm]/.test(t.id || ''));
  return JSON.stringify(own.concat(seedScores()));
}
/* ---------- 테스트 계정: 유형을 바꾸면 그 유형 사람이 쓰는 것처럼 ----------
   지금 기록은 유형별 칸(demo-slots)에 넣어 두고, 바꾼 유형의 기록을 꺼내요 (처음이면 예시로 채워요)
   → 고등학생 → 초등학생 → 고등학생으로 돌아오면 원래 기록 그대로 */
const SLOT_KEYS = ['stamp-exams', 'stamp-focus', 'stamp-scores', 'stamp-sessions'];
const typeOf = (data) => { try { return JSON.parse(data['stamp-user'] || '{}').type || 'high'; } catch { return 'high'; } };
function seedType(type) {
  if (type === 'high') { const h = seedHigh(); return { 'stamp-exams': h['stamp-exams'], 'stamp-focus': h['stamp-focus'], 'stamp-scores': h['stamp-scores'] }; }
  return seedFor(type) || seedFor('etc');
}
function swapType(data) {
  const now = typeOf(data), was = data['demo-type'] || 'high';
  if (now === was) return null;
  const slots = { ...(data['demo-slots'] || {}) };
  slots[was] = {}; SLOT_KEYS.forEach((k) => { slots[was][k] = data[k] ?? null; });
  const next = slots[now] || { ...seedType(now), 'stamp-sessions': '[]' };   // 공부 기록은 fillTest 가 그 유형 시험으로 채워요
  delete slots[now];
  const patch = { 'demo-type': now, 'demo-slots': slots };
  SLOT_KEYS.forEach((k) => { patch[k] = next[k] ?? null; });
  return patch;
}

/* 시험이 없거나 다 지났으면 예시로 다시 채워요 */
function needSeed(data) {
  let ex = [];
  try { ex = JSON.parse(data['stamp-exams'] || '[]'); } catch { ex = []; }
  const today = seoulNow().ymd(seoulNow().d);
  return !ex.length || ex.every((e) => !e.date || e.date < today);
}

function fillTest(data) {
  let list = [], exams = [];
  try { list = JSON.parse(data['stamp-sessions'] || '[]'); } catch { list = []; }
  try { exams = JSON.parse(data['stamp-exams'] || '[]'); } catch { exams = []; }
  const have = new Set(list.map((x) => `${x.day} ${x.time}`));
  const { d: now, ymd, pad } = seoulNow();
  const today = ymd(now), nowHm = `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`;
  let added = 0;
  for (let back = 180; back >= 0; back--) {
    const day = new Date(now.getTime() - back * 86400000), k = ymd(day), r = rnd(k);
    if (r() < 0.15) continue; // 가끔 쉬는 날
    const n = 2 + Math.floor(r() * 4);
    let h = 8 + Math.floor(r() * 4);
    for (let i = 0; i < n && h < 24; i++) {
      const mins = 25 + Math.floor(r() * 8) * 5, time = `${pad(h)}:${pad(Math.floor(r() * 4) * 15)}`;
      h += 1 + Math.floor(r() * 3);
      if (k === today && time > nowHm) break;
      const pick = r();   // 이미 있는 기록을 건너뛰어도 같은 순서로 뽑아야 다음 기록 시각이 안 바뀌어요
      if (have.has(`${k} ${time}`)) continue;
      const ex = exams.length ? exams[Math.floor(pick * exams.length)] : null;
      list.push({ day: k, time, exId: ex ? ex.id : null, name: ex ? ex.name : '집중 공부', mins, away: 0, leaves: 0 });
      added++;
    }
  }
  if (!added) return null;
  list.sort((a, b) => (a.day + a.time < b.day + b.time ? -1 : 1));
  return JSON.stringify(list.slice(-2000));
}

r.get(
  '/',
  wrap(async (req, res) => {
    let row = await q1('SELECT data, updated_at FROM public.app_store WHERE user_id = $1', [req.userId]);
    const p = await q1('SELECT setup_completed_at, is_test FROM public.profiles WHERE user_id = $1', [req.userId]);
    if (p?.is_test) {
      const base = row?.data ?? {}, swap = swapType(base), data = { ...base, ...(swap ?? {}) }, type = typeOf(data);
      let patch = swap;
      if (needSeed(data)) patch = { ...(patch ?? {}), ...(base['stamp-user'] ? seedType(type) : seedHigh()) };   // 처음이면 이름·유형까지
      const scores = patch?.['stamp-scores'] || type !== 'high' ? null : needScores(data);
      if (scores) patch = { ...(patch ?? {}), 'stamp-scores': scores };
      const sessions = fillTest({ ...data, ...(patch ?? {}) });
      if (sessions) patch = { ...(patch ?? {}), 'stamp-sessions': sessions };
      if (patch) {
        row = await q1(
          `INSERT INTO public.app_store (user_id, data, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (user_id) DO UPDATE SET data = public.app_store.data || EXCLUDED.data, updated_at = now()
           RETURNING data, updated_at`,
          [req.userId, patch]
        );
      }
    }
    /* ?since=시각 : 그 뒤로 바뀐 게 없으면 내용 없이 알려 줘요 (페이지마다 가볍게 확인) */
    const since = Date.parse(req.query.since ?? '');
    if (row && since && new Date(row.updated_at).getTime() <= since) {
      return res.json({ fresh: true, updated_at: row.updated_at, setup_done: !!p?.setup_completed_at, is_test: !!p?.is_test });
    }
    let out = row?.data ?? null;
    if (out) { out = { ...out }; delete out['demo-slots']; delete out['demo-type']; delete out['push-subs']; delete out['push-sent']; delete out['share-token']; delete out['share-scores']; delete out['share-badge']; delete out['share-seen']; delete out['share-bye']; }   // 테스트 계정 보관함은 화면에 안 보내요
    res.json({
      data: out,
      updated_at: row?.updated_at ?? null,
      setup_done: !!p?.setup_completed_at,
      is_test: !!p?.is_test,
    });
  })
);

r.put(
  '/',
  wrap(async (req, res) => {
    const src = req.body?.data;
    if (!src || typeof src !== 'object') return res.status(400).json({ error: '저장할 내용이 없어요' });
    const data = {};
    for (const k of KEYS) if (typeof src[k] === 'string' || src[k] === null) data[k] = src[k];
    const row = await q1(
      `INSERT INTO public.app_store (user_id, data, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (user_id) DO UPDATE SET data = public.app_store.data || EXCLUDED.data, updated_at = now()
       RETURNING updated_at`,
      [req.userId, data]
    );
    res.json({ ok: true, updated_at: row.updated_at });
  })
);

export default r;

/* 로그인 안 한 사람이 홈에서 보는 예시 (고2 학생 · 저장은 안 돼요) */
export function sampleData() {
  const h = seedHigh();
  const data = { 'stamp-exams': h['stamp-exams'], 'stamp-focus': h['stamp-focus'], 'stamp-scores': h['stamp-scores'],
    'stamp-user': JSON.stringify({ name: '예시', type: 'high', goalMins: 180 }), 'wolyeoyu-name': '예시', 'stamp-sessions': '[]' };
  data['stamp-sessions'] = fillTest(data) || '[]';
  return data;
}
