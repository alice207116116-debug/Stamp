/* =============================================================
   날짜 고르기: <input type="date">를 예쁜 달력 버튼으로 바꿔요
   · 타이머 설정·범위 단위 버튼과 같은 모양
   · 원래 input은 숨겨 두고 값만 같이 바꿔요 (폼 코드는 그대로)
   · 코드로 값을 바꾼 뒤에는 input에 'change' 이벤트를 보내 주세요
   ============================================================= */
(function () {
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var CSS =
    '.dp{position:relative;width:100%}' +
    '.dp-btn{display:flex;align-items:center;gap:10px;width:100%;height:44px;padding:0 12px 0 14px;border:1.5px solid #e2e2e2;border-radius:12px;background:#fff;font:600 15px "Pretendard",sans-serif;color:#141414;text-align:left;cursor:pointer;transition:border-color .15s,box-shadow .15s}' +
    '.dp-btn:hover{border-color:#d0d0d0}' +
    '.dp-btn svg{flex-shrink:0;width:18px;height:18px;fill:none;stroke:#999;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.dp-btn span{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '.dp-btn em{flex-shrink:0;padding:2px 8px;border-radius:99px;background:#fdecea;font-size:12px;font-style:normal;font-weight:800;color:#d6382a}' +
    '.dp-btn.empty span{color:#aaa;font-weight:500}' +
    '.dp.open .dp-btn{border-color:#f24631;box-shadow:0 0 0 4px rgba(242,70,49,.12)}' +
    '.dp.open .dp-btn svg{stroke:#c22f1e}' +
    '.dp-pop{position:absolute;left:0;top:calc(100% + 8px);z-index:30;display:none;width:300px;padding:14px;background:#fff;border:1px solid #ececec;border-radius:18px;box-shadow:0 14px 34px rgba(0,0,0,.12)}' +
    '.dp.open .dp-pop{display:block;animation:dp-in .18s cubic-bezier(.2,.8,.2,1)}' +
    '.dp.up .dp-pop{top:auto;bottom:calc(100% + 8px)}' +
    '.dp-scroll{overflow-y:auto!important;overscroll-behavior:contain;scrollbar-width:thin}.dp-scroll .dp-pop::after{content:"";position:absolute;left:0;top:100%;width:1px;height:20px}' +
    '@keyframes dp-in{from{opacity:0;transform:translateY(-6px)}}' +
    '.dp-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}' +
    '.dp-head b{font-size:15px;font-weight:800;color:#141414}' +
    '.dp-head button{width:32px;height:32px;border:0;border-radius:10px;background:#f5f5f5;font:700 16px "Pretendard",sans-serif;color:#555;cursor:pointer}' +
    '.dp-head button:hover{background:#ececec}' +
    '.dp-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}' +
    '.dp-grid span{padding:4px 0 6px;font-size:12px;font-weight:700;color:#aaa;text-align:center}' +
    '.dp-grid span:first-child{color:#e5593f}' +
    '.dp-grid button{height:36px;border:0;border-radius:10px;background:none;font:600 14px "Pretendard",sans-serif;color:#333;cursor:pointer;font-variant-numeric:tabular-nums}' +
    '.dp-grid button:hover{background:#f5f5f5}' +
    '.dp-grid button.sun{color:#e5593f}' +
    '.dp-grid button.today{box-shadow:inset 0 0 0 1.5px #24211d}' +
    '.dp-grid button.on{background:#f24631;color:#fff;font-weight:800}' +
    '.dp-grid button:disabled{color:#d6d6d6;cursor:default;background:none}' +
    '.dp-quick{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid #f2f2f2}' +
    '.dp-quick button{height:30px;padding:0 10px;border:1px solid #ececec;border-radius:99px;background:#fff;font:600 12.5px "Pretendard",sans-serif;color:#555;cursor:pointer}' +
    '.dp-quick button:hover{border-color:#f24631;color:#c22f1e}' +
    '@media (max-width:640px){.dp-pop{width:min(300px,calc(100vw - 48px))}}';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = (s || '').split('-'); return p.length === 3 ? new Date(+p[0], p[1] - 1, +p[2]) : null; }
  function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  function attach(input, opt) {
    opt = opt || {};
    if (!input || input._dp) return;
    if (!document.getElementById('dpCss')) { var st = document.createElement('style'); st.id = 'dpCss'; st.textContent = CSS; document.head.appendChild(st); }
    var box = document.createElement('div'); box.className = 'dp';
    box.innerHTML = '<button type="button" class="dp-btn" aria-haspopup="dialog" aria-expanded="false">' + CAL + '<span></span><em hidden></em></button>' +
      '<div class="dp-pop" role="dialog" aria-label="날짜 고르기"><div class="dp-head"><button type="button" data-m="-1" aria-label="지난달">‹</button><b></b><button type="button" data-m="1" aria-label="다음 달">›</button></div>' +
      '<div class="dp-grid"></div><div class="dp-quick"></div></div>';
    input.parentNode.insertBefore(box, input.nextSibling);
    input.hidden = true; input.tabIndex = -1;
    var btn = box.querySelector('.dp-btn'), view = null;
    input.focus = function () { btn.focus(); };
    input._dp = { render: label };

    function label() {
      var d = parse(input.value), t = today();
      btn.classList.toggle('empty', !d);
      btn.querySelector('span').textContent = d ? d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')' : (opt.placeholder || '날짜 고르기');
      var em = btn.querySelector('em'), L = d ? Math.round((d - t) / 864e5) : null;
      em.hidden = !(opt.dday && d && L >= 0);
      if (!em.hidden) em.textContent = L === 0 ? 'D-DAY' : 'D-' + L;
    }
    function draw() {
      var sel = parse(input.value), t = today(), y = view.getFullYear(), m = view.getMonth();
      box.querySelector('.dp-head b').textContent = y + '년 ' + (m + 1) + '월';
      var h = WD.map(function (w) { return '<span>' + w + '</span>'; }).join('');
      var first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
      for (var i = 0; i < first; i++) h += '<i></i>';
      for (var dd = 1; dd <= last; dd++) {
        var d = new Date(y, m, dd), off = opt.future && d < t;
        h += '<button type="button" data-d="' + ymd(d) + '" class="' + (d.getDay() === 0 ? 'sun' : '') + (+d === +t ? ' today' : '') + (sel && +d === +sel ? ' on' : '') + '"' + (off ? ' disabled' : '') + '>' + dd + '</button>';
      }
      box.querySelector('.dp-grid').innerHTML = h;
      box.querySelector('.dp-quick').innerHTML = (opt.quick || []).map(function (q) { return '<button type="button" data-q="' + q[1] + '">' + q[0] + '</button>'; }).join('');
    }
    /* 달력이 창(시험 추가·점수 적기) 밖으로 나가지 않게: 자리가 넉넉한 쪽으로 열고, 그래도 모자라면
       창 크기는 그대로 두고 창 안을 스크롤해서 달력이 보이게 내려요 */
    var card = null;
    function place() {
      var pop = box.querySelector('.dp-pop'); box.classList.remove('up');
      card = box.closest('.bd-addp, .sc-form');
      var c = card ? card.getBoundingClientRect() : { top: 0, bottom: innerHeight }, b = btn.getBoundingClientRect(), h = pop.offsetHeight;
      var below = c.bottom - 12 - b.bottom - 8, above = b.top - c.top - 12 - 8;
      if (below < h && above >= h) { box.classList.add('up'); return; }
      if (below < h && card) {   /* 창 안을 달력 끝까지 내려요 */
        card.classList.add('dp-scroll');
        card.scrollTop += pop.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom + 16;
      }
      var r = pop.getBoundingClientRect(); if (r.bottom > innerHeight - 8 || r.top < 0) pop.scrollIntoView({ block: 'nearest' });
    }
    function unplace() { if (card) { card.classList.remove('dp-scroll'); card = null; } box.classList.remove('up'); }
    function open(v) {
      box.classList.toggle('open', v); btn.setAttribute('aria-expanded', v);
      if (v) { var d = parse(input.value) || today(); view = new Date(d.getFullYear(), d.getMonth(), 1); draw(); place(); }
      else unplace();
    }
    function pick(s) {
      input.value = s; label(); open(false); btn.focus();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    btn.addEventListener('click', function (e) { e.preventDefault(); open(!box.classList.contains('open')); });
    box.querySelector('.dp-pop').addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.m) { view = new Date(view.getFullYear(), view.getMonth() + +b.dataset.m, 1); draw(); }
      else if (b.dataset.d) pick(b.dataset.d);
      else if (b.dataset.q) { var d = today(); d.setDate(d.getDate() + +b.dataset.q); pick(ymd(d)); }
    });
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) open(false); });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('open')) { e.stopPropagation(); open(false); btn.focus(); } });
    input.addEventListener('change', label);
    if (input.form) input.form.addEventListener('reset', function () { setTimeout(label, 0); });
    label();
  }
  window.DP = { attach: attach };
})();
