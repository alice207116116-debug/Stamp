/**
 * 테스트 계정 예시 기록: 유형(초등학생 · 중학생 · 대학생 · 어학 · 공무원 · 자격증 · 그 밖에)마다
 * 그 사람이 실제로 쓰는 것처럼 시험 · 도장판 · 점수를 만들어요 (오늘 날짜 기준)
 * 고등학생은 store.js 의 seedHigh / seedScores 를 그대로 써요
 */
function today() {
  const d = new Date(Date.now() + 9 * 3600 * 1000); // 한국 시간
  const T = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (x) => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
  return { add: (n) => ymd(new Date(T.getTime() + n * 86400000)) };
}

/* 과목(교재)이 여러 개인 시험: 지난 2주 동안 매일 조금씩 한 기록 */
function bigExam(id, name, inDays, unit, list, per) {
  const { add } = today();
  const subs = list.map(([n, total]) => ({ n, s: 1, total, done: 0 }));
  const ex = { id, name, date: add(inDays), total: subs.reduce((a, x) => a + x.total, 0), unit, done: 0, subs, log: {}, mins: {} };
  for (let i = 14; i >= 1; i--) {
    const k = add(-i);
    const dg = per.map((v, j) => Math.max(1, v + ((i * 5 + j * 3) % 5) - 2));
    let st = dg.slice();
    if (i === 9) st = st.map((v, j) => (j >= st.length - 2 ? Math.max(0, v - 2) : v)); // 딱 하루 못 채운 날
    st.forEach((v, j) => { subs[j].done += v; });
    ex.log[k] = { s: st, gs: dg, g: dg.reduce((a, v) => a + v, 0), a: st.reduce((a, v, j) => a + Math.min(v, dg[j]), 0) };
    ex.mins[k] = 60 + ((i * 37) % 60);
  }
  ex.done = subs.reduce((a, x) => a + x.done, 0);
  return ex;
}
/* 범위가 하나인 시험 */
function simple(id, name, inDays, total, unit, ns, extra = 0) {
  const { add } = today();
  const ex = { id, name, date: add(inDays), total, unit, done: extra, log: {} };
  ns.forEach((n, i) => { ex.log[add(-(ns.length - i))] = { a: n, g: n }; ex.done += n; });
  return ex;
}
/* 점수 한 번: 과목마다 [점수, 목표, 더 적을 것] */
function test(id, name, back, items) {
  const { add } = today();
  return { id, name, date: add(-back), items };
}
const it = (sub, s, g, more = {}) => ({ sub, s, g, ...more });

const SEEDS = {
  /* 초등학생 4학년 */
  elem() {
    const exams = [
      bigExam('d1', '4학년 2학기 단원평가', 6, '쪽', [['국어', 60], ['수학', 56], ['사회', 44], ['과학', 44]], [2, 2, 2, 2]),
      simple('d2', '받아쓰기', 2, 10, '회', [1, 1, 1, 1, 1, 1, 1]),
      simple('d3', '영어 단어 시험', 9, 8, '회', [1, 1, 0, 1, 1]),
      simple('d4', '수학 익힘책', 20, 60, '쪽', [3, 4, 2, 3, 4, 3]),
    ];
    const S = ['국어', '수학', '영어', '사회', '과학'];
    const sem = (id, name, back, v) => test(id, name, back, S.map((b, j) => it(b, v[j], 90)));
    const scores = [
      sem('ds0', '3학년 1학기', 520, [85, 80, 90, 85, 80]),
      sem('ds1', '3학년 2학기', 340, [88, 84, 92, 86, 85]),
      sem('ds2', '4학년 1학기', 160, [90, 88, 95, 90, 87]),
      test('ds3', '단원평가', 40, [it('수학', 85, 90), it('과학', 90, 90)]),
      test('ds4', '쪽지 시험', 14, [it('국어', 95, 90), it('수학', 90, 90)]),
      test('ds5', '단원평가', 5, [it('수학', 95, 90), it('사회', 90, 90)]),
    ];
    return { exams, scores, focus: 'd1' };
  },
  /* 중학생 2학년: 성취도 A~E */
  mid() {
    const exams = [
      bigExam('d1', '중2 2학기 기말고사', 11, '쪽', [['국어', 90], ['수학', 100], ['영어', 80], ['과학', 90], ['역사', 70]], [4, 5, 3, 4, 3]),
      simple('d2', '영어 단어 시험', 3, 10, '회', [1, 1, 2, 1, 1, 2]),
      simple('d3', '과학 수행평가', 15, 5, '단원', [1, 0, 1]),
    ];
    const S = ['국어', '수학', '영어', '사회', '과학', '역사'];
    const lv = (v) => (v >= 90 ? 'A' : v >= 80 ? 'B' : v >= 70 ? 'C' : v >= 60 ? 'D' : 'E');
    const row = (id, name, back, v, subs = S) => test(id, name, back, subs.map((b, j) => it(b, v[j], 95, { l: lv(v[j]) })));
    const scores = [
      row('ds0', '중1 1학기 중간고사', 600, [82, 76, 88, 85, 80], ['국어', '수학', '영어', '사회', '과학']),
      row('ds1', '중1 1학기 기말고사', 550, [85, 79, 90, 84, 83], ['국어', '수학', '영어', '사회', '과학']),
      row('ds2', '중1 2학기 중간고사', 410, [87, 83, 91, 88, 86], ['국어', '수학', '영어', '사회', '과학']),
      row('ds3', '중1 2학기 기말고사', 350, [88, 86, 93, 89, 87], ['국어', '수학', '영어', '사회', '과학']),
      row('ds4', '중2 1학기 중간고사', 220, [90, 88, 94, 91, 89, 86]),
      row('ds5', '중2 1학기 기말고사', 160, [92, 89, 96, 90, 91, 90]),
      row('ds6', '중2 2학기 중간고사', 50, [93, 91, 97, 92, 92, 93]),
    ];
    return { exams, scores, focus: 'd1' };
  },
  /* 대학생 2학년: 학점(A+~F) · 학점 수 */
  univ() {
    const exams = [
      bigExam('d1', '2학기 기말고사', 10, '쪽', [['회계원리', 120], ['미시경제', 110], ['경영통계', 90], ['마케팅원론', 80]], [5, 5, 4, 3]),
      simple('d2', '회계원리 퀴즈', 3, 4, '단원', [1, 0, 1, 1]),
      simple('d3', '마케팅 팀 발표', 7, 6, '회', [1, 1, 1]),
      simple('d4', '토익', 40, 20, '회', [1, 1, 2, 1, 1], 6),
    ];
    const sem = (id, name, back, rows) => test(id, name, back, rows.map(([b, s, l, c]) => it(b, s, 95, { l, c })));
    const scores = [
      sem('ds0', '1학년 1학기 기말고사', 520, [['경영학원론', 88, 'A0', 3], ['대학영어', 92, 'A+', 2], ['미적분학', 78, 'B+', 3], ['글쓰기', 85, 'A0', 2]]),
      sem('ds1', '1학년 2학기 기말고사', 340, [['경제학원론', 90, 'A0', 3], ['회계입문', 84, 'B+', 3], ['통계학입문', 81, 'B+', 3], ['교양 심리학', 95, 'A+', 2]]),
      sem('ds2', '2학년 1학기 기말고사', 160, [['재무관리', 89, 'A0', 3], ['조직행동론', 93, 'A+', 3], ['경영정보', 86, 'A0', 3], ['교양 철학', 91, 'A+', 2]]),
      sem('ds3', '2학년 2학기 중간고사', 45, [['회계원리', 87, '', 3], ['미시경제', 82, '', 3], ['경영통계', 90, '', 3], ['마케팅원론', 94, '', 3]]),
      test('ds4', '퀴즈', 20, [it('회계원리', 90, 95), it('경영통계', 85, 95)]),
    ].map((t) => ({ ...t, items: t.items.map((x) => { if (!x.l) delete x.l; return x; }) }));
    return { exams, scores, focus: 'd1' };
  },
  /* 어학: 토익 · 오픽 */
  lang() {
    const exams = [
      bigExam('d1', '토익', 18, '쪽', [['LC 문제집', 120], ['RC 문제집', 140], ['단어장', 60]], [4, 5, 2]),
      simple('d2', '토익 모의고사', 6, 10, '회', [1, 1, 1, 1, 1]),
      simple('d3', '오픽', 35, 30, '강', [2, 1, 2, 2, 1], 6),
    ];
    const toeic = (id, back, lc, rc) => test(id, '토익', back, [it('LC', lc, 450, { m: 495 }), it('RC', rc, 420, { m: 495 })]);
    const scores = [
      toeic('ds0', 300, 330, 285),
      toeic('ds1', 210, 365, 320),
      toeic('ds2', 120, 395, 350),
      toeic('ds3', 40, 425, 380),
      test('ds4', '오픽', 150, [it('등급', 5, 8, { m: 9 })]),
      test('ds5', '오픽', 60, [it('등급', 6, 8, { m: 9 })]),
      test('ds6', '토익 스피킹', 90, [it('점수', 130, 160, { m: 200 })]),
    ];
    return { exams, scores, focus: 'd1' };
  },
  /* 공무원 9급: 총점 · 합격선 */
  civil() {
    const exams = [
      bigExam('d1', '9급 국가직', 110, '강', [['국어', 60], ['영어', 60], ['한국사', 50], ['행정법총론', 70], ['행정학개론', 70]], [2, 2, 2, 2, 2]),
      simple('d2', '모의고사', 8, 12, '회', [1, 1, 1, 1, 1, 1]),
      simple('d3', '영어 단어', 20, 30, '회', [1, 2, 1, 1, 2, 1, 1]),
    ];
    const S = ['국어', '영어', '한국사', '행정법총론', '행정학개론'];
    const mock = (id, name, back, v, cut) => ({ ...test(id, name, back, S.map((b, j) => it(b, v[j], 90))), cut });
    const scores = [
      mock('ds0', '9급 공무원', 180, [70, 55, 80, 60, 65], 400),
      mock('ds1', '실전 연습', 120, [75, 35, 85, 70, 70], 400),
      mock('ds2', '실전 연습', 70, [80, 70, 90, 75, 75], 400),
      mock('ds3', '9급 공무원', 20, [85, 80, 95, 80, 85], 410),
    ];
    return { exams, scores, focus: 'd1' };
  },
  /* 자격증: 필기 · 실기, 합격 · 과락 */
  cert() {
    const exams = [
      bigExam('d1', '정보처리기사 필기', 22, '쪽', [['요약 노트', 120], ['기출 문제집', 160]], [5, 7]),
      simple('d2', '컴활 1급 실기', 50, 15, '회', [1, 1, 0, 1, 1], 2),
      simple('d3', '한국사능력검정', 70, 40, '강', [3, 2, 2, 3], 10),
    ];
    const S = ['소프트웨어 설계', '소프트웨어 개발', '데이터베이스 구축', '프로그래밍 언어', '정보시스템 구축'];
    const pil = (id, back, v) => ({ ...test(id, '정보처리기사 필기', back, S.map((b, j) => it(b, v[j], 70))), ps: 40, pa: 60 });
    const scores = [
      pil('ds0', 90, [65, 35, 70, 55, 60]),
      pil('ds1', 50, [70, 55, 75, 60, 65]),
      pil('ds2', 15, [80, 65, 85, 70, 75]),
      { ...test('ds3', '컴활 1급 필기', 120, [it('컴퓨터 일반', 75, 70), it('스프레드시트', 65, 70), it('데이터베이스', 55, 70)]), ps: 40, pa: 60 },
      { ...test('ds4', '컴활 1급 실기', 30, [it('실기', 55, 70)]), ps: 0, pa: 70 },
    ];
    return { exams, scores, focus: 'd1' };
  },
  /* 그 밖에: 운전면허 · 한자 */
  etc() {
    const exams = [
      simple('d1', '운전면허 필기', 7, 10, '회', [1, 1, 2, 1, 1, 1]),
      simple('d2', '한자 4급', 30, 80, '쪽', [4, 5, 3, 4, 5], 10),
      simple('d3', '컴퓨터 자격증', 60, 20, '강', [1, 2, 1], 3),
    ];
    const scores = [
      test('ds0', '모의 시험', 40, [it('운전면허 필기', 65, 80)]),
      test('ds1', '모의 시험', 20, [it('운전면허 필기', 75, 80)]),
      test('ds2', '모의 시험', 6, [it('운전면허 필기', 85, 80)]),
      test('ds3', '연습', 25, [it('한자 읽기', 70, 90), it('한자 쓰기', 60, 90)]),
      test('ds4', '연습', 8, [it('한자 읽기', 82, 90), it('한자 쓰기', 74, 90)]),
    ];
    return { exams, scores, focus: 'd1' };
  },
};

/** 유형에 맞는 예시: { 'stamp-exams', 'stamp-scores', 'stamp-focus' } (고등학생·모르는 유형은 null) */
export function seedFor(type) {
  const f = SEEDS[type];
  if (!f) return null;
  const { exams, scores, focus } = f();
  return { 'stamp-exams': JSON.stringify(exams), 'stamp-scores': JSON.stringify(scores), 'stamp-focus': focus };
}
