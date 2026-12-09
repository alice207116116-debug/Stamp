/* =============================================================
   화면 모드 (라이트 · 다크 · 자동)
   · <head> 안에서 가장 먼저 불러야 화면이 깜빡이지 않아요
   · 다크 모드는 페이지 색을 통째로 뒤집고(invert) 색조를 되돌려서
     빨강 · 초록 같은 색은 거의 그대로 보이게 해요
   ============================================================= */
(function () {
  var KEY = 'stamp-theme';
  var css = document.createElement('style');
  css.textContent =
    'html[data-theme="dark"]:not([data-dark-parts]){filter:invert(.92) hue-rotate(180deg);background:#fff}' +
    /* data-dark-parts 페이지(로그인): 페이지 통째 말고 표시한 부분만 뒤집어요 → 카카오 · 구글 버튼은 원래 색 그대로 */
    'html[data-theme="dark"][data-dark-parts],html[data-theme="dark"][data-dark-parts] body{background:#141414}' +
    'html[data-theme="dark"][data-dark-parts] .dark-part{filter:invert(.92) hue-rotate(180deg)}' +
    'html[data-theme="dark"] img,html[data-theme="dark"] video{filter:invert(1) hue-rotate(180deg)}' +
    '';
  document.head.appendChild(css);

  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function get() { try { return localStorage.getItem(KEY) || 'light'; } catch (e) { return 'light'; } }
  function apply(v) {
    var dark = v === 'dark' || (v === 'system' && mq && mq.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  apply(get());
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { apply(get()); });
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(get()); });

  window.STAMP_THEME = {
    get: get,
    set: function (v) { try { localStorage.setItem(KEY, v); } catch (e) {} apply(v); }
  };
})();
