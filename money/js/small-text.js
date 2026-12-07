/* =============================================================
   휴대폰 글씨 크기 (92%)
   · 화면 폭이 760px 이하일 때만 글씨를 조금 줄여요
   · 칸 크기 · 간격은 그대로, 글씨 크기만 바꿔요
   · 아무리 작아도 10px 밑으로는 줄이지 않아요
   · 나중에 붙는 스타일(고객센터 창 등)도 알아서 줄여요
   ============================================================= */
(function () {
  if (!window.matchMedia || !matchMedia('(max-width: 760px)').matches) return;
  var K = 0.92, MIN = 10, done = new WeakSet();

  function walk(rules) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.cssRules && !r.style) { walk(r.cssRules); continue; }
      if (!r.style || done.has(r)) continue;
      done.add(r);
      var fs = r.style.fontSize;
      if (/^[\d.]+px$/.test(fs)) {
        var v = parseFloat(fs);
        if (v > MIN) r.style.fontSize = Math.max(MIN, Math.round(v * K * 10) / 10) + 'px';
      }
    }
  }
  function scan() {
    for (var i = 0; i < document.styleSheets.length; i++) {
      try { walk(document.styleSheets[i].cssRules); } catch (e) { /* 다른 사이트 글꼴 파일은 건너뛰어요 */ }
    }
  }

  scan();
  document.addEventListener('DOMContentLoaded', scan);
  window.addEventListener('load', scan);
  /* 스타일이 새로 붙거나, 늦게 다 받아지면 다시 훑어요 */
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      for (var j = 0; j < list[i].addedNodes.length; j++) {
        var n = list[i].addedNodes[j];
        if (n.nodeName === 'STYLE') { scan(); return; }
        if (n.nodeName === 'LINK') n.addEventListener('load', scan);
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
