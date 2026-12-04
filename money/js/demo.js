/* =============================================================
   누가 보느냐에 따라 화면 바꾸기 (고정픽처럼)
   · 로그인한 사람  : 자기 기록 그대로
   · 로그인 안 한 사람: 홈만 빈 화면 + "로그인하면 시험을 등록할 수 있어요", 다른 페이지는 로그인으로 보내요
   · 원래 이 브라우저에 있던 기록은 건드리지 않아요
   ============================================================= */
(function () {
  var TOKEN = 'wolyeoyu-token', LOGIN = 'wolyeoyu-login';
  var P = Storage.prototype, g0 = P.getItem, s0 = P.setItem, r0 = P.removeItem;
  function has(st, k) { try { return !!g0.call(st, k); } catch (e) { return false; } }
  try { r0.call(localStorage, 'stamp-owner'); } catch (e) {}  /* 예전 연습용(주인) 화면 표시는 이제 안 써요 */
  var loggedIn = has(localStorage, TOKEN) || has(sessionStorage, TOKEN) || has(localStorage, LOGIN) || has(sessionStorage, LOGIN);
  var mode = loggedIn ? 'me' : 'guest';
  window.STAMP_MODE = mode;
  if (mode === 'me') { testFill(); return; }

  /* ---------- 테스트 계정: 공부 기록이 날마다 저절로 쌓이고, 타이머도 저절로 돌아가요 ---------- */
  function testFill() {
    var TEST = 'stamp.test.ca0a7f@example.com';
    var mail = ''; try { mail = (g0.call(localStorage, 'wolyeoyu-mail') || g0.call(sessionStorage, 'wolyeoyu-mail') || '').toLowerCase(); } catch (e) {}
    if (!mail) try {   /* 이메일 표시가 지워졌어도 로그인 토큰 안의 이메일로 알아봐요 */
      var tk = g0.call(localStorage, TOKEN) || g0.call(sessionStorage, TOKEN) || '';
      var pl = JSON.parse(decodeURIComponent(escape(atob(tk.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
      mail = String(pl.email || '').toLowerCase();
    } catch (e) {}
    if (mail !== TEST) return;
    function pad(n) { return ('0' + n).slice(-2); }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function rnd(seed) { var x = 2166136261; for (var i = 0; i < seed.length; i++) x = Math.imul(x ^ seed.charCodeAt(i), 16777619) >>> 0; return function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    var list = [], exams = [];
    try { list = JSON.parse(g0.call(localStorage, 'stamp-sessions') || '[]'); } catch (e) {}
    try { exams = JSON.parse(g0.call(localStorage, 'stamp-exams') || '[]'); } catch (e) {}
    var have = {}; list.forEach(function (x) { have[x.day + ' ' + x.time] = 1; });
    var now = new Date(), nowHm = pad(now.getHours()) + ':' + pad(now.getMinutes()), today = ymd(now), added = 0;
    for (var back = 180; back >= 0; back--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back), k = ymd(d), r = rnd(k);
      if (r() < 0.15) continue;                                   /* 가끔 쉬는 날 */
      var n = 2 + Math.floor(r() * 4), h = 8 + Math.floor(r() * 4);
      for (var i = 0; i < n && h < 24; i++) {
        var mins = 25 + Math.floor(r() * 8) * 5, time = pad(h) + ':' + pad(Math.floor(r() * 4) * 15);
        h += 1 + Math.floor(r() * 3);
        if (k === today && time > nowHm) break;
        if (have[k + ' ' + time]) continue;
        var ex = exams.length ? exams[Math.floor(r() * exams.length)] : null;
        list.push({ day: k, time: time, exId: ex ? ex.id : null, name: ex ? ex.name : '집중 공부', mins: mins, away: 0, leaves: 0 });
        added++;
      }
    }
    if (added) {
      list.sort(function (a, b) { return (a.day + a.time) < (b.day + b.time) ? -1 : 1; });
      try { s0.call(localStorage, 'stamp-sessions', JSON.stringify(list.slice(-2000))); } catch (e) {}
    }
    /* 타이머: 멈춰 있으면 집중을 저절로 시작 (남은 시간이 있으면 거기서부터) */
    try {
      var st = JSON.parse(g0.call(localStorage, 'stamp-timer-state') || 'null') || { mode: 'focus', count: 0, exId: null };
      if (!st.running) {
        var pref = JSON.parse(g0.call(localStorage, 'stamp-timer') || '{}'), f = (+pref.focus || 50) * 60000;
        var rest = (st.mode === 'focus' && +st.left > 0 && +st.left < f) ? +st.left : f;   /* 하던 게 있으면 남은 시간부터 이어서 */
        st.mode = 'focus'; st.running = true; st.left = rest; st.endAt = Date.now() + rest; st.seenAt = Date.now(); st.keepFocus = 0;
        s0.call(localStorage, 'stamp-timer-state', JSON.stringify(st));
      }
    } catch (e) {}
  }

  /* 로그인 안 했으면 홈 말고는 로그인 페이지로 */
  var page = location.pathname.split('/').pop() || 'home.html';
  if (page !== 'home.html' && page !== 'index.html') { location.replace('./login.html'); return; }

  /* ---------- 로그인 안 한 사람: 빈 기록 ---------- */
  var mem = { 'stamp-exams': '[]', 'stamp-focus': null, 'stamp-sessions': '[]', 'stamp-scores': '[]', 'stamp-user': '{}',
              'stamp-avatar': null, 'wolyeoyu-name': null, 'wolyeoyu-mail': null };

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
