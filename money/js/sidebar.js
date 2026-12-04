/* =============================================================
   왼쪽 사이드바: 상단 바(header.nav)를 세로 사이드바로 바꿔요
   · 메뉴에 아이콘 · 오늘 분량 미니 카드 · '시험 추가' 버튼 · 프로필 이름
   · 상단 바 바로 뒤에서 불러와 주세요 (모양은 css/sidebar.css)
   ============================================================= */
(function () {
  var nav = document.querySelector('header.nav');
  if (!nav) return;
  document.body.classList.add('has-sb');
  nav.classList.add('sb');

  var ICON = {
    'home.html': '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
    'timer.html': '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5"/>',
    'record.html': '<path d="M12 1.8c.7 4.2 6.8 6.6 6.8 12.7a6.8 6.8 0 0 1-13.6 0c0-3.1 1.9-5.2 3.1-6.4 0 2.5 1.3 3.8 2.6 3.8 0-3.8-1.3-7 1.1-10.1z"/>',
    'plan.html': '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M9 15.5l2 2 4-4"/>',
    'score.html': '<path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M15 6h5v5"/>',
    'settings.html': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
  };

  /* 로고 → 홈 */
  var title = nav.querySelector('.nav-title');
  if (title && !title.querySelector('a')) {
    var home = document.createElement('a');
    home.href = './home.html'; home.setAttribute('aria-label', '도장깨기 홈으로 가기');
    while (title.firstChild) home.appendChild(title.firstChild);
    title.appendChild(home);
  }

  /* 점수판 메뉴 (계획표 다음) */
  (function () {
    var m = nav.querySelector('.nav-menu');
    if (!m || m.querySelector('a[href="./score.html"]')) return;
    var plan = m.querySelector('a[href="./plan.html"]'), a = document.createElement('a');
    a.href = './score.html'; a.textContent = '점수판';
    if ((location.pathname.split('/').pop() || '') === 'score.html') a.classList.add('active');
    m.insertBefore(a, plan ? plan.nextSibling : null);
  })();

  /* 공부 기록 메뉴 (타이머 다음) */
  (function () {
    var m = nav.querySelector('.nav-menu');
    if (!m || m.querySelector('a[href="./record.html"]')) return;
    var timer = m.querySelector('a[href="./timer.html"]'), a = document.createElement('a');
    a.href = './record.html'; a.textContent = '공부 기록';
    if ((location.pathname.split('/').pop() || '') === 'record.html') a.classList.add('active');
    m.insertBefore(a, timer ? timer.nextSibling : null);
  })();

  /* 메뉴 아이콘 + 글자 */
  nav.querySelectorAll('.nav-menu a').forEach(function (a) {
    var key = (a.getAttribute('href') || '').replace('./', '').split('#')[0];
    var label = a.textContent.trim();
    a.title = label;
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[key] || '') + '</svg><span class="sb-label"></span>';
    a.querySelector('.sb-label').textContent = label;
  });

  /* 오늘 분량 미니 카드 + 시험 추가 버튼 */
  var menu = nav.querySelector('.nav-menu');
  var today = document.createElement('a');
  today.className = 'sb-today'; today.href = './home.html'; today.hidden = true;
  today.innerHTML = '<small>오늘 분량</small><b></b><span class="sb-bar"><i></i></span>';
  var add = document.createElement('a');
  add.className = 'sb-add'; add.href = './home.html#add';
  add.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span class="sb-label">시험 추가</span>';
  add.title = '시험 추가';
  menu.parentNode.insertBefore(today, menu.nextSibling);
  menu.parentNode.insertBefore(add, today.nextSibling);

  /* 프로필 버튼 옆에 이름 */
  var pf = nav.querySelector('.profile');
  if (pf && !pf.querySelector('.sb-who')) {
    var name = '나', type = '';
    try {
      var u = JSON.parse(localStorage.getItem('stamp-user') || '{}');
      name = u.name || localStorage.getItem('wolyeoyu-name') || '나';
      type = u.type || '';
    } catch (e) {}
    var who = document.createElement('span');
    who.className = 'sb-who';
    who.innerHTML = '<b></b><small>내 정보 · 로그아웃</small>';
    who.querySelector('b').textContent = name + '님';
    pf.appendChild(who);
  }

  /* 오늘 분량은 시험 데이터(js/exams.js)가 준비되면 채워요 */
  function fill() {
    var E = window.EX; if (!E) return;
    /* 오늘 할 게 있는 시험 전부를 세요 (하나만 끝나도 '완료'라고 뜨지 않게) */
    var k = E.ymd(E.today()), all = [], left = [];
    E.upcoming(E.load()).forEach(function (ex) {
      var g = E.goal(ex); if (!(g > 0)) return;
      var r = ex.log[k], did = r ? r.a : 0;
      all.push(ex); if (did < g) left.push(ex);
    });
    if (!all.length) { today.hidden = true; return; }
    var done = !left.length, n = all.length - left.length;
    today.hidden = false;
    today.classList.toggle('done', done);
    var b = today.querySelector('b');
    b.innerHTML = '';
    if (done) { b.appendChild(document.createTextNode('도장 완료 ')); var em = document.createElement('em'); em.textContent = '✓'; b.appendChild(em); }
    else if (all.length === 1) { b.appendChild(document.createTextNode('오늘 도장 ')); var e3 = document.createElement('em'); e3.textContent = '아직'; b.appendChild(e3); }
    else { b.appendChild(document.createTextNode('도장 ')); var e2 = document.createElement('em'); e2.textContent = n + '/' + all.length; b.appendChild(e2); b.appendChild(document.createTextNode(' · ' + left.length + '개 남음')); }
    today.querySelector('.sb-bar i').style.width = (n / all.length * 100) + '%';
    today.title = done ? '오늘 시험 ' + all.length + '개 모두 도장 받았어요' : '아직 도장 전: ' + left.map(function (x) { return x.name; }).join(', ');
  }
  window.SB_refresh = fill;

  /* 타이머로 집중 중이면, 도장깨기 안의 다른 페이지를 보는 동안에도 '보고 있어요'라고 남겨요
     (타이머 페이지는 화면을 오래 비우면 멈추는데, 다른 페이지에 있던 건 비운 걸로 치지 않게) */
  function beat() {
    if (document.hidden) return;
    try {
      var st = JSON.parse(localStorage.getItem('stamp-timer-state') || 'null');
      /* 1분 넘게 비웠다가 돌아온 거면 그대로 둬요 (타이머가 알아서 멈춰요) */
      if (st && st.running && st.mode === 'focus' && Date.now() - (st.seenAt || 0) < 60000) { st.seenAt = Date.now(); localStorage.setItem('stamp-timer-state', JSON.stringify(st)); }
    } catch (e) {}
  }
  if (!/timer\.html$/.test(location.pathname)) {
    beat(); setInterval(beat, 15000);
    document.addEventListener('visibilitychange', beat);
    window.addEventListener('pagehide', beat);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
  window.addEventListener('storage', fill);
})();
