import express, { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { requireAuth, wrap } from '../middleware/auth.js';

/**
 * 성적 통지표 사진 → 과목·점수·등급 (점수판 "사진으로 채우기")
 * POST /api/scan/report-card { image: base64, mediaType, type } → { isReport, examName, subjects: [{ name, score, max, rank, letter }] }
 * 사진은 읽기만 하고 어디에도 저장하지 않아요. AI 키(ANTHROPIC_API_KEY)가 없으면 503.
 */
const r = Router();
const ready = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
/* 키가 있을 때만 점수판에 "사진으로 채우기" 버튼을 보여 줘요 */
r.get('/ready', (_req, res) => res.json({ ready: ready() }));
r.use(express.json({ limit: '8mb' }));   // 사진이라 다른 주소(1mb)보다 크게
r.use(requireAuth);

let client = null;

/* 한 사람이 하루에 쓸 수 있는 횟수 (비용 때문에) */
const DAY_LIMIT = Number(process.env.SCAN_DAY_LIMIT) || 20;
const used = new Map(); // userId → { day, n }
function take(userId) {
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const u = used.get(userId);
  if (!u || u.day !== day) { used.set(userId, { day, n: 1 }); return true; }
  if (u.n >= DAY_LIMIT) return false;
  u.n += 1;
  return true;
}
function giveBack(userId) { const u = used.get(userId); if (u && u.n > 0) u.n -= 1; }

const numOrNull = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['is_report', 'exam_name', 'subjects'],
  properties: {
    is_report: { type: 'boolean' },
    exam_name: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    subjects: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'score', 'max', 'rank', 'letter'],
        properties: {
          name: { type: 'string' },
          score: numOrNull,
          max: numOrNull,
          rank: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
          letter: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        },
      },
    },
  },
};

const WHO = {
  elem: '초등학생', mid: '중학생', high: '고등학생', univ: '대학생',
  lang: '어학 시험 준비생', civil: '공무원 시험 준비생', cert: '자격증 시험 준비생',
};

const SYSTEM = `You read photos of Korean grade reports (성적 통지표, 성적표, 성적 확인서, 모의고사 성적표, 대학 성적 증명서) and return the numbers exactly as printed.

Rules:
- is_report: false if the photo is not a grade report or is too blurry to read; then return an empty subjects list.
- exam_name: the exam or term as a short Korean name a student would use, e.g. "고2 1학기 기말고사", "중1 2학기", "3학년 1학기", "고3 6월 모의고사", "2학년 1학기". Include the school year (학년) when it is printed. null if nothing identifies it.
- subjects: one entry per subject row, in printed order. name: the subject name as printed, without codes or 단위수 (e.g. "국어", "수학Ⅰ" → "수학Ⅰ", "통합사회").
- score: the student's raw score (원점수). Not the average (평균), not the standard deviation, not 표준점수. null if no raw score is printed.
- max: the full mark when it is not 100 (e.g. 50 for 모의고사 한국사/탐구), else null.
- rank: 석차등급 or 등급 (1-9, or 1-5 under the 5-grade system) as an integer; null if none.
- letter: 성취도 (A-E, or P) for school reports, or the letter grade (A+, A0, B+, …, F, P) for university transcripts; null if none.
- Never guess a value that is not printed or not legible; use null.`;

r.post('/report-card', wrap(async (req, res) => {
  if (!ready()) return res.status(503).json({ error: '사진으로 채우기는 아직 준비 중이에요. 직접 적어 주세요' });
  const { image, mediaType, type } = req.body || {};
  const mt = ['image/jpeg', 'image/png', 'image/webp'].includes(mediaType) ? mediaType : null;
  if (!mt || typeof image !== 'string' || image.length < 100 || image.length > 7_000_000) {
    return res.status(400).json({ error: '사진을 다시 골라 주세요' });
  }
  if (!take(req.userId)) return res.status(429).json({ error: `사진으로 채우기는 하루 ${DAY_LIMIT}번까지예요. 내일 다시 해 주세요` });

  client ??= new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mt, data: image } },
          { type: 'text', text: `The student is a ${WHO[type] || 'student'}. Read this grade report.` },
        ],
      }],
    });
    if (response.stop_reason === 'refusal') { giveBack(req.userId); return res.status(422).json({ error: '이 사진은 읽을 수 없어요. 직접 적어 주세요' }); }
    if (response.stop_reason === 'max_tokens') { giveBack(req.userId); return res.status(422).json({ error: '사진이 너무 복잡해요. 표 부분만 찍어 주세요' }); }
    const text = response.content.find((b) => b.type === 'text')?.text;
    let out;
    try { out = JSON.parse(text || ''); } catch { giveBack(req.userId); return res.status(502).json({ error: '사진을 읽다가 문제가 생겼어요. 다시 해 주세요' }); }
    res.json({
      isReport: !!out.is_report,
      examName: out.exam_name || '',
      subjects: (out.subjects || []).filter((s) => s && s.name).slice(0, 30),
    });
  } catch (err) {
    giveBack(req.userId);
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: '지금 사진 읽기가 바빠요. 잠시 뒤에 다시 해 주세요' });
    if (err instanceof Anthropic.AuthenticationError) { console.error('scan: AI 키 확인 필요'); return res.status(503).json({ error: '사진으로 채우기는 아직 준비 중이에요. 직접 적어 주세요' }); }
    if (err instanceof Anthropic.BadRequestError) { console.error('scan:', err.message); return res.status(400).json({ error: '이 사진은 읽을 수 없어요. 다른 사진으로 해 주세요' }); }
    if (err instanceof Anthropic.APIError) { console.error('scan:', err.status, err.message); return res.status(502).json({ error: '사진을 읽다가 문제가 생겼어요. 다시 해 주세요' }); }
    throw err;
  }
}));

export default r;
