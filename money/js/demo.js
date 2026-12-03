/* =============================================================
   로그인 전에는 예시 화면 (1.24등급 고2 '서연'이의 기록)
   · 로그인하지 않았으면 시험 · 공부 기록 · 점수 같은 값을 메모리 속 예시로 바꿔 보여 줘요
   · 예시 화면에서 고친 것은 저장되지 않아요 (새로 고치면 처음으로 돌아가요)
   · 원래 이 브라우저에 있던 기록은 건드리지 않아요
   ============================================================= */
(function () {
  var TOKEN = 'wolyeoyu-token', LOGIN = 'wolyeoyu-login';
  var P = Storage.prototype, g0 = P.getItem, s0 = P.setItem, r0 = P.removeItem;
  function has(st, k) { try { return !!g0.call(st, k); } catch (e) { return false; } }
  var loggedIn = has(localStorage, TOKEN) || has(sessionStorage, TOKEN) || has(localStorage, LOGIN) || has(sessionStorage, LOGIN);
  window.STAMP_DEMO = !loggedIn;
  if (loggedIn) return;

  /* ---------- 날짜 ---------- */
  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function add(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  var T = today();

  /* ---------- 시험 4개 ---------- */
  var subs = [
    { n: '국어', s: 1, total: 150, done: 0 },
    { n: '수학', s: 1, total: 160, done: 0 },
    { n: '영어', s: 1, total: 110, done: 0 },
    { n: '과학', s: 1, total: 140, done: 0 }
  ];
  var gs = [7, 8, 5, 7];
  var final = { id: 'd1', name: '고2 2학기 기말고사', date: ymd(add(T, 9)), total: 560, unit: '쪽', done: 0, subs: subs, log: {}, mins: {} };
  for (var i = 14; i >= 1; i--) {
    var k = ymd(add(T, -i)), s = gs.slice();
    if (i === 9) s = [7, 8, 3, 4]; /* 딱 하루 못 채운 날 */
    s.forEach(function (v, j) { subs[j].done += v; });
    final.log[k] = { s: s, gs: gs.slice(), g: 27, a: s.reduce(function (a, v, j) { return a + Math.min(v, gs[j]); }, 0) };
    final.mins[k] = 150 + (i * 37) % 90;
  }
  final.done = subs.reduce(function (a, x) { return a + x.done; }, 0);

  var mock = { id: 'd2', name: '12월 학력평가', date: ymd(add(T, 16)), total: 12, unit: '회', done: 0, log: {} };
  [7, 6, 5, 4, 3, 2, 1].forEach(function (b) { mock.log[ymd(add(T, -b))] = { a: 1, g: 1 }; mock.done++; });

  var word = { id: 'd3', name: '영어 단어 시험', date: ymd(add(T, 4)), total: 10, unit: '회', done: 0, log: {} };
  for (var w = 8; w >= 1; w--) { word.log[ymd(add(T, -w))] = { a: 1, g: 1 }; word.done++; }

  var hist = { id: 'd4', name: '한국사능력검정 심화', date: ymd(add(T, 38)), total: 40, unit: '강', done: 0, log: {} };
  [6, 5, 4, 3, 2, 1].forEach(function (b) { hist.log[ymd(add(T, -b))] = { a: 3, g: 3 }; hist.done += 3; });
  hist.done += 8;

  /* ---------- 타이머 기록 (최근 2주, 하루 2~4번) ---------- */
  var sessions = [], names = { d1: final.name, d2: mock.name, d3: word.name, d4: hist.name };
  var TIMES = ['07:10', '16:30', '19:00', '20:10', '21:20', '22:30'];
  for (var d = 60; d >= 0; d--) {
    if (d && d % 13 === 0) continue; /* 가끔 쉬는 날 */
    var day = ymd(add(T, -d)), n = d === 0 ? 1 : 2 + (d * 7) % 3, off = d % 2 ? 1 : 2;
    for (var j = 0; j < n; j++) {
      var ex = d > 14 || j < 2 ? 'd1' : (d % 2 ? 'd2' : 'd4');
      sessions.push({ day: day, time: d === 0 ? TIMES[0] : TIMES[off + j], exId: ex, name: names[ex], mins: j === 2 ? 40 : 50 });
    }
  }

  /* ---------- 점수 (1.24등급) ---------- */
  var SUB = ['국어', '수학', '영어', '한국사', '과학', '사회'], GOAL = [95, 95, 98, 95, 95, 95];
  var rows = [
    ['고1 1학기 중간고사', 620, [92, 89, 96, 94, 90, 93]],
    ['고1 1학기 기말고사', 560, [94, 91, 97, 96, 92, 94]],
    ['고1 2학기 중간고사', 430, [93, 94, 98, 95, 93, 95]],
    ['고1 2학기 기말고사', 370, [95, 92, 97, 98, 94, 96]],
    ['고2 1학기 중간고사', 220, [96, 95, 98, 97, 95, 96]],
    ['고2 1학기 기말고사', 160, [97, 94, 100, 98, 96, 97]],
    ['고2 2학기 중간고사', 60, [98, 97, 99, 100, 97, 98]]
  ];
  var scores = rows.map(function (r, i) {
    return { id: 'ds' + i, name: r[0], date: ymd(add(T, -r[1])),
             items: SUB.map(function (b, j) { return { sub: b, s: r[2][j], g: GOAL[j] }; }) };
  });

  var mem = {
    'stamp-exams': JSON.stringify([final, mock, word, hist]),
    'stamp-focus': 'd1',
    'stamp-sessions': JSON.stringify(sessions),
    'stamp-scores': JSON.stringify(scores),
    'stamp-user': JSON.stringify({ name: '서연', type: 'high' }),
    'stamp-avatar': null,
    'stamp-timer': null,
    'stamp-timer-state': null,
    'wolyeoyu-name': '서연',
    'wolyeoyu-mail': null
  };
  var LOUD = { 'stamp-exams': 1, 'stamp-scores': 1, 'stamp-sessions': 1, 'stamp-user': 1, 'stamp-avatar': 1, 'wolyeoyu-name': 1 };

  /* ---------- 저장소 바꿔치기 (localStorage 의 위 키만) ---------- */
  function mine(st, k) { return st === window.localStorage && Object.prototype.hasOwnProperty.call(mem, k); }
  P.getItem = function (k) { return mine(this, k) ? mem[k] : g0.call(this, k); };
  P.setItem = function (k, v) { if (!mine(this, k)) return s0.call(this, k, v); mem[k] = String(v); if (LOUD[k]) nudge(); };
  P.removeItem = function (k) { if (!mine(this, k)) return r0.call(this, k); mem[k] = null; if (LOUD[k]) nudge(); };

  /* ---------- 아래 안내 띠 ---------- */
  var touched = 0;
  ['pointerdown', 'keydown'].forEach(function (ev) { addEventListener(ev, function () { touched = Date.now(); }, true); });
  var css = '' +
    '.demo-bar{position:fixed;left:50%;bottom:20px;z-index:90;display:flex;align-items:center;gap:14px;max-width:calc(100% - 32px);' +
    'padding:8px 8px 8px 20px;border-radius:999px;background:#1d1b19;color:#fff;font:600 14px/1.4 Pretendard,sans-serif;' +
    'box-shadow:0 18px 40px -12px rgba(0,0,0,.45);transform:translateX(-50%);transition:transform .25s ease}' +
    '.demo-bar b{color:#ffb4a8;font-weight:800}' +
    '.demo-bar a{flex:none;padding:10px 16px;border-radius:999px;background:#f24631;color:#fff;font-weight:800;text-decoration:none;white-space:nowrap}' +
    '.demo-bar a:hover{background:#e03a26}' +
    '.demo-bar.nudge{animation:demo-nudge .5s ease}' +
    '@keyframes demo-nudge{30%{transform:translateX(-50%) translateY(-6px) scale(1.03)}}' +
    '.demo-bar .demo-tip{display:none}.demo-bar.tip .demo-msg{display:none}.demo-bar.tip .demo-tip{display:inline}' +
    '@media (min-width:821px){.demo-bar{left:calc(50% + 110px)}}' +
    '.demo-bar span{white-space:nowrap}.demo-short{display:none}' +
    '@media (max-width:600px){.demo-bar{left:12px;right:12px;bottom:12px;justify-content:space-between;gap:10px;max-width:none;padding-left:16px;font-size:13px;transform:none}' +
    '.demo-bar.nudge{animation:none}.demo-bar .demo-msg b{display:none}.demo-long{display:none}.demo-short{display:inline}.demo-bar a{padding:9px 14px}}' +
    'html.tm-zen .demo-bar{display:none}';
  function mount() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var bar = document.createElement('div'); bar.className = 'demo-bar'; bar.id = 'demoBar'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span class="demo-msg"><span class="demo-long">지금은 <b>1.24등급 서연</b>이의 예시 화면이에요</span><span class="demo-short">1.24등급 서연이의 예시 화면</span></span>' +
                    '<span class="demo-tip">예시라서 저장되지 않아요</span>' +
                    '<a href="./login.html"><span class="demo-long">로그인하고 내 기록 시작</span><span class="demo-short">로그인</span></a>';
    document.body.appendChild(bar);
  }
  var tipT = 0;
  function nudge() {
    if (Date.now() - touched > 2500) return; /* 사람이 누른 것만 */
    var bar = document.getElementById('demoBar'); if (!bar) return;
    bar.classList.remove('nudge'); void bar.offsetWidth; bar.classList.add('nudge', 'tip');
    clearTimeout(tipT); tipT = setTimeout(function () { bar.classList.remove('tip'); }, 2600);
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
