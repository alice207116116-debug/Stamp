/* 테스트 계정 표시: node migrations/mark-test.js  (이메일은 test-account.local.txt 에서 읽어요) */
import fs from 'node:fs';
import { pool } from '../db.js';

const txt = fs.readFileSync(new URL('../test-account.local.txt', import.meta.url), 'utf8');
const email = (txt.match(/[\w.+-]+@[\w.-]+/) || [])[0];
if (!email) { console.error('테스트 계정 이메일을 못 찾았어요'); process.exit(1); }
const { rowCount } = await pool.query(
  `UPDATE public.profiles p SET is_test = true, setup_completed_at = COALESCE(p.setup_completed_at, now())
     FROM public.users u WHERE u.id = p.user_id AND lower(u.email) = lower($1)`,
  [email]
);
console.log(rowCount ? '테스트 계정으로 표시했어요' : '그 이메일의 계정이 없어요');
await pool.end();
