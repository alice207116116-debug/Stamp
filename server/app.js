import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';

import authRoutes, { cleanupPending } from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import fixedRoutes from './routes/fixedExpenses.js';
import planRoutes from './routes/plans.js';
import transactionRoutes from './routes/transactions.js';
import categoryRoutes from './routes/categories.js';
import goalRoutes from './routes/goals.js';
import assetRoutes from './routes/assets.js';
import notificationRoutes from './routes/notifications.js';
import supportRoutes from './routes/support.js';
import storeRoutes, { sampleData } from './routes/store.js';
import scanRoutes from './routes/scan.js';
import pushRoutes from './routes/push.js';
import shareRoutes from './routes/share.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors());
app.use('/api/scan', scanRoutes);   // 사진(큰 요청)이라 아래 1mb 제한보다 먼저
app.use(express.json({ limit: '1mb' }));

app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()}  ${req.method} ${req.url}  ${req.headers['cf-connecting-ip'] ? 'link ' + req.headers['cf-connecting-ip'] : req.socket.remoteAddress ?? ''}`);
  next();
});

/** 상태 확인용 */
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'wolyeoyu', now: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/fixed-expenses', fixedRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support', supportRoutes);
app.get('/api/sample', (_req, res) => res.json(sampleData())); // 로그인 전 홈 예시
app.use('/api/store', storeRoutes);
app.use('/api/push', pushRoutes);   // 알림 받기 + 정해진 시간에 보내기
app.use('/api/share', shareRoutes);   // 부모님과 공유 (보기 전용 링크)

/** 프론트(money 폴더)를 그대로 서빙 → http://localhost:4000/home.html */
app.get('/', (_req, res) => res.redirect('/home.html')); // 주소만 열어도 첫 화면이 뜨게
app.use(express.static(path.join(__dirname, '..', 'money')));

app.use((req, res) => res.status(404).json({ error: `찾을 수 없는 주소예요: ${req.method} ${req.path}` }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || '서버 오류가 발생했어요' });
});

const port = Number(process.env.PORT) || 4000;
/* 보호자가 7일 안에 동의하지 않은 가입은 지워요 */
cleanupPending();
setInterval(cleanupPending, 6 * 60 * 60 * 1000).unref();

app.listen(port, () => {
  console.log(`도장깨기 API 서버 실행 중: http://localhost:${port}`);
  console.log(`프론트 미리보기: http://localhost:${port}/home.html`);
});
