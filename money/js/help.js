/* =============================================================
   고객센터 창 (로그인 · 회원가입에서 페이지 이동 없이 열어요)
   · [data-help] 를 누르면 열려요
   · 자주 묻는 질문 · 1:1 문의(서버로 보내요) · 전화 상담
   ============================================================= */
(function () {
  var css = document.createElement('style');
  css.textContent = [
    '.hp-modal{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,20,20,.36);backdrop-filter:blur(3px)}',
    '.hp-modal[hidden]{display:none}',
    '.hp-body [hidden]{display:none!important}',
    '.hp-box{display:flex;flex-direction:column;width:560px;max-width:100%;max-height:88vh;background:#fff;border-radius:26px;box-shadow:0 30px 80px rgba(0,0,0,.28);font-family:Pretendard,sans-serif;animation:hp-in .22s cubic-bezier(.2,.8,.2,1)}',
    '@keyframes hp-in{from{opacity:0;transform:translateY(14px) scale(.98)}}',
    '.hp-head{display:flex;align-items:center;justify-content:space-between;padding:24px 26px 6px}',
    '.hp-head h3{font-size:21px;font-weight:800;letter-spacing:-.6px;color:#141414;margin:0}',
    '.hp-x{width:34px;height:34px;border:0;border-radius:50%;background:#f5f5f5;color:#777;font-size:20px;cursor:pointer}',
    '.hp-tabs{display:flex;gap:4px;margin:12px 26px 0;padding:4px;border-radius:14px;background:#f4f4f4}',
    '.hp-tabs button{flex:1;height:36px;border:0;border-radius:10px;background:none;font:700 14px Pretendard,sans-serif;color:#888;cursor:pointer}',
    '.hp-tabs button[aria-selected="true"]{background:#fff;color:#141414;box-shadow:0 1px 4px rgba(0,0,0,.12)}',
    '.hp-body{display:flex;flex-direction:column;min-height:0;overflow-y:auto;padding:16px 26px 24px}',
    '.hp-body>[data-p]{flex:1 0 auto}',
    '.hp-faq details{border-top:1px solid #f0f0f0}.hp-faq details:first-child{border-top:0}',
    '.hp-faq summary{display:flex;align-items:center;gap:10px;padding:14px 2px;list-style:none;cursor:pointer;font-size:15px;font-weight:600;color:#222}',
    '.hp-faq summary::-webkit-details-marker{display:none}',
    '.hp-faq summary::before{content:"Q";font-weight:800;color:#f25642}',
    '.hp-faq summary::after{content:"+";margin-left:auto;font-size:20px;font-weight:400;color:#bbb}',
    '.hp-faq details[open] summary::after{content:"\\2212"}',
    '.hp-faq p{margin:0;padding:0 2px 14px 24px;font-size:14px;line-height:1.7;color:#666;word-break:keep-all}',
    '.hp-form{display:flex;flex-direction:column;gap:10px}',
    '.hp-form label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:700;color:#555}',
    '.hp-form input,.hp-form textarea{width:100%;box-sizing:border-box;height:46px;padding:0 13px;border:1.5px solid #e6e6e6;border-radius:12px;outline:0;font:inherit;font-size:15px;font-weight:400;color:#141414}',
    '.hp-form textarea{height:120px;padding:11px 13px;resize:vertical}',
    '.hp-form input:focus,.hp-form textarea:focus{border-color:#f24631}',
    '.hp-send{height:48px;border:0;border-radius:14px;background:#f24631;color:#fff;font:700 15px Pretendard,sans-serif;cursor:pointer}',
    '.hp-send:disabled{opacity:.6}',
    '.hp-err{min-height:18px;margin:0;font-size:13px;color:#c9483b}',
    '.hp-ok{padding:28px 10px;text-align:center;font-size:15px;color:#555}.hp-ok b{display:block;margin-bottom:6px;font-size:18px;color:#141414}',
    '.hp-tel{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:100%;box-sizing:border-box;padding:18px;border-radius:16px;background:#fafafa;text-align:center;text-decoration:none}',
    '.hp-tel em{display:block;margin-top:14px;font-size:13px;font-style:normal;color:#bbb}',
    '[data-p="tel"]{display:flex;flex-direction:column}',
    '.hp-tel b{display:block;font-size:24px;font-weight:800;color:#141414;letter-spacing:-.5px}',
    '.hp-tel small{display:block;margin-top:4px;font-size:13px;color:#999}'
  ].join('');
  document.head.appendChild(css);

  var FAQ = [
    ['어떤 서비스인가요?', '시험 날짜와 범위를 넣으면 하루에 공부할 분량을 나눠 주고, 다 하면 도장을 찍어 주는 시험 계획표예요.'],
    ['가입하지 않고도 써 볼 수 있나요?', '로그인하지 않으면 홈 화면만 볼 수 있어요. 시험을 넣고 도장을 찍으려면 가입해 주세요. 가입하면 다른 기기에서도 기록이 이어져요.'],
    ['비밀번호를 잊어버렸어요.', '로그인 화면의 ‘비밀번호 찾기’를 누르고 가입한 이메일을 적으면 다시 정할 수 있는 링크를 보내 드려요.'],
    ['초등학생부터 공무원 시험까지 쓸 수 있나요?', '네. 시작할 때 나의 유형(초·중·고·대학생, 어학, 공무원, 자격증)을 고르면 자주 보는 시험을 추천해 드려요.'],
    ['공부한 시간은 어디서 보나요?', '타이머로 공부하면 ‘공부 기록’ 페이지에 날마다 쌓여요. 하루 공부 시간과 집중이 잘 된 시간대도 볼 수 있어요.'],
    ['점수판 등급은 어떻게 정해지나요?', '등급은 직접 적을 수 있어요. 수능·모의고사의 영어와 한국사는 점수만 적으면 등급을 알아서 채워 드려요.']
  ];

  var m = document.createElement('div');
  m.className = 'hp-modal'; m.hidden = true;
  m.innerHTML =
    '<div class="hp-box" role="dialog" aria-modal="true" aria-labelledby="hpTitle">' +
      '<div class="hp-head"><h3 id="hpTitle">고객센터</h3><button type="button" class="hp-x" aria-label="닫기">×</button></div>' +
      '<div class="hp-tabs" role="tablist">' +
        '<button type="button" role="tab" data-t="faq" aria-selected="true">자주 묻는 질문</button>' +
        '<button type="button" role="tab" data-t="ask" aria-selected="false">1:1 문의</button>' +
        '<button type="button" role="tab" data-t="tel" aria-selected="false">전화 상담</button>' +
      '</div>' +
      '<div class="hp-body">' +
        '<div class="hp-faq" data-p="faq"></div>' +
        '<form class="hp-form" data-p="ask" hidden novalidate>' +
          '<label>답변받을 이메일<input type="email" name="mail" maxlength="60" autocomplete="email" placeholder="name@mail.com"></label>' +
          '<label>제목<input type="text" name="title" maxlength="60"></label>' +
          '<label>내용<textarea name="body" maxlength="2000"></textarea></label>' +
          '<p class="hp-err" role="alert"></p>' +
          '<button type="submit" class="hp-send">문의 보내기</button>' +
        '</form>' +
        '<div data-p="tel" hidden><a class="hp-tel" href="tel:15880000"><b>1588-0000</b><small>평일 09:00–18:00 · 점심 12:00–13:00 제외</small><em>휴대폰에서 누르면 바로 전화가 걸려요</em></a></div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(m);

  var faq = m.querySelector('.hp-faq');
  FAQ.forEach(function (f, i) {
    var d = document.createElement('details'), s = document.createElement('summary'), p = document.createElement('p');
    if (i === 0) d.open = true;
    s.textContent = f[0]; p.textContent = f[1]; d.appendChild(s); d.appendChild(p); faq.appendChild(d);
  });

  function tab(t) {
    m.querySelectorAll('.hp-tabs button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.t === t ? 'true' : 'false'); });
    m.querySelectorAll('[data-p]').forEach(function (p) { p.hidden = p.dataset.p !== t; });
  }
  m.querySelectorAll('.hp-tabs button').forEach(function (b) { b.addEventListener('click', function () { tab(b.dataset.t); }); });
  /* 창 높이 = 가장 긴 탭(1:1 문의)에 딱 맞게. 탭을 바꿔도 크기가 그대로예요 */
  function fit() {
    var body = m.querySelector('.hp-body'), max = 0;
    body.style.height = '';
    ['ask', 'tel', 'faq'].forEach(function (t) { tab(t); max = Math.max(max, body.scrollHeight); });
    var room = window.innerHeight * 0.88 - (body.getBoundingClientRect().top - m.querySelector('.hp-box').getBoundingClientRect().top);
    body.style.height = Math.min(max, room) + 'px';
  }

  var last = null;
  function open(e) {
    if (e) e.preventDefault();
    last = document.activeElement; m.hidden = false; fit(); document.body.style.overflow = 'hidden';
    var mail = document.getElementById('mail');
    if (mail && mail.value) m.querySelector('[name="mail"]').value = mail.value;
    setTimeout(function () { m.querySelector('.hp-x').focus(); }, 30);
  }
  function close() { m.hidden = true; document.body.style.overflow = ''; if (last) last.focus(); }
  m.querySelector('.hp-x').addEventListener('click', close);
  m.addEventListener('click', function (e) { if (e.target === m) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !m.hidden) close(); });
  document.querySelectorAll('[data-help]').forEach(function (a) { a.addEventListener('click', open); });

  var form = m.querySelector('.hp-form'), err = form.querySelector('.hp-err');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var mail = form.mail.value.trim(), title = form.title.value.trim(), body = form.body.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err.textContent = '답변받을 이메일을 확인해 주세요'; return form.mail.focus(); }
    if (!title) { err.textContent = '제목을 적어 주세요'; return form.title.focus(); }
    if (!body) { err.textContent = '내용을 적어 주세요'; return form.body.focus(); }
    err.textContent = '';
    var btn = form.querySelector('.hp-send'); btn.disabled = true; btn.textContent = '보내는 중…';
    if (!window.WY) { err.textContent = '지금은 보낼 수 없어요. 잠시 뒤 다시 시도해 주세요'; btn.disabled = false; btn.textContent = '문의 보내기'; return; }
    WY.post('/support/tickets', { email: mail, title: title, body: body })
      .then(function () { form.innerHTML = '<div class="hp-ok"><b>문의를 접수했어요</b>24시간 안에 이메일로 답변드릴게요.</div>'; })
      .catch(function (x) { err.textContent = '보내지 못했어요 · ' + x.message; btn.disabled = false; btn.textContent = '문의 보내기'; });
  });
})();
