/* =============================================================
   도장깨기 시험 데이터 (홈 · 대시보드가 같이 써요)

   · 시험 목록은 이 브라우저(localStorage)에 저장해요
   · 처음 열면 예시 시험 3개를 보여 줘요
   · 하루 분량 = (전체 범위 - 어제까지 한 양) ÷ 남은 날

   시험 하나의 모양:
     { id, name, date: 'YYYY-MM-DD', total, unit: '쪽'|'단원'|'강'|'문제'|'회',
       done, log: { 'YYYY-MM-DD': { a: 그날 한 양, g: 그날 목표 } } }
   ============================================================= */
(function () {
  var KEY = 'stamp-exams', FKEY = 'stamp-focus';
  var DAY = 864e5, WD = ['일', '월', '화', '수', '목', '금', '토'];

  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parse(v) { var p = v.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function left(ex) { return Math.round((parse(ex.date) - today()) / DAY); }
  function num(v) { return parseInt(String(v).replace(/[^0-9]/g, ''), 10) || 0; }
  function fmt(n) { return Number(n).toLocaleString('ko-KR'); }
  function monday(d) { return addDays(d, -((d.getDay() + 6) % 7)); }

  /* 처음 열면 보여 줄 예시 시험 */
  function sample() {
    /* 최근 3주 동안 하루 14쪽 목표로 공부한 기록 (가끔 못 채운 날 포함) */
    var t = today(), d = addDays(t, -21), amounts = [16, 9, 15, 14, 18, 12, 14, 6, 15, 16, 14, 0, 17, 14], i = 0;
    var a = { id: 'e1', name: '경영학원론 중간고사', date: ymd(addDays(t, 12)), total: 420, unit: '쪽', done: 0, log: {} };
    while (d < t) {
      var v = amounts[i % amounts.length];
      if (v) { a.log[ymd(d)] = { a: v, g: 14 }; a.done += v; }
      d = addDays(d, 1); i++;
    }
    return [a,
      { id: 'e2', name: '토익', date: ymd(addDays(t, 30)), total: 20, unit: '회', done: 6, log: {} },
      { id: 'e3', name: '컴활 1급 필기', date: ymd(addDays(t, 45)), total: 12, unit: '단원', done: 2, log: {} }];
  }

  function load() {
    var list = null;
    try { list = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    return Array.isArray(list) ? list : sample();
  }
  function getFocus() { try { return localStorage.getItem(FKEY); } catch (e) { return null; } }
  function save(exams, focus) {
    try {
      localStorage.setItem(KEY, JSON.stringify(exams));
      if (focus) localStorage.setItem(FKEY, focus); else localStorage.removeItem(FKEY);
    } catch (e) {}
  }

  function upcoming(exams) {
    return exams.filter(function (e) { return left(e) >= 0; })
                .sort(function (x, y) { return parse(x.date) - parse(y.date); });
  }
  function cur(exams, focus) {
    var u = upcoming(exams); if (!u.length) return null;
    return u.filter(function (e) { return e.id === focus; })[0] || u[0];
  }
  function goal(ex) {
    var r = ex.log[ymd(today())], before = ex.done - (r ? r.a : 0);
    return Math.ceil(Math.max(ex.total - before, 0) / Math.max(left(ex), 1));
  }
  function stampedOn(exams, k) {
    return exams.some(function (e) { var r = e.log[k]; return r && r.g > 0 && r.a >= r.g; });
  }
  /* 오늘(또는 어제)부터 거꾸로 이어진 도장 날 수 */
  function streak(exams) {
    var t = today(), n = 0, c = stampedOn(exams, ymd(t)) ? t : addDays(t, -1);
    while (stampedOn(exams, ymd(c))) { n++; c = addDays(c, -1); }
    return n;
  }
  /* 지금까지 가장 길게 이어진 도장 날 수 */
  function bestStreak(exams) {
    var days = {};
    exams.forEach(function (e) { Object.keys(e.log).forEach(function (k) { if (stampedOn(exams, k)) days[k] = 1; }); });
    var best = 0;
    Object.keys(days).forEach(function (k) {
      if (days[ymd(addDays(parse(k), -1))]) return;   /* 이어지는 줄의 첫날만 셈 */
      var n = 0, c = parse(k);
      while (days[ymd(c)]) { n++; c = addDays(c, 1); }
      if (n > best) best = n;
    });
    return best;
  }
  function stampSvg(rot) {
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(' + rot + ' 24 24)" filter="url(#ink)" opacity=".95">' +
      '<circle cx="24" cy="24" r="20.5" fill="none" stroke="#d2402c" stroke-width="2.6"/>' +
      '<circle cx="24" cy="24" r="16.8" fill="none" stroke="#d2402c" stroke-width="1"/>' +
      '<path d="M15.4 24.5l5.8 5.8 11.5-12.5" fill="none" stroke="#d2402c" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  }

  window.EX = {
    DAY: DAY, WD: WD, today: today, addDays: addDays, ymd: ymd, parse: parse, left: left, num: num, fmt: fmt, monday: monday,
    load: load, save: save, getFocus: getFocus, upcoming: upcoming, cur: cur, goal: goal,
    stampedOn: stampedOn, streak: streak, bestStreak: bestStreak, stampSvg: stampSvg
  };
})();
