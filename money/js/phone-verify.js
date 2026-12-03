/* =============================================================
   휴대폰 문자 인증 (회원가입 · 아이디 찾기 공용)
   PhoneVerify.attach(root, { purpose: 'signup' | 'find-id', onChange })
     root 안에 [data-pv="tel|send|row|code|timer|check|ok|msg"] 요소가 있어야 해요
   반환: { token(), phone(), reset() }
   ============================================================= */
(function () {
  var TEL_RE = /^01\d{8,9}$/;
  function digits(v) { return String(v || '').replace(/\D/g, '').slice(0, 11); }
  function fmt(d) { return d.length < 4 ? d : d.length < 8 ? d.slice(0, 3) + '-' + d.slice(3) : d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4); }

  function attach(root, opt) {
    function q(n) { return root.querySelector('[data-pv="' + n + '"]'); }
    var tel = q('tel'), send = q('send'), row = q('row'), code = q('code'), timer = q('timer'),
        check = q('check'), ok = q('ok'), msg = q('msg');
    var token = null, verifiedPhone = null, tId = null, left = 0, busy = false;

    function err(t) { msg.textContent = t; root.classList.add('err'); }
    function clearErr() { root.classList.remove('err'); }
    function tick() {
      left -= 1;
      timer.textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
      if (left <= 0) { clearInterval(tId); tId = null; timer.textContent = '0:00'; err('인증번호가 만료됐어요. 다시 받아 주세요.'); }
    }
    function startTimer() { clearInterval(tId); left = 180; timer.textContent = '3:00'; tId = setInterval(tick, 1000); }
    function changed() { if (opt.onChange) opt.onChange(!!token); }
    function reset() {
      token = null; verifiedPhone = null; clearInterval(tId); tId = null;
      tel.readOnly = false; send.hidden = false; send.textContent = '인증번호 받기'; send.disabled = false;
      row.hidden = true; ok.hidden = true; code.value = ''; clearErr(); changed();
    }

    tel.addEventListener('input', function () {
      tel.value = fmt(digits(tel.value));
      clearErr();
      if (token && digits(tel.value) !== verifiedPhone) reset();
    });

    send.addEventListener('click', function () {
      if (busy) return;
      var p = digits(tel.value);
      if (!TEL_RE.test(p)) { err('휴대폰 번호를 확인해 주세요.'); return tel.focus(); }
      busy = true; send.disabled = true; send.textContent = '보내는 중…';
      WY.post('/auth/sms/send', { phone: p, purpose: opt.purpose })
        .then(function (d) {
          clearErr();
          row.hidden = false; code.value = '';
          if (d && d.dev_code) code.placeholder = '개발 모드: ' + d.dev_code;
          startTimer(); code.focus();
          send.textContent = '다시 받기';
        })
        .catch(function (e) { send.textContent = row.hidden ? '인증번호 받기' : '다시 받기'; err(e.message); })
        .then(function () { busy = false; send.disabled = false; });
    });

    code.addEventListener('input', function () { code.value = digits(code.value).slice(0, 6); clearErr(); });
    code.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); check.click(); } });

    check.addEventListener('click', function () {
      if (busy) return;
      var p = digits(tel.value), c = code.value;
      if (c.length !== 6) { err('인증번호 6자리를 적어 주세요.'); return code.focus(); }
      if (!tId) { err('인증번호가 만료됐어요. 다시 받아 주세요.'); return; }
      busy = true; check.disabled = true;
      WY.post('/auth/sms/verify', { phone: p, purpose: opt.purpose, code: c })
        .then(function (d) {
          token = d.phone_token; verifiedPhone = p;
          clearInterval(tId); tId = null;
          tel.readOnly = true; send.hidden = true; row.hidden = true; ok.hidden = false; clearErr();
          changed();
        })
        .catch(function (e) { err(e.message); code.focus(); })
        .then(function () { busy = false; check.disabled = false; });
    });

    return {
      token: function () { return token; },
      phone: function () { return verifiedPhone || digits(tel.value); },
      reset: reset,
      error: err,
      focus: function () { (token ? tel : row.hidden ? tel : code).focus(); }
    };
  }

  window.PhoneVerify = { attach: attach };
})();
