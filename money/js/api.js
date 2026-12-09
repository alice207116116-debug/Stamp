/* =============================================================
   도장깨기 API 클라이언트  (모든 페이지에서 window.WY 로 사용해요)

   사용 예)
     WY.post('/auth/login', { email, password })   → /api/auth/login
     WY.get('/profile')                            → /api/profile
     WY.del('/transactions/' + id)

   · 같은 오리진(Express가 money 폴더를 서빙)이면 BASE 는 공백이에요
   · vite 등 다른 포트에서 열 때는 <script>window.WY_API_BASE='http://localhost:4000'</script>
     를 api.js 보다 위에 넣으면 됩니다
   ============================================================= */
(function () {
  var TOKEN_KEY = 'wolyeoyu-token';
  var REFRESH_KEY = 'wolyeoyu-refresh';
  var BASE = (typeof window !== 'undefined' && window.WY_API_BASE) || '';

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    } catch (e) {
      return null;
    }
  }

  function setToken(token, keep) {
    try {
      var store = keep === false ? sessionStorage : localStorage;
      var other = keep === false ? localStorage : sessionStorage;
      store.setItem(TOKEN_KEY, token);
      other.removeItem(TOKEN_KEY);
    } catch (e) { /* 사파리 프라이빗 모드 등 */ }
  }

  /* 1시간마다 로그인 토큰을 새로 받는 데 쓰는 값 (토큰과 같은 곳에 둬요) */
  function setRefresh(rt) {
    if (!rt) return;
    try {
      var store = localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage;
      store.setItem(REFRESH_KEY, rt);
    } catch (e) {}
  }
  function getRefresh() {
    try { return localStorage.getItem(REFRESH_KEY) || sessionStorage.getItem(REFRESH_KEY); } catch (e) { return null; }
  }
  var refreshing = null;
  function refresh() {
    var rt = getRefresh();
    if (!rt) return Promise.reject(new Error('no refresh'));
    if (refreshing) return refreshing;
    refreshing = fetch(BASE + '/api/auth/refresh', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: rt })
    }).then(function (res) {
      return res.json().then(function (d) {
        if (!res.ok || !d.access_token) throw new Error('refresh failed');
        var keep = !!localStorage.getItem(TOKEN_KEY);
        setToken(d.access_token, keep); setRefresh(d.refresh_token);
        return d.access_token;
      });
    });
    refreshing.then(function () { refreshing = null; }, function () { refreshing = null; });
    return refreshing;
  }

  function clearToken() {
    try {
      [localStorage, sessionStorage].forEach(function (s) {
        s.removeItem(TOKEN_KEY);
        s.removeItem(REFRESH_KEY);
      });
    } catch (e) {}
  }

  function request(path, options, retried) {
    options = options || {};
    var headers = { 'Content-Type': 'application/json' };
    var token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    return fetch(BASE + '/api' + path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (e) {}
        if (res.status === 401 && !retried && getRefresh() && path.indexOf('/auth/') !== 0) {
          return refresh().then(function () { return request(path, options, true); });
        }
        if (!res.ok) {
          var err = new Error(data.error || ('요청에 실패했어요 (' + res.status + ')'));
          err.status = res.status;
          err.code = data.code;
          /* 만 14세 확인을 안 한 계정이 앱 화면에 오면 로그인으로 돌려보내요 */
          if (data.code === 'age_check' && !/login\.html$/.test(location.pathname)) {
            clearToken();
            try { localStorage.removeItem('wolyeoyu-login'); sessionStorage.removeItem('wolyeoyu-login'); } catch (e) {}
            location.replace('./login.html?age=1');
          }
          throw err;
        }
        return data;
      });
    });
  }

  window.WY = {
    get: function (path) { return request(path); },
    post: function (path, body) { return request(path, { method: 'POST', body: body }); },
    put: function (path, body) { return request(path, { method: 'PUT', body: body }); },
    patch: function (path, body) { return request(path, { method: 'PATCH', body: body }); },
    del: function (path) { return request(path, { method: 'DELETE' }); },
    token: getToken,
    setToken: setToken,
    setRefresh: setRefresh,
    refresh: refresh,
    clearToken: clearToken,
    loggedIn: function () { return !!getToken(); },
    /* 로그인 유지 정보를 페이지 공통 키에 맞춰 정리 (로그아웃할 때) */
    signOut: function () {
      clearToken();
      try {
        ['wolyeoyu-login', 'wolyeoyu-name', 'wolyeoyu-mail', 'wolyeoyu-setup'].forEach(function (k) {
          localStorage.removeItem(k);
          sessionStorage.removeItem(k);
        });
      } catch (e) {}
    }
  };
})();
