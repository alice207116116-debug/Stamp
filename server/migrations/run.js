/* 사용법: node migrations/run.js migrations/001_app_store_guardian.sql */
import fs from 'node:fs';
import { pool } from '../db.js';

const file = process.argv[2];
if (!file) { console.error('SQL 파일을 알려 주세요'); process.exit(1); }
await pool.query(fs.readFileSync(file, 'utf8'));
console.log('적용했어요:', file);
await pool.end();
