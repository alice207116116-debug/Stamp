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
  if (mode === 'me') return;   /* 로그인한 사람의 기록은 sync.js 가 서버와 맞춰요 */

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
