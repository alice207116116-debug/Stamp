/* =============================================================
   도장깨기 시험 데이터 (홈 · 대시보드가 같이 써요)

   · 시험 목록은 이 브라우저(localStorage)에 저장해요
   · 처음 열면 예시 시험 3개를 보여 줘요
   · 하루 분량 = (전체 범위 - 어제까지 한 양) ÷ 남은 날

   시험 하나의 모양:
     { id, name, date: 'YYYY-MM-DD', total, unit: '쪽'|'단원'|'강'|'문제'|'회',
       done, log: { 'YYYY-MM-DD': { a: 그날 한 양, g: 그날 목표 } } }
   ============================================================= */
(function () {
  var KEY = 'stamp-exams', FKEY = 'stamp-focus';
  var DAY = 864e5, WD = ['일', '월', '화', '수', '목', '금', '토'];

  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parse(v) { var p = v.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function left(ex) { return Math.round((parse(ex.date) - today()) / DAY); }
  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ''), 10) || 0; }
  function fmt(n) { return Number(n).toLocaleString('ko-KR'); }
  function monday(d) { return addDays(d, -((d.getDay() + 6) % 7)); }

  /* 처음 열면 보여 줄 예시 시험 */
  function sample() {
    /* 최근 3주 동안 하루 14쪽 목표로 공부한 기록 (가끔 못 채운 날 포함) */
    var t = today(), d = addDays(t, -21), amounts = [16, 9, 15, 14, 18, 12, 14, 6, 15, 16, 14, 0, 17, 14], i = 0;
    var a = { id: 'e1', name: '경영학원론 중간고사', date: ymd(addDays(t, 12)), total: 420, unit: '쪽', done: 0, log: {} };
    while (d < t) {
      var v = amounts[i % amounts.length];
      if (v) { a.log[ymd(d)] = { a: v, g: 14 }; a.done += v; }
      d = addDays(d, 1); i++;
    }
    return [a,
      { id: 'e2', name: '토익', date: ymd(addDays(t, 30)), total: 20, unit: '회', done: 6, log: {} },
      { id: 'e3', name: '컴활 1급 필기', date: ymd(addDays(t, 45)), total: 480, unit: '쪽', done: 80, log: {} }];
  }

  function load() {
    var list = null;
    try { list = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (Array.isArray(list)) {
      /* 예전 예시(컴활 12단원)는 쪽수로 바꿔요: 1단원 = 40쪽 */
      list.forEach(function (e) {
        if (e.id === 'e3' && e.unit === '단원' && e.total === 12) {
          e.unit = '쪽'; e.total = 480; e.done *= 40;
          Object.keys(e.log || {}).forEach(function (k) { e.log[k].a *= 40; e.log[k].g *= 40; });
        }
      });
      return list;
    }
    return [];   /* 시험이 없으면 빈 목록 (예시 시험은 보여 주지 않아요) */
  }
  /* 저장된 시험이 있는지 */
  function hasSaved() { try { return Array.isArray(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return false; } }
  function getFocus() { try { return localStorage.getItem(FKEY); } catch (e) { return null; } }
  function save(exams, focus) {
    try {
      localStorage.setItem(KEY, JSON.stringify(exams));
      if (focus) localStorage.setItem(FKEY, focus); else localStorage.removeItem(FKEY);
    } catch (e) {}
  }

  function upcoming(exams) {
    return exams.filter(function (e) { return left(e) >= 0; })
                .sort(function (x, y) { return parse(x.date) - parse(y.date); });
  }
  function cur(exams, focus) {
    var u = upcoming(exams); if (!u.length) return null;
    return u.filter(function (e) { return e.id === focus; })[0] || u[0];
  }
  /* 오늘부터 공부할 날 수 (시험 전날까지 모두 공부하는 날 · 복습일 없음) */
  function studyDays(ex) { return Math.max(left(ex), 1); }
  /* 범위 없이 만든 시험: 하루에 공부하면 도장 1개 */
  function free(ex) { return !(ex.total > 0); }
  function goal(ex) {
    if (free(ex)) return 1;
    if (ex.subs) return subGoals(ex).reduce(function (a, b) { return a + b; }, 0);
    var r = ex.log[ymd(today())], before = ex.done - (r ? r.a : 0);
    return Math.ceil(Math.max(ex.total - before, 0) / studyDays(ex));
  }
  /* ---------- 과목이 여러 개인 시험 (ex.subs = [{ n: '국어', s: 32, total: 49, done: 0 }]) ---------- */
  /* 오늘 과목마다 한 양 */
  function subToday(ex) { var r = ex.log[ymd(today())]; return ex.subs.map(function (x, i) { return r && r.s ? (r.s[i] || 0) : 0; }); }
  /* 오늘 과목마다 할 양 */
  function subGoals(ex) {
    var td = subToday(ex), S = studyDays(ex);
    return ex.subs.map(function (x, i) { return Math.ceil(Math.max(x.total - (x.done - td[i]), 0) / S); });
  }
  /* 과목 하나에 v만큼 공부: 오늘 기록은 '과목마다 할 양까지만' 세서 모두 채워야 도장 */
  function addSub(ex, i, v) {
    var k = ymd(today()), gs = subGoals(ex), r = ex.log[k] || (ex.log[k] = { a: 0, g: 0 });
    r.s = r.s || ex.subs.map(function () { return 0; });
    var x = ex.subs[i]; v = Math.min(v, x.total - x.done); if (v <= 0) return;
    r.s[i] += v; x.done += v;
    r.gs = gs; r.g = gs.reduce(function (a, b) { return a + b; }, 0);
    r.a = gs.reduce(function (a, g, j) { return a + Math.min(r.s[j], g); }, 0);
    ex.done = ex.subs.reduce(function (a, y) { return a + y.done; }, 0);
  }
  /* 새 범위가 일찍 끝나서 할 게 없는 날: 앞에서 한 범위를 나눠서 다시 보게 해요
     (마지막 날은 전체 훑어보기) · fill: true 로 표시 */
  function fillReview(ex, out) {
    var idx = []; out.forEach(function (p, j) { if (p.kind === 'study' && !p.free && !p.amount) idx.push(j); });
    if (!idx.length) return;
    var M = idx.length >= 3 ? idx.length - 1 : idx.length;
    function piece(s, tot, r) {
      var c = Math.max(Math.ceil(tot / M), 1), a = (r * c) % tot;
      return { from: s + a, to: s + Math.min(a + c, tot) - 1 };
    }
    idx.forEach(function (j, r) {
      var p = { date: out[j].date, kind: 'review', fill: true, amount: 0 };
      if (r < M) {
        if (ex.subs) p.parts = ex.subs.map(function (x, i) { var q = piece(x.s || 1, x.total, r); return { n: x.n, i: i, from: q.from, to: q.to, amount: q.to - q.from + 1 }; }).filter(function (q) { return ex.subs[q.i].total > 0; });
        else { var q = piece(ex.start || 1, ex.total, r); p.from = q.from; p.to = q.to; }
      }
      out[j] = p;
    });
  }
  /* 오늘부터 시험날까지 날짜별 계획: [{ date, kind: 'study'|'review'|'exam', from, to, amount }] */
  function schedule(ex) {
    var t = today(), L = left(ex), r = ex.log[ymd(t)];
    var pos = ex.done - (r ? r.a : 0), rest = Math.max(ex.total - pos, 0), S = studyDays(ex), out = [];
    if (free(ex)) {
      for (var j = 0; j < S && j < Math.max(L, 1); j++) out.push({ date: addDays(t, j), kind: 'study', free: true, from: 0, to: 0, amount: 0 });
      if (S < L) out.push({ date: addDays(t, L - 1), kind: 'review' });
      if (L >= 1) out.push({ date: addDays(t, L), kind: 'exam' }); else out[0].kind = 'exam';
      return out;
    }
    if (ex.subs) {
      /* 과목마다 따로 나눠서, 하루에 과목별 범위를 모아요 */
      var td = subToday(ex), sp = ex.subs.map(function (x, i) { return x.done - td[i]; }), cum = sp.reduce(function (a, b) { return a + b; }, 0);
      for (var d = 0; d < S && d < Math.max(L, 1); d++) {
        var parts = [], sum = 0;
        ex.subs.forEach(function (x, i) {
          var rs = Math.max(x.total - sp[i], 0), a = Math.ceil(rs / (S - d));
          if (a > 0) parts.push({ n: x.n, i: i, from: x.s + sp[i], to: x.s + sp[i] + a - 1, amount: a });
          sp[i] += a; sum += a;
        });
        cum += sum;
        out.push({ date: addDays(t, d), kind: 'study', parts: parts, amount: sum, cum: cum });
      }
    } else
    for (var i = 0; i < S && i < Math.max(L, 1); i++) {
      var amt = Math.ceil(rest / (S - i));
      var st0 = ex.start || 1;
      out.push({ date: addDays(t, i), kind: 'study', from: st0 + pos, to: st0 + pos + amt - 1, amount: amt, cum: pos + amt });
      pos += amt; rest -= amt;
    }
    if (L >= 1) fillReview(ex, out);
    if (S < L) out.push({ date: addDays(t, L - 1), kind: 'review' });
    if (L >= 1) out.push({ date: addDays(t, L), kind: 'exam' });
    else out[0].kind = out[0].amount ? 'study' : 'exam';
    return out;
  }
  function stampedOn(exams, k) {
    return exams.some(function (e) { var r = e.log[k]; return r && r.g > 0 && r.a >= r.g; });
  }
  /* 오늘(또는 어제)부터 거꾸로 이어진 도장 날 수 */
  function streak(exams) {
    var t = today(), n = 0, c = stampedOn(exams, ymd(t)) ? t : addDays(t, -1);
    while (stampedOn(exams, ymd(c))) { n++; c = addDays(c, -1); }
    return n;
  }
  /* 지금까지 가장 길게 이어진 도장 날 수 */
  function bestStreak(exams) {
    var days = {};
    exams.forEach(function (e) { Object.keys(e.log).forEach(function (k) { if (stampedOn(exams, k)) days[k] = 1; }); });
    var best = 0;
    Object.keys(days).forEach(function (k) {
      if (days[ymd(addDays(parse(k), -1))]) return;   /* 이어지는 줄의 첫날만 셈 */
      var n = 0, c = parse(k);
      while (days[ymd(c)]) { n++; c = addDays(c, 1); }
      if (n > best) best = n;
    });
    return best;
  }
  function stampSvg() {   /* 도장은 어디서나 같은 모양 · 같은 각도 */
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><g filter="url(#ink)" opacity=".95">' +
      '<circle cx="24" cy="24" r="20.5" fill="none" stroke="#ec3e29" stroke-width="2.6"/>' +
      '<circle cx="24" cy="24" r="16.8" fill="none" stroke="#ec3e29" stroke-width="1"/>' +
      '<path d="M15.4 24.5l5.8 5.8 11.5-12.5" fill="none" stroke="#ec3e29" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  }

  /* ---------- 사용자 유형 · 유형별 자주 보는 시험 ---------- */
  /* 아이콘: 색 네모 + 선 그림 */
  var TYPES = [
    { id: 'elem',  name: '초등학생', bg: '#fcebeb', fg: '#a32d2d', icon: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0v12H6z"/><path d="M9 14h6"/></svg>' },
    { id: 'mid',   name: '중학생',   bg: '#e6f1fb', fg: '#185fa5', icon: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13"/></svg>' },
    { id: 'high',  name: '고등학생', bg: '#eaf3de', fg: '#3b6d11', icon: '<svg viewBox="0 0 24 24"><path d="M4 19V5l8 4 8-4v14l-8 4z"/><path d="M12 9v14"/></svg>' },
    { id: 'univ',  name: '대학생',   bg: '#eeedfe', fg: '#534ab7', icon: '<svg viewBox="0 0 24 24"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/></svg>' },
    { id: 'lang',  name: '어학 시험', bg: '#e1f5ee', fg: '#0f6e56', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>' },
    { id: 'civil', name: '공무원',   bg: '#f1efe8', fg: '#5f5e5a', icon: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M3 10l9-6 9 6z"/></svg>' },
    { id: 'cert',  name: '자격증',   bg: '#faeeda', fg: '#854f0b', icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="5"/><path d="M9 13l-2 8 5-3 5 3-2-8"/></svg>' },
    { id: 'etc',   name: '그 밖에',   bg: '#fbeaf0', fg: '#993556', icon: '<svg viewBox="0 0 24 24"><path d="M15 4l5 5L9 20H4v-5z"/></svg>' }
  ];

  /* 이름 · 단위 · 보통 범위 (고르면 칸이 미리 채워져요, 바꿔도 돼요) */
  var PRESETS = {
    elem:  [['단원평가', '쪽', 40], ['받아쓰기', '회', 10], ['학기말 평가', '쪽', 120], ['수학 익힘책', '쪽', 60]],
    mid:   [['중간고사', '쪽', 150], ['기말고사', '쪽', 180], ['수행평가', '회', 3], ['영어 단어 시험', '회', 10]],
    high:  [['중간고사', '쪽', 180], ['기말고사', '쪽', 220], ['모의고사', '회', 10], ['수능', '쪽', 600], ['수행평가', '회', 3]],
    univ:  [['중간고사', '쪽', 200], ['기말고사', '쪽', 250], ['퀴즈', '문제', 50], ['편입 시험', '강', 60]],
    lang:  [['토익', '회', 20], ['토플', '회', 10], ['오픽', '강', 20], ['텝스', '회', 10], ['JLPT', '쪽', 300], ['HSK', '쪽', 300]],
    civil: [['9급 국가직', '강', 120], ['9급 지방직', '강', 120], ['경찰 공채', '강', 100], ['소방 공채', '강', 100], ['7급 공무원', '강', 150]],
    cert:  [['컴활 1급 필기', '쪽', 480], ['정보처리기사', '쪽', 800], ['한국사능력검정', '강', 40], ['운전면허 필기', '문제', 1000], ['전산회계', '쪽', 400]],
    etc:   [['시험', '쪽', 100], ['자격 시험', '쪽', 400], ['면접 준비', '회', 10]]
  };
  var UKEY = 'stamp-user';
  function getUser() { try { return JSON.parse(localStorage.getItem(UKEY) || 'null') || {}; } catch (e) { return {}; } }
  function setUser(u) { try { localStorage.setItem(UKEY, JSON.stringify(u)); } catch (e) {} }
  function typeOf(id) { return TYPES.filter(function (t) { return t.id === id; })[0] || null; }
  function presets(typeId) {
    if (PRESETS[typeId]) return PRESETS[typeId];
    /* 유형을 아직 안 골랐으면 중·고등학생이 많이 보는 시험 */
    return [['중간고사', '쪽', 180], ['기말고사', '쪽', 220], ['수행평가', '회', 3], ['모의고사', '회', 10], ['단원평가', '쪽', 40], ['영어 단어 시험', '회', 10]];
  }

  /* ---------- 기록 남기기 (홈 · 타이머가 같이 써요) ---------- */
  /* 공부한 양을 더하고, 오늘 분량을 막 채웠으면 justDone = true */
  function addStudy(ex, v) {
    var k = ymd(today()), g = goal(ex);
    var r = ex.log[k] || (ex.log[k] = { a: 0, g: g });
    var was = g > 0 && r.a >= g;
    r.g = g; r.a += v;
    if (!free(ex)) ex.done = Math.min(ex.done + v, ex.total);
    return { justDone: !was && g > 0 && r.a >= g };
  }
  /* 공부 시간(분) — 시험별 · 날짜별 */
  function addMinutes(ex, mins) {
    ex.mins = ex.mins || {};
    var k = ymd(today());
    ex.mins[k] = (ex.mins[k] || 0) + mins;
  }
  /* 타이머 기록: [{ day: 'YYYY-MM-DD', time: 'HH:MM', exId, name, mins }] (날짜는 내 시간대 기준) */
  var SKEY = 'stamp-sessions';
  function sessions() { try { return JSON.parse(localStorage.getItem(SKEY) || '[]'); } catch (e) { return []; } }
  function addSession(s) {
    var list = sessions(); list.push(s);
    try { localStorage.setItem(SKEY, JSON.stringify(list.slice(-2000))); } catch (e) {}
  }
  function minsOn(k) {
    return sessions().filter(function (s) { return s.day === k; }).reduce(function (t, s) { return t + s.mins; }, 0);
  }
  function hm(m) { m = Math.round(m); var h = Math.floor(m / 60), r = m % 60; return h ? h + '시간' + (r ? ' ' + r + '분' : '') : r + '분'; }

  window.EX = {
    addStudy: addStudy, addMinutes: addMinutes, sessions: sessions, addSession: addSession, minsOn: minsOn, hm: hm,
    uOf: function (ex, i) { return (ex.subs && ex.subs[i] && ex.subs[i].u) || ex.unit; },   /* 과목·인강·문제집마다 단위가 다를 수 있어요 */
    mixed: function (ex) { return !!(ex.subs && ex.subs.some(function (x) { return (x.u || ex.unit) !== ex.unit; })); },
    DAY: DAY, WD: WD, today: today, addDays: addDays, ymd: ymd, parse: parse, left: left, num: num, fmt: fmt, monday: monday,
    load: load, hasSaved: hasSaved, save: save, getFocus: getFocus, upcoming: upcoming, cur: cur, goal: goal, free: free,
    studyDays: studyDays, schedule: schedule, subGoals: subGoals, subToday: subToday, addSub: addSub,
    stampedOn: stampedOn, streak: streak, bestStreak: bestStreak, stampSvg: stampSvg,
    TYPES: TYPES, presets: presets, typeOf: typeOf, getUser: getUser, setUser: setUser
  };
})();
