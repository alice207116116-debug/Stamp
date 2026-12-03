/* =============================================================
   누가 보느냐에 따라 화면 바꾸기 (고정픽처럼)
   · 주인 브라우저  : 1.24등급 고2 학생의 연습용 기록을 보여 줘요 (메모리 속, 저장 안 함)
                      주소 끝에 ?owner=1 을 붙여 한 번 열면 켜지고, ?owner=0 이면 꺼져요
   · 로그인한 사람  : 자기 기록 그대로
   · 로그인 안 한 사람: 홈만 빈 화면 + "로그인하면 시험을 등록할 수 있어요", 다른 페이지는 로그인으로 보내요
   · 원래 이 브라우저에 있던 기록은 건드리지 않아요
   ============================================================= */
(function () {
  var TOKEN = 'wolyeoyu-token', LOGIN = 'wolyeoyu-login', OWNER = 'stamp-owner';
  var P = Storage.prototype, g0 = P.getItem, s0 = P.setItem, r0 = P.removeItem;
  function has(st, k) { try { return !!g0.call(st, k); } catch (e) { return false; } }
  try {
    var q = new URLSearchParams(location.search).get('owner');
    if (q === '1') s0.call(localStorage, OWNER, '1');
    if (q === '0') r0.call(localStorage, OWNER);
  } catch (e) {}
  var owner = has(localStorage, OWNER);
  var loggedIn = has(localStorage, TOKEN) || has(sessionStorage, TOKEN) || has(localStorage, LOGIN) || has(sessionStorage, LOGIN);
  var mode = owner ? 'owner' : loggedIn ? 'me' : 'guest';
  window.STAMP_MODE = mode;
  if (mode === 'me') return;

  /* 로그인 안 했으면 홈 말고는 로그인 페이지로 */
  var page = location.pathname.split('/').pop() || 'home.html';
  if (mode === 'guest' && page !== 'home.html' && page !== 'index.html') { location.replace('./login.html'); return; }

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
    var k = ymd(add(T, -i));
    /* 날마다 조금씩 다른 분량 (-3 ~ +3쪽) */
    var dg = gs.map(function (v, j) { return Math.max(2, v + ((i * 5 + j * 3) % 7) - 3); }), s = dg.slice();
    if (i === 9) s = [dg[0], dg[1], 3, 4]; /* 딱 하루 못 채운 날 */
    s.forEach(function (v, j) { subs[j].done += v; });
    final.log[k] = { s: s, gs: dg, g: dg.reduce(function (a, v) { return a + v; }, 0), a: s.reduce(function (a, v, j) { return a + Math.min(v, dg[j]); }, 0) };
    final.mins[k] = 150 + (i * 37) % 90;
  }
  final.done = subs.reduce(function (a, x) { return a + x.done; }, 0);

  var mock = { id: 'd2', name: '12월 학력평가', date: ymd(add(T, 16)), total: 12, unit: '회', done: 0, log: {} };
  [7, 6, 5, 4, 3, 2, 1].forEach(function (b) { var n = [1, 2, 1, 1, 2, 1, 2][b - 1]; mock.log[ymd(add(T, -b))] = { a: n, g: n }; mock.done += n; });

  var word = { id: 'd3', name: '영어 단어 시험', date: ymd(add(T, 4)), total: 10, unit: '회', done: 0, log: {} };
  [6, 5, 4, 3, 2, 1].forEach(function (b) { var n = [1, 2, 1, 2, 1, 1][b - 1]; word.log[ymd(add(T, -b))] = { a: n, g: n }; word.done += n; });

  var hist = { id: 'd4', name: '한국사능력검정 심화', date: ymd(add(T, 38)), total: 40, unit: '강', done: 0, log: {} };
  [6, 5, 4, 3, 2, 1].forEach(function (b) { var n = [2, 4, 3, 2, 4, 3][b - 1]; hist.log[ymd(add(T, -b))] = { a: n, g: n }; hist.done += n; });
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
    'stamp-user': JSON.stringify({ name: '사용자', type: 'high' }),
    'stamp-avatar': null,
    'stamp-timer': null,
    'stamp-timer-state': null,
    'wolyeoyu-name': '사용자',
    'wolyeoyu-mail': null
  };
  if (mode === 'guest') {
    mem = { 'stamp-exams': '[]', 'stamp-focus': null, 'stamp-sessions': '[]', 'stamp-scores': '[]', 'stamp-user': '{}',
            'stamp-avatar': null, 'stamp-timer': null, 'stamp-timer-state': null, 'wolyeoyu-name': null, 'wolyeoyu-mail': null };
  }
  var LOUD = { 'stamp-exams': 1, 'stamp-scores': 1, 'stamp-sessions': 1, 'stamp-user': 1, 'stamp-avatar': 1, 'wolyeoyu-name': 1 };

  /* ---------- 저장소 바꿔치기 (localStorage 의 위 키만) ---------- */
  function mine(st, k) { return st === window.localStorage && Object.prototype.hasOwnProperty.call(mem, k); }
  P.getItem = function (k) { return mine(this, k) ? mem[k] : g0.call(this, k); };
  P.setItem = function (k, v) { if (!mine(this, k)) return s0.call(this, k, v); mem[k] = String(v); if (LOUD[k]) nudge(); };
  P.removeItem = function (k) { if (!mine(this, k)) return r0.call(this, k); mem[k] = null; if (LOUD[k]) nudge(); };

  /* ---------- 로그인 안 한 사람: 홈 위에 안내 · 시험 추가는 로그인으로 ---------- */
  function toLogin() { location.href = './login.html'; }
  var touched = 0;
  ['pointerdown', 'keydown'].forEach(function (ev) { addEventListener(ev, function () { touched = Date.now(); }, true); });
  function nudge() { if (mode === 'guest' && Date.now() - touched < 2500) toLogin(); } /* 사람이 저장하려 할 때만 */
  if (mode !== 'guest') return;
  if (location.hash === '#add') history.replaceState(null, '', location.pathname);
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('a, button');
    if (!el) return;
    var href = el.getAttribute('href') || '';
    if (el.id === 'bdFirst' || href.indexOf('#add') >= 0 || /시험 추가/.test(el.textContent)) {
      e.preventDefault(); e.stopImmediatePropagation(); toLogin();
    }
  }, true);
  var css = '' +
    '.guest-login{display:inline-flex;align-items:center;gap:14px;margin-top:14px;padding:6px 6px 6px 18px;border-radius:999px;background:#fff1ee}' +
    '.guest-login span{font-size:15px;font-weight:600;color:#8a2a1c}' +
    '.guest-login a{display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;background:#f24631;color:#fff;font-size:14px;font-weight:700;text-decoration:none}' +
    '.guest-login a:hover{background:#e03a26}' +
    '@media (max-width:600px){.guest-login{gap:10px;padding-left:14px}.guest-login span{font-size:13.5px}}';
  function mount() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var h = document.getElementById('bdTitle'); if (!h) return;
    var box = document.createElement('div'); box.className = 'guest-login';
    box.innerHTML = '<span>로그인하면 시험을 등록할 수 있어요</span><a href="./login.html">로그인</a>';
    h.parentNode.insertBefore(box, h.nextSibling);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
