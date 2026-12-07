/* =============================================================
   계정별 기록 저장 (시험 · 공부 기록 · 점수 · 설정)
   · 로그인하고 처음 연 페이지에서 서버에 있는 내 기록을 불러와요
   · 기록이 바뀌면 바로 서버에 올려요 → 다른 기기, 로그아웃 뒤 다시 로그인해도 그대로
   · 로그아웃하면 이 브라우저에 남은 기록을 지워요 (다음 사람이 못 보게)
   · demo.js 바로 다음, 페이지의 다른 스크립트보다 먼저 불러요
   ============================================================= */
(function () {
  if (window.STAMP_MODE !== 'me') return;
  var TOKEN = 'wolyeoyu-token', REFRESH = 'wolyeoyu-refresh', FOR = 'stamp-sync-for';
  var KEYS = ['stamp-exams', 'stamp-focus', 'stamp-sessions', 'stamp-scores', 'stamp-user', 'stamp-avatar', 'stamp-timer', 'wolyeoyu-name'];
  var P = Storage.prototype, g0 = P.getItem, s0 = P.setItem, r0 = P.removeItem;
  var L = window.localStorage, S = window.sessionStorage;
  function get(st, k) { try { return g0.call(st, k); } catch (e) { return null; } }
  function token() { return get(L, TOKEN) || get(S, TOKEN); }
  function who(t) {
    try { return JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))).sub || ''; }
    catch (e) { return ''; }
  }
  function clearLocal() { KEYS.forEach(function (k) { try { r0.call(L, k); } catch (e) {} }); try { r0.call(L, FOR); r0.call(L, 'stamp-sync-at'); r0.call(L, 'stamp-timer-state'); } catch (e) {} }

  /* 토큰이 끝났으면 새로 받아 와요 (페이지를 그리기 전이라 기다렸다가 받아요) */
  function xhr(method, path, body, tk) {
    var x = new XMLHttpRequest();
    x.open(method, '/api' + path, false);
    x.setRequestHeader('Content-Type', 'application/json');
    if (tk) x.setRequestHeader('Authorization', 'Bearer ' + tk);
    try { x.send(body ? JSON.stringify(body) : null); } catch (e) { return { status: 0 }; }
    var d = null; try { d = JSON.parse(x.responseText); } catch (e) {}
    return { status: x.status, data: d };
  }
  function refreshNow() {
    var rt = get(L, REFRESH) || get(S, REFRESH);
    if (!rt) return null;
    var r = xhr('POST', '/auth/refresh', { refresh_token: rt });
    if (r.status !== 200 || !r.data || !r.data.access_token) return null;
    var st = get(L, TOKEN) ? L : S;
    try { s0.call(st, TOKEN, r.data.access_token); if (r.data.refresh_token) s0.call(st, REFRESH, r.data.refresh_token); } catch (e) {}
    return r.data.access_token;
  }

  /* ---------- 1. 불러오기: 페이지를 열 때마다 서버에 새 기록이 있는지 확인해요 ----------
     (바뀐 게 없으면 서버가 짧게 "그대로"라고만 답해요) */
  var AT = 'stamp-sync-at';
  var tk = token(), me = who(tk), acct = {};
  try { acct = JSON.parse(get(S, 'stamp-acct') || '{}'); } catch (e) {}
  if (tk && me) {
    var first = get(L, FOR) !== me, at = get(L, AT);
    var path = '/store' + (!first && at ? '?since=' + encodeURIComponent(at) : '');
    var res = xhr('GET', path, null, tk);
    if (res.status === 401) { tk = refreshNow(); res = tk ? xhr('GET', path, null, tk) : res; }
    /* 로그인이 끝났는데 새로 받지도 못하면: 저장이 안 되니 그대로 두지 않고 다시 로그인하게 해요 */
    if (res.status === 401) {
      [L, S].forEach(function (st) { [TOKEN, REFRESH, 'wolyeoyu-login'].forEach(function (k) { try { r0.call(st, k); } catch (e) {} }); });
      clearLocal(); try { r0.call(S, 'stamp-acct'); } catch (e) {}
      location.replace('./login.html?expired=1');
      return;
    }
    if (res.status === 200 && res.data && res.data.fresh) {
      acct = { id: me, setup: !!res.data.setup_done, test: !!res.data.is_test };
    } else if (res.status === 200 && res.data) {
      if (res.data.data) {
        /* 서버에 기록이 있으면 그걸로 */
        KEYS.forEach(function (k) {
          var v = res.data.data[k];
          try { if (typeof v === 'string') s0.call(L, k, v); else if (v === null) r0.call(L, k); } catch (e) {}   /* 서버에 없는 키는 그대로 둬요 */
        });
      } else {
        /* 새 계정: 이 브라우저에 남아 있던 기록은 쓰지 않고 빈 기록으로 시작해요 */
        var nm = get(L, 'wolyeoyu-name');   /* 로그인할 때 적어 둔 이름은 남겨요 */
        clearLocal();
        var up = {}; KEYS.forEach(function (k) { up[k] = null; });
        if (nm) { try { s0.call(L, 'wolyeoyu-name', nm); } catch (e) {} up['wolyeoyu-name'] = nm; }
        var pr = xhr('PUT', '/store', { data: up }, tk);
        if (pr.data && pr.data.updated_at) res.data.updated_at = pr.data.updated_at;
      }
      try { s0.call(L, FOR, me); if (res.data.updated_at) s0.call(L, AT, res.data.updated_at); } catch (e) {}
      acct = { id: me, setup: !!res.data.setup_done, test: !!res.data.is_test };
    }
    try { s0.call(S, 'stamp-acct', JSON.stringify(acct)); } catch (e) {}
  }
  window.STAMP_ACCT = acct;

  /* ---------- 2. 올리기: 바뀐 키만 모아서 ---------- */
  var dirty = {}, timer = null;
  function flush(leaving) {
    clearTimeout(timer); timer = null;
    var keys = Object.keys(dirty); if (!keys.length) return;
    var data = {}; keys.forEach(function (k) { data[k] = get(L, k); }); dirty = {};
    var body = JSON.stringify({ data: data }), t = token(); if (!t) return;
    var opt = { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: body };
    if (leaving && body.length < 60000) opt.keepalive = true;
    function saved(r) {
      if (r && r.ok) r.json().then(function (d) { if (d.updated_at) try { s0.call(L, AT, d.updated_at); } catch (e) {} }).catch(function () {});
      return r;
    }
    fetch('/api/store', opt).then(function (r) {
      if (r.status === 401 && window.WY && WY.refresh) return WY.refresh().then(function (nt) {
        opt.headers.Authorization = 'Bearer ' + nt; return fetch('/api/store', opt).then(saved);
      });
      return saved(r);
    }).catch(function () { keys.forEach(function (k) { dirty[k] = 1; }); });
  }
  function mark(k) { dirty[k] = 1; clearTimeout(timer); timer = setTimeout(flush, 400); }
  var mine = {}; KEYS.forEach(function (k) { mine[k] = 1; });
  var sPrev = P.setItem, rPrev = P.removeItem;   /* demo.js 가 바꿔 둔 것 위에 얹어요 */
  P.setItem = function (k, v) {
    var out = sPrev.call(this, k, v);
    if (this === L && mine[k]) mark(k);
    return out;
  };
  P.removeItem = function (k) {
    var out = rPrev.call(this, k);
    if (this === L && mine[k]) mark(k);
    if (k === TOKEN && !get(L, TOKEN) && !get(S, TOKEN)) { flush(true); dirty = {}; clearLocal(); try { r0.call(S, 'stamp-acct'); } catch (e) {} }
    return out;
  };
  /* 테스트 계정: 유형을 바꾸면 서버가 그 유형 기록으로 바꿔 줘요 → 바로 받아서 이 브라우저에 넣어요 */
  window.STAMP_RELOAD = function () {
    if (!acct.test) return false;
    clearTimeout(timer); timer = null;
    var keys = Object.keys(dirty), data = {}; keys.forEach(function (k) { data[k] = get(L, k); }); dirty = {};
    var t = token(); if (!t) return false;
    if (keys.length) { var pr = xhr('PUT', '/store', { data: data }, t); if (pr.status === 401 && (t = refreshNow())) pr = xhr('PUT', '/store', { data: data }, t); }   /* 바꾼 유형부터 먼저 올려요 */
    var r = xhr('GET', '/store', null, t);
    if (r.status !== 200 || !r.data || !r.data.data) return false;
    KEYS.forEach(function (k) {
      var v = r.data.data[k];
      try { if (typeof v === 'string') s0.call(L, k, v); else if (v === null) r0.call(L, k); } catch (e) {}
    });
    try {
      if (r.data.updated_at) s0.call(L, AT, r.data.updated_at);
      var st = JSON.parse(get(L, 'stamp-timer-state') || 'null');   /* 타이머가 고른 시험은 다른 유형 시험이라 풀어요 */
      if (st && st.exId) { st.exId = null; s0.call(L, 'stamp-timer-state', JSON.stringify(st)); }
    } catch (e) {}
    return true;
  };
  addEventListener('pagehide', function () { flush(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });

  /* ---------- 3. 테스트 계정: 타이머가 멈춰 있으면 집중을 저절로 시작 ---------- */
  if (acct.test) {
    try {
      var st = JSON.parse(get(L, 'stamp-timer-state') || 'null') || { mode: 'focus', count: 0, exId: null };
      if (!st.running) {
        var pref = JSON.parse(get(L, 'stamp-timer') || '{}'), f = (+pref.focus || 50) * 60000;
        var rest = (st.mode === 'focus' && +st.left > 0 && +st.left < f) ? +st.left : f;   /* 하던 게 있으면 남은 시간부터 */
        st.mode = 'focus'; st.running = true; st.left = rest; st.endAt = Date.now() + rest; st.seenAt = Date.now(); st.keepFocus = 0;
        if (st.up) st.upStart = Date.now();   /* 스톱워치면 하던 시간에서 이어서 올라가요 */
        s0.call(L, 'stamp-timer-state', JSON.stringify(st));
      }
    } catch (e) {}
  }
})();
