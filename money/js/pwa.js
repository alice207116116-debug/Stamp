/* =============================================================
   앱처럼 쓰기: 홈 화면에 추가 + 알림 받기
   · STAMP_APP.canInstall() / install()  : 안드로이드·PC 크롬 설치 창
   · STAMP_APP.isIOS() / installed()      : 아이폰은 공유 → 홈 화면에 추가로 안내
   · STAMP_APP.push(on)                   : 알림 받기 켜기/끄기 → Promise<'ok'|'denied'|'ios'|'unsupported'|'off'>
   ============================================================= */
(function () {
  var deferred = null, reg = null;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(function (r) { reg = r; }).catch(function () {});
  }
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; document.dispatchEvent(new Event('stamp-install')); });
  addEventListener('appinstalled', function () { deferred = null; document.dispatchEvent(new Event('stamp-install')); });

  function installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function token() { return localStorage.getItem('wolyeoyu-token') || sessionStorage.getItem('wolyeoyu-token'); }
  function api(path, body) {
    if (window.WY) return body ? WY.post('/push' + path, body) : WY.get('/push' + path);   /* 로그인이 끝났으면 새로 고쳐서 보내요 */
    return fetch('/api/push' + path, {
      method: body ? 'POST' : 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, token() ? { Authorization: 'Bearer ' + token() } : {}),
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) { if (!r.ok) throw new Error('push ' + r.status); return r.json(); });
  }
  function b64(s) {
    var p = '='.repeat((4 - s.length % 4) % 4), raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function ready() { return reg ? Promise.resolve(reg) : navigator.serviceWorker.ready; }

  function push(on) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      return Promise.resolve(isIOS() && !installed() ? 'ios' : 'unsupported');
    }
    if (!on) {
      return ready().then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) {
        if (!s) return 'off';
        return api('/unsubscribe', { endpoint: s.endpoint }).catch(function () {}).then(function () { return s.unsubscribe(); }).then(function () { return 'off'; });
      });
    }
    return Notification.requestPermission().then(function (p) {
      if (p !== 'granted') return 'denied';
      return Promise.all([ready(), api('/key')]).then(function (a) {
        var r = a[0], key = a[1].key;
        if (!key) return 'unsupported';
        return r.pushManager.getSubscription().then(function (s) {
          return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
        }).then(function (s) { return api('/subscribe', { sub: s.toJSON() }); }).then(function () { return 'ok'; });
      });
    });
  }

  window.STAMP_APP = {
    installed: installed, isIOS: isIOS, push: push,
    canInstall: function () { return !!deferred; },
    install: function () {
      if (!deferred) return Promise.resolve(false);
      var d = deferred; deferred = null; d.prompt();
      return d.userChoice.then(function (c) { document.dispatchEvent(new Event('stamp-install')); return c.outcome === 'accepted'; });
    },
  };
})();
