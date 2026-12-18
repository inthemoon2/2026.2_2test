/* 관리자 화면: 현황 · 명단/비밀번호 · 채점 · 동료평가 · 설정 */
(function () {
  const { esc, $, $$, api, toast } = PJ;
  const app = document.getElementById('app');
  const A = { token: PJ.store.get('pj_admin') || '', tab: 'overview', ov: null, schema: null, team: null, filter: '', roster: null, peer: null, lastPw: null, sess: { sub: 1, cls: '', q: {}, fbTid: '', fb: null, data: null } };

  const call = async function (action, payload) {
    try { return await api(action, payload, A.token); }
    catch (e) { if (e.code === 'BAD_TOKEN' || e.code === 'EXPIRED') { logout(e.message); } throw e; }
  };
  const guard = function (fn) { return async function () { try { return await fn.apply(this, arguments); } catch (e) { toast(e.message, 'err'); } }; };

  /* ───────── 로그인 ───────── */
  function renderLogin(msg) {
    app.innerHTML = '<div class="wrap login"><div class="card"><h1>관리자 로그인</h1>' +
      (PJ.apiReady() ? '' : '<div class="banner bad">config.js 의 API_URL 이 아직 설정되지 않았어요. (README 4단계)</div>') +
      (msg ? '<div class="banner warn" role="alert">' + esc(msg) + '</div>' : '') +
      '<form id="lf"><p><label class="f" for="pw">관리자 비밀번호</label><input id="pw" type="password" required></p><p><button class="btn" style="width:100%;justify-content:center">로그인</button></p></form>' +
      '<p class="small muted">비밀번호는 Apps Script 의 "스크립트 속성 ADMIN_PASSWORD" 에 정한 값입니다.</p><p class="small"><a href="index.html">← 학생 화면</a></p></div></div>';
    $('#lf').addEventListener('submit', async function (e) {
      e.preventDefault();
      try { const r = await api('adminLogin', { pw: $('#pw').value }); A.token = r.token; PJ.store.set('pj_admin', r.token); boot(); } catch (x) { renderLogin(x.message); }
    });
  }
  function logout(msg) { A.token = ''; PJ.store.del('pj_admin'); renderLogin(msg); }

  /* ───────── 틀 ───────── */
  async function boot() {
    if (!A.token) return renderLogin();
    try { A.schema = A.schema || await api('schema'); await loadOverview(); } catch (e) { if (e.code === 'BAD_TOKEN' || e.code === 'EXPIRED') return logout(e.message); app.innerHTML = '<div class="wrap"><div class="banner bad">' + esc(e.message) + '</div></div>'; return; }
    const tabs = [['overview', '진행 현황'], ['sess', '차시별 점검'], ['score', '채점 · 세특 재료'], ['peer', '동료평가 가져오기'], ['und', '🧭 이해도 점검'], ['table', '채점표'], ['roster', '명단 · 비밀번호'], ['settings', '설정']];
    app.innerHTML = '<header class="top"><div class="wrap"><b>관리자 · 사회문제 해결 기계학습 프로젝트</b><span class="grow"></span><a class="btn sm" href="index.html">학생 화면</a><button class="btn sm" id="lo">로그아웃</button></div></header>' +
      '<nav class="nav" id="nav">' + tabs.map(function (t) { return '<button data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav><main class="wrap wide" id="main"></main><div class="wrap wide" id="undHost" hidden></div>';
    $('#lo').onclick = function () { logout(''); };
    $('#nav').addEventListener('click', function (e) { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });
    $('#main').addEventListener('click', onClick);
    $('#main').addEventListener('change', onChange);
    $('#main').addEventListener('input', function () { A.touched = true; }, true);   // 입력 중이면 늦게 도착한 새 데이터로 화면을 다시 그리지 않는다
    $('#main').addEventListener('change', function () { A.touched = true; }, true);
    $('#main').addEventListener('input', function (e) { if (e.target.id === 'pfq' && A.pf) { A.pf.q = e.target.value; pfTables(); } });
    go(A.tab);
    setTimeout(ensureUnd, 2000);   // 이해도 점검 화면은 미리 읽어 두면 탭을 눌렀을 때 바로 열려요
  }
  function ensureUnd() {
    const host = $('#undHost'); if (!host || host.firstChild) return;
    host.innerHTML = '<iframe src="und-admin.html?v=20261204" title="이해도 점검 관리" style="width:100%;height:calc(100vh - 150px);min-height:620px;border:0;background:transparent"></iframe>';
  }
  let mouseDown = false;
  document.addEventListener('mousedown', function () { mouseDown = true; }, true);
  document.addEventListener('mouseup', function () { mouseDown = false; }, true);
  setInterval(async function () {
    if (A.tab !== 'overview' || !A.token || document.hidden || mouseDown) return;
    const ae = document.activeElement; if (ae && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) && ae.id !== 'clsf') return;
    try { await loadOverview(); if (A.tab === 'overview' && !mouseDown) { const m = $('#main'); const y = window.scrollY; m.innerHTML = overviewHtml(); window.scrollTo(0, y); } } catch (e) { /* 다음 주기에 다시 */ }
  }, 15000);

  async function go(t) {
    const my = (A.nav = (A.nav || 0) + 1);    // 탭을 빠르게 바꿨을 때 먼저 시작한 화면이 나중에 덮어쓰지 않도록
    A.tab = t; A.touched = false;
    $('#main').classList.toggle('full', t === 'table');   // 채점표는 화면 폭을 모두 쓴다
    $$('#nav button').forEach(function (b) { if (b.dataset.t === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const main = $('#main'), host = $('#undHost');
    if (host) { host.hidden = t !== 'und'; host.style.display = t === 'und' ? '' : 'none'; }
    main.style.display = t === 'und' ? 'none' : '';
    // 이미 받아 둔 내용이 있으면 먼저 바로 보여 주고, 서버에서 새로 받아 오면 (입력 중이 아닐 때만) 다시 그린다
    const swr = async function (has, draw, refresh) {
      if (has) {
        draw(false);
        await refresh();
        if (my !== A.nav || A.touched) return;
        const y = window.scrollY; draw(true); window.scrollTo(0, y);
      } else {
        main.innerHTML = '<p class="muted">불러오는 중…</p>';
        await refresh(); if (my !== A.nav) return; draw(false);
      }
    };
    try {
      if (t === 'overview') await swr(!!A.ov, function () { main.innerHTML = overviewHtml(); }, loadOverview);
      else if (t === 'sess') { await flushSess(); await swr(!!A.sess.data, function () { main.innerHTML = sessHtml(); }, loadSess); }
      else if (t === 'roster') await swr(!!A.ov, function () { main.innerHTML = rosterHtml(); }, loadOverview);
      else if (t === 'score') await swr(!!A.ov, function (again) { if (again) return; main.innerHTML = scoreShellHtml(); if (A.team) loadTeam(A.team.team ? A.team.team.tid : A.team); }, loadOverview);
      else if (t === 'table') await swr(!!A.table, function () { main.innerHTML = tableHtml(); }, async function () { A.table = await call('scoreTable'); });
      else if (t === 'peer') { main.innerHTML = peerHtml(); pfInit(); }
      else if (t === 'und') ensureUnd();
      else if (t === 'settings') await swr(!!A.ov, function () { main.innerHTML = settingsHtml(); }, loadOverview);
    } catch (e) { toast(e.message, 'err'); }
  }
  async function loadOverview() {
    const base = new URL('.', location.href).href.replace(/\/$/, '');
    A.ov = await call('adminOverview', { siteUrl: base });
  }

  /* ───────── 진행 현황 ───────── */
  function pageLabel(id) { if (!id || id === 'home') return '팀 홈'; if (id === 'rpt') return '보고서·피드백'; const pg = (A.ov.pages || []).filter(function (p) { return p.id === id; })[0]; return pg ? pg.no + '단계 ' + pg.title : id; }
  function fieldLabel(id) { if (!id) return ''; let r = ''; ((A.schema || {}).pages || []).forEach(function (p) { p.sections.forEach(function (s) { s.fields.forEach(function (f) { if (f.id === String(id).split('@')[0]) r = f.label; }); }); }); return r ? '보는 칸: ' + r : ''; }
  function overviewHtml() {
    const o = A.ov, classes = Array.from(new Set(o.teams.map(function (t) { return t.cls; })));
    const teams = o.teams.filter(function (t) { return !A.filter || t.cls === A.filter; });
    const sub = teams.filter(function (t) { return t.status === '제출완료'; }).length;
    if (!o.teams.length) return '<div class="card"><h2>아직 등록된 조가 없어요</h2><p>"명단 · 비밀번호" 탭에서 역할표 파일을 올리면 조별 프로젝트 공간이 만들어집니다.</p><button class="btn" data-t2="roster">명단 올리러 가기</button></div>';
    return '<div class="card"><div class="row"><h2 class="grow" style="margin:0">진행 현황</h2>' +
      '<select id="clsf" style="width:auto"><option value="">전체 반</option>' + classes.map(function (c) { return '<option value="' + esc(c) + '"' + (A.filter === c ? ' selected' : '') + '>' + esc(c) + '반</option>'; }).join('') + '</select>' +
      '<button class="btn ghost sm" data-act="refresh">새로고침</button></div>' +
      '<p class="small muted">조 ' + teams.length + '개 · 제출 완료 ' + sub + '개. 단계별 숫자는 필수 항목 작성 비율(%)입니다. <b>접속 중</b>은 최근 40초 안에 화면을 연 학생과 그 위치이고, 15초마다 자동으로 갱신돼요.</p>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>반-조</th><th>분야</th><th>상태</th><th>전체</th>' + o.pages.map(function (p) { return '<th title="' + esc(p.title) + '">' + p.no + '단계</th>'; }).join('') + '<th>발표 자료</th><th>접속 중 (위치)</th><th>마지막 수정</th><th>점검</th><th></th></tr></thead><tbody>' +
      teams.map(function (t) {
        const warn = []; if (!t.hasPw) warn.push('<span class="badge warn">비번 미발급</span>'); if (t.noSid) warn.push('<span class="badge warn">학번 ' + t.noSid + '명 없음</span>'); if (t.nStudents < 3 || t.nStudents > 5) warn.push('<span class="badge warn">' + t.nStudents + '명</span>');
        return '<tr><td><b>' + esc(t.cls) + '-' + esc(t.no) + '</b></td><td>' + esc(t.field) + '</td><td>' + (t.status === '제출완료' ? '<span class="badge ok">제출 완료</span>' : '<span class="badge">작성 중</span>') + (t.late ? ' <span class="badge bad" title="마감 시각 이후에 제출했어요">마감 후 제출</span>' : '') + (t.scored ? ' <span class="badge brand">채점됨</span>' : '') + '</td>' +
          '<td style="min-width:90px"><div class="bar' + (t.progress === 100 ? ' full' : '') + '"><i style="width:' + t.progress + '%"></i></div><span class="small">' + t.progress + '%</span></td>' +
          o.pages.map(function (p) { const v = t.pages[p.id]; return '<td class="small">' + (v == null ? '-' : v + '%') + '</td>'; }).join('') +
          '<td class="small">' + (t.status !== '제출완료' ? '-' : t.ppt ? '<span class="badge ok">올림</span>' : '<span class="badge warn">미제출</span>') + '</td>' +
          '<td class="small">' + (t.online && t.online.length ? t.online.map(function (p) { return '<div title="' + esc(fieldLabel(p.field)) + '"><span class="dot"></span>' + esc(p.name) + ' · ' + esc(pageLabel(p.page)) + '</div>'; }).join('') : '<span class="muted">-</span>') + '</td><td class="small">' + esc(t.lastEdit || '-') + '<br><span class="muted">' + esc(t.lastBy || '') + '</span></td><td>' + warn.join(' ') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn sm ghost" data-open="' + esc(t.tid) + '">채점·상세</button> <button class="btn sm ghost" data-view="' + esc(t.tid) + '">화면 보기</button> ' + (t.reportId ? '<a class="btn sm ghost" target="_blank" rel="noopener" href="' + esc(PJ.reportLink(t.reportId)) + '">보고서</a> ' : '') + (t.status === '제출완료' ? '<button class="btn sm danger ghost" data-reopen="' + esc(t.tid) + '">수정 허용</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ───────── 명단 올리기 ───────── */
  const ROLE_PAT = [/매니저|팀장/, /데이터\s*엔지니어|전처리/, /모델\s*개발|코랩/, /도메인|해결\s*방안/, /윤리|소통/];
  function splitNames(cell) {
    const out = [];
    String(cell == null ? '' : cell).replace(/\([^)]*\)|（[^）]*）/g, '').split(/[,，、;\n]+/).forEach(function (p) {
      p = p.trim(); if (!p) return;
      const toks = p.split(/\s+/);
      if (toks.length > 1 && toks.every(function (t) { return /^[가-힣]{2,5}$/.test(t); })) toks.forEach(function (t) { out.push(t); });
      else out.push(p.replace(/\s+/g, ''));
    });
    return out;
  }
  function parseRoster(rows) {
    rows = rows.map(function (r) { return r.map(function (c) { return String(c == null ? '' : c).trim(); }); });
    let start = -1;
    for (let i = 0; i < rows.length; i++) if (/^\d+\s*조?$/.test(rows[i][0] || '')) { start = i; break; }
    if (start < 0) throw new Error('"1조", "2조"처럼 조 번호로 시작하는 줄을 찾지 못했어요. 첫 번째 칸(열)이 조 번호인지 확인해 주세요.');
    const width = Math.max.apply(null, rows.map(function (r) { return r.length; }));
    const colText = []; for (let j = 0; j < width; j++) colText[j] = rows.slice(0, start).map(function (r) { return r[j] || ''; }).join(' ');
    const used = {}, roleCols = ROLE_PAT.map(function (re) { for (let j = 1; j < width; j++) if (!used[j] && re.test(colText[j])) { used[j] = 1; return j; } return -1; });
    let fieldCol = -1; for (let j = 1; j < width; j++) if (/분야|진로/.test(colText[j])) { fieldCol = j; break; }
    const warnings = [];
    if (roleCols.some(function (c) { return c < 0; })) {
      if (width >= 7) { warnings.push('제목 줄에서 역할 열을 모두 찾지 못해 "조 / 분야 / 5개 역할" 순서(3~7번째 열)로 읽었어요. 아래 미리보기를 꼭 확인하세요.'); for (let k = 0; k < 5; k++) roleCols[k] = k + 2; fieldCol = 1; }
      else throw new Error('역할 열(프로젝트 매니저 ~ AI 윤리·소통 담당)을 찾지 못했어요. 제목 줄에 역할 이름이 있는지 확인해 주세요.');
    }
    if (fieldCol < 0) fieldCol = 1;
    const teams = [];
    for (let i = start; i < rows.length; i++) {
      const r = rows[i], no = parseInt(r[0], 10); if (!(no >= 1)) continue;
      const map = {}, order = [];
      roleCols.forEach(function (c, k) { splitNames(r[c]).forEach(function (n) { if (!map[n]) { map[n] = []; order.push(n); } map[n].push(A.schema.roles[k]); }); });
      teams.push({ no: no, field: r[fieldCol] || '', members: order.map(function (n) { return { name: n, roles: map[n] }; }) });
    }
    return { teams: teams, warnings: warnings };
  }
  function rosterHtml() {
    const o = A.ov;
    return '<div class="card"><h2>① 역할표 올리기 (반별)</h2>' +
      '<p class="small">역할표 사진과 같은 모양의 파일(<b>조 · 분야 · ①프로젝트 매니저 … ⑤AI 윤리·소통 담당</b>, 이름은 쉼표로 구분)을 올려요. 엑셀(.xlsx), CSV, 또는 표를 복사해서 붙여넣기 모두 가능합니다. 같은 반을 다시 올리면 <b>조별 내용은 그대로 두고 명단만 갱신</b>돼요.</p>' +
      '<div class="row"><label class="f" for="rcls" style="margin:0">반</label><input id="rcls" type="number" min="1" max="99" style="width:90px" value="1"><input type="file" id="rfile" accept=".csv,.tsv,.txt,.xlsx,.xls"></div>' +
      '<details><summary>또는 표를 복사해 붙여넣기</summary><textarea id="rpaste" placeholder="엑셀·한글 표를 복사해서 여기에 붙여넣으세요"></textarea><button class="btn ghost sm" data-act="rparse-paste">붙여넣은 내용 확인</button></details>' +
      '<div id="rprev"></div></div>' +
      '<div class="card"><h2>② 학번 명부 올리기 (반별)</h2><p class="small">역할표에는 학번이 없어서, <b>학번과 이름이 있는 명부</b>를 따로 올려 이름으로 연결해요. 열 제목에 "학번", "이름"이 있으면 자동으로 찾아요. 학번이 5자리(예: 10101)라면 반 자리도 확인해 줍니다.</p>' +
      '<div class="row"><label class="f" for="icls" style="margin:0">반</label><input id="icls" type="number" min="1" max="99" style="width:90px" value="1"><input type="file" id="ifile" accept=".csv,.tsv,.txt,.xlsx,.xls"></div>' +
      '<details><summary>또는 붙여넣기</summary><textarea id="ipaste" placeholder="학번  이름 (한 줄에 한 명)"></textarea><button class="btn ghost sm" data-act="iparse-paste">붙여넣은 내용 올리기</button></details>' +
      '<div id="iprev"></div><p class="small muted">학번이 비어 있는 학생은 "채점 · 세특 재료" 탭에서 직접 입력할 수도 있어요.</p></div>' +
      '<div class="card"><h2>③ 조 비밀번호 발급</h2><p class="small">비밀번호는 <b>발급하는 이 순간에만 화면에 보여요</b>(시트에는 암호화된 값만 저장). 반드시 CSV로 저장하거나 인쇄해 두세요. 한 번 발급하면 재발급 전까지 유지됩니다.</p>' +
      '<div class="row"><button class="btn" data-act="pw-new">아직 발급 안 된 조만 발급</button><button class="btn ghost" data-act="pw-all">전체 재발급(기존 비밀번호 무효)</button></div>' +
      '<p class="small muted">현재 ' + o.teams.length + '개 조 중 비밀번호 미발급 ' + o.teams.filter(function (t) { return !t.hasPw; }).length + '개 · 학번 누락 학생이 있는 조 ' + o.teams.filter(function (t) { return t.noSid; }).length + '개</p><div id="pwout">' + pwHtml() + '</div></div>';
  }
  function pwHtml() {
    const L = A.lastPw; if (!L) return '';
    return '<div class="banner warn no-print"><b>지금 저장하세요!</b> 이 화면을 벗어나면 비밀번호를 다시 볼 수 없어요(재발급은 가능).</div>' +
      '<div class="row no-print"><button class="btn ghost sm" data-act="pw-csv">CSV로 저장</button><button class="btn ghost sm" data-act="pw-print">쪽지로 인쇄</button></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>반-조</th><th>분야</th><th>비밀번호</th><th>조원</th></tr></thead><tbody>' + L.map(function (x) { return '<tr><td>' + esc(x.cls) + '-' + esc(x.no) + '</td><td>' + esc(x.field) + '</td><td><code style="font-size:1.1rem;font-weight:700">' + esc(x.pw) + '</code></td><td>' + esc(x.members.join(', ')) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div id="slips" class="hide">' + L.map(function (x) { return '<div class="pw-slip card" style="border:1px dashed #666;margin:0 0 10px"><b>' + esc(x.cls) + '반 ' + esc(x.no) + '조 · ' + esc(x.field) + '</b><br>조 비밀번호: <b style="font-size:1.3rem">' + esc(x.pw) + '</b><br><span class="small">로그인: 학번 + 이름 + 이 비밀번호 · 우리 조에게만 알려 주세요.</span></div>'; }).join('') + '</div>';
  }
  async function previewRoster(rows) {
    const cls = $('#rcls').value;
    let res; try { res = parseRoster(rows); } catch (e) { $('#rprev').innerHTML = '<div class="banner bad">' + esc(e.message) + '</div>'; A.roster = null; return; }
    A.roster = { cls: cls, teams: res.teams };
    const warn = res.warnings.slice();
    res.teams.forEach(function (t) { if (t.members.length < 3 || t.members.length > 5) warn.push(t.no + '조 인원이 ' + t.members.length + '명이에요.'); A.schema.roles.forEach(function (r) { if (!t.members.some(function (m) { return m.roles.indexOf(r) >= 0; })) warn.push(t.no + '조에 "' + r + '" 담당이 없어요.'); }); });
    $('#rprev').innerHTML = (warn.length ? '<div class="banner warn"><b>확인이 필요해요</b><ul class="small">' + warn.slice(0, 15).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<h3>미리보기: ' + esc(cls) + '반 · ' + res.teams.length + '개 조</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>조</th><th>분야</th><th>조원 (역할)</th></tr></thead><tbody>' + res.teams.map(function (t) { return '<tr><td>' + t.no + '</td><td>' + esc(t.field) + '</td><td>' + t.members.map(function (m) { return esc(m.name) + ' <span class="muted small">(' + esc(m.roles.map(function (r) { return r.replace(/\(.*\)/, ''); }).join('·')) + ')</span>'; }).join(' / ') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p><button class="btn" data-act="rsend">이 내용으로 ' + esc(cls) + '반 조 만들기 / 갱신</button></p>';
  }
  function parseIds(rows) {
    rows = rows.map(function (r) { return r.map(function (c) { return String(c == null ? '' : c).trim(); }); });
    let hi = -1, sc = -1, nc = -1;
    for (let i = 0; i < Math.min(rows.length, 5); i++) { const a = rows[i].findIndex(function (c) { return /학번/.test(c); }), b = rows[i].findIndex(function (c) { return /^이름$|성명/.test(c); }); if (a >= 0 && b >= 0) { hi = i; sc = a; nc = b; break; } }
    const out = [];
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i]; let sid = '', nm = '';
      if (hi >= 0) { sid = r[sc]; nm = r[nc]; }
      else { r.forEach(function (c) { if (/^\d{3,10}$/.test(c) && !sid) sid = c; else if (/^[가-힣]{2,5}$/.test(c) && !nm) nm = c; }); }
      if (sid && nm) out.push({ sid: sid, name: nm });
    }
    return out;
  }
  async function sendIds(rows) {
    const list = parseIds(rows);
    if (!list.length) { $('#iprev').innerHTML = '<div class="banner bad">학번·이름을 찾지 못했어요. 열 제목이 "학번", "이름"인지 확인해 주세요.</div>'; return; }
    const r = await call('importIds', { cls: $('#icls').value, rows: list });
    $('#iprev').innerHTML = '<div class="banner ok">학번 ' + r.matched + '명을 연결했어요 (명부 ' + list.length + '명 중).</div>' +
      (r.unmatched.length ? '<div class="banner warn"><b>역할표에 없는 이름</b> ' + esc(r.unmatched.join(', ')) + '</div>' : '') +
      (r.ambiguous.length ? '<div class="banner warn"><b>같은 반에 이름이 겹쳐 연결하지 못함</b> ' + esc(r.ambiguous.join(', ')) + ' → 채점 탭에서 직접 입력</div>' : '') +
      (r.missing.length ? '<div class="banner warn"><b>아직 학번이 없는 학생</b> ' + esc(r.missing.join(', ')) + '</div>' : '') +
      (r.warnings.length ? '<div class="banner warn"><ul class="small">' + r.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' : '');
  }

  /* ───────── 채점 ───────── */
  function scoreShellHtml() {
    const o = A.ov;
    if (!o.teams.length) return '<div class="card">먼저 명단을 올려 주세요.</div>';
    const cur = A.team && A.team.team ? A.team.team.tid : '';
    return '<div class="card"><div class="row"><label class="f" for="tsel" style="margin:0">조 선택</label><select id="tsel" style="width:auto"><option value="">선택하세요</option>' + o.teams.map(function (t) { return '<option value="' + esc(t.tid) + '"' + (t.tid === cur ? ' selected' : '') + '>' + esc(t.cls) + '반 ' + esc(t.no) + '조 · ' + esc(t.field) + (t.status === '제출완료' ? ' (제출)' : '') + '</option>'; }).join('') + '</select>' +
      '<button class="btn ghost sm" data-act="vall">전체 조 가상 채점 → 채점표에 반영</button></div>' +
      '<p class="small muted">제출한 조 중 <b>아직 점수를 저장하지 않은 항목</b>에만 가상 점수를 채워 채점표에 나타냅니다. 이미 저장한 점수는 바뀌지 않고, 조를 골라 언제든 고칠 수 있어요.</p>' +
      '<p class="small muted">가상 채점은 <b>글의 형식·완성도</b>(글자 수, 필수 항목, 문제 유형과 모델·지표의 짝, 테스트 데이터 사용 여부 등)만 규칙으로 점검한 <b>제안</b>이에요. 내용이 정확한지는 판단하지 못하므로 최종 점수는 선생님이 정합니다.</p></div><div id="tdetail"></div>';
  }
  async function loadTeam(tid) {
    if (!tid) { $('#tdetail').innerHTML = ''; A.team = null; return; }
    $('#tdetail').innerHTML = '<p class="muted">불러오는 중…</p>';
    A.team = await call('adminTeam', { tid: tid });
    $('#tdetail').innerHTML = teamHtml(A.team);
  }
  function teamHtml(d) {
    const t = d.team, E = A.schema.elems;
    let h = '<div class="card"><h2>' + esc(t.cls) + '반 ' + esc(t.no) + '조 · ' + esc(t.field) + ' ' + (t.status === '제출완료' ? '<span class="badge ok">제출 ' + esc(t.submitAt) + '</span>' : '<span class="badge">작성 중</span>') + '</h2><p class="small"><button class="btn sm ghost" data-view="' + esc(t.tid) + '">학생 작업 화면 보기(읽기 전용)</button> 작성 진행률 ' + t.progress + '% ' + (t.reportId ? '· <a target="_blank" rel="noopener" href="' + esc(PJ.reportLink(t.reportId)) + '">보고서 열기</a>' : '· 아직 보고서 없음') + '</p></div>';
    h += '<div class="card"><h2>조 점수 (기획안 · 전처리 · 모델 생성 · 모델 평가)</h2>';
    E.forEach(function (e) {
      const r = A.schema.rubric[e], v = d.virtual[e], ts = d.teamScore[e];
      h += '<div class="vs" data-e="' + e + '"><h3>' + esc(r.name) + ' <span class="badge brand">가상 채점 ' + '<span class="score">' + v.score + '</span>/' + r.max + '</span> <span class="small muted">충족 ' + v.passCount + '/' + v.total + '</span></h3>' +
        '<ul class="chk">' + v.checks.map(function (c) { return '<li class="' + (c.pass ? '' : 'no') + '">' + esc(c.label) + '<small>' + esc(c.detail) + '</small></li>'; }).join('') + '</ul>' +
        (v.flags.length ? '<div class="banner warn small">' + v.flags.map(function (f) { return '⚠ ' + esc(f); }).join('<br>') + '</div>' : '') +
        '<p class="small muted">산정 규칙: ' + esc(v.rule) + '</p>' +
        '<div><b class="small">교사 채점</b>' + ((ts.reason || '').indexOf('가상 채점 자동 적용') === 0 ? ' <span class="badge warn">가상 점수 자동 적용됨 — 다르면 바꾸고 저장</span>' : '') + ' <button class="btn sm ghost" data-use="' + e + '" data-v="' + v.score + '">가상 점수 적용</button></div>' +
        r.levels.map(function (l) { return '<label class="lv' + (ts.score === l.score ? ' sel' : '') + '"><input type="radio" name="lv_' + e + '" value="' + l.score + '"' + (ts.score === l.score ? ' checked' : '') + '><b>' + l.score + '점</b> <span class="small">' + esc(l.text) + '</span></label>'; }).join('') +
        '<label class="f small" for="rs_' + e + '">점수 사유 (선택, 시트에 기록)</label><input type="text" id="rs_' + e + '" value="' + esc(ts.reason || '') + '"></div>';
    });
    h += '<button class="btn" data-act="save-team">조 점수 저장</button></div>';

    h += '<div class="card"><h2>학생별 (개인 조정 · 결석 · 동료평가 환산)</h2><p class="small muted">조 점수에서 달라지는 학생만 "개인 조정"을 고르세요(비워 두면 조 점수 그대로). 조정하면 <b>사유가 꼭 필요</b>해요. 결석 학생은 기본 점수(' + d.base + '점)가 적용됩니다. 동료평가 환산(0~20)은 기준이 정해지면 직접 입력해요.</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>이름 / 역할</th><th>학번</th><th>활동 기록</th><th>개인 조정</th><th>결석</th><th>조정 사유</th><th>동료평가</th><th>합계</th><th></th></tr></thead><tbody>' +
      d.members.map(function (m, i) {
        return '<tr data-m="' + i + '" data-name="' + esc(m.name) + '"><td><b>' + esc(m.name) + '</b><br><span class="small muted">' + esc(m.roles.map(function (r) { return r.replace(/\(.*\)/, ''); }).join('·')) + '</span></td>' +
          '<td><input type="text" class="sid" value="' + esc(m.sid) + '" style="width:92px" inputmode="numeric" aria-label="' + esc(m.name) + ' 학번"></td>' +
          '<td class="small">저장 ' + m.stat.saves + '회<br>+' + m.stat.chars + '자<br>' + esc(m.stat.last || '-') + '</td>' +
          '<td>' + E.map(function (e) { return '<div class="small">' + esc(A.schema.elemNames[e]) + ' <select class="adj" data-e="' + e + '" style="width:auto;padding:2px"><option value="">조 점수</option>' + A.schema.rubric[e].levels.map(function (l) { return '<option value="' + l.score + '"' + (m.adj[e] === l.score ? ' selected' : '') + '>' + l.score + '</option>'; }).join('') + '</select></div>'; }).join('') + '</td>' +
          '<td><input type="checkbox" class="abs"' + (m.absent ? ' checked' : '') + ' aria-label="' + esc(m.name) + ' 결석"></td>' +
          '<td><input type="text" class="rsn" value="' + esc(m.adjReason || '') + '" style="min-width:140px"></td>' +
          '<td class="small">원점수 ' + esc(m.peerRaw === '' || m.peerRaw == null ? '-' : m.peerRaw) + (m.peerN ? ' (' + m.peerN + '건)' : '') + '<br>환산 <input type="number" class="peer" min="0" max="20" step="0.1" value="' + (m.peerScaled == null ? '' : m.peerScaled) + '" style="width:70px"></td>' +
          '<td><b>' + (m.eff.total == null ? '-' : m.eff.total) + '</b>' + (m.eff.ded > 0 ? '<br><span class="small" style="color:#b3261e">이해도 점검 −' + m.eff.ded + '점 반영</span>' : '') + '<br><span class="badge ' + (m.absent ? 'bad' : m.eff.complete ? 'ok' : 'warn') + '">' + (m.absent ? '결석' : m.eff.complete ? '완료' : '채점 중') + '</span></td>' +
          '<td><button class="btn sm" data-save-stu="' + i + '">저장</button></td></tr>';
      }).join('') + '</tbody></table></div></div>';

    h += '<div class="card"><h2>세특 · 빠른 이해 재료 (교사용)</h2>' +
      '<div class="banner warn small"><b>꼭 읽어 주세요.</b> 학교생활기록부 기재요령상 <b>학생이 직접 쓴 글을 그대로 옮기지 말고</b> 교사가 관찰한 구체적 활동·변화를 중심으로 작성하세요. 기관명·상호명·강사명·대학명 등은 쓸 수 없고, 글자 수·문장 종결·최신 개정 사항은 <b>해당 학년도 기재요령에서 직접 확인</b>해야 합니다(이 도구는 확인하지 않았어요). 아래 "주의 단어"는 간단한 규칙으로 찾은 것이라 놓치는 경우가 있어요.</div>' +
      '<div class="banner info small"><b>조 한눈에 보기</b><br>SDGs: ' + esc(d.members[0] ? d.members[0].material.facts.sdg || '-' : '-') + ' · 문제 유형: ' + esc(d.members[0] ? d.members[0].material.facts.mlType || '-' : '-') + ' · 모델: ' + esc(d.members[0] ? d.members[0].material.facts.algos || '-' : '-') + ' · 성능 수치: ' + esc(d.members[0] ? d.members[0].material.facts.metric || '-' : '-') + '</div>' +
      d.members.map(function (m) {
        return '<details><summary>' + esc(m.name) + ' <span class="muted small">(' + esc(m.roles.join(' · ')) + ')</span>' + (m.material.flags.length ? ' <span class="badge bad">주의 단어 ' + m.material.flags.length + '</span>' : '') + '</summary>' +
          '<p class="small"><b>본인이 쓴 "내가 한 일"</b><br>' + (m.contribDo ? esc(m.contribDo).replace(/\n/g, '<br>') : '<span class="muted">작성 안 함</span>') + '</p>' +
          '<p class="small"><b>본인이 쓴 "배운 점·느낀 점"</b><br>' + (m.contribLearn ? esc(m.contribLearn).replace(/\n/g, '<br>') : '<span class="muted">작성 안 함</span>') + '</p>' +
          (m.material.flags.length ? '<div class="banner bad small"><b>기재 금지 가능성이 있는 단어:</b> ' + m.material.flags.map(esc).join(', ') + '</div>' : '') +
          '<p class="small"><b>뼈대 문장(참고용)</b></p><textarea readonly style="min-height:80px">' + esc(m.material.skeleton) + '</textarea> <button class="btn sm ghost" data-copy="' + esc(m.material.skeleton) + '">복사</button></details>';
      }).join('') + '</div>';

    h += '<div class="card"><h2>학생이 쓴 전체 내용</h2><details><summary>펼쳐서 확인</summary>' + d.fields.map(function (f) {
      if (f.type === 'file') return '<p class="small"><b>' + esc(f.label) + '</b><br>' + (f.file ? '<a target="_blank" rel="noopener" href="' + esc(f.file.view) + '">' + esc(f.file.name) + '</a>' : '<span class="muted">없음</span>') + '</p>';
      const n = PJ.countChars(f.val);
      return '<p class="small"><b>' + f.page + '단계 · ' + esc(f.label) + '</b>' + (f.min ? ' <span class="badge ' + (n >= f.min ? 'ok' : 'warn') + '">' + n + '/' + f.min + '자</span>' : '') + '<br>' + (f.val ? esc(f.val).replace(/\n/g, '<br>') : '<span class="muted">비어 있음</span>') + '</p>';
    }).join('') + '</details></div>';
    return h;
  }
  const saveTeam = guard(async function () {
    const tid = A.team.team.tid, scores = {};
    A.schema.elems.forEach(function (e) { const r = $('input[name="lv_' + e + '"]:checked'); let rs = $('#rs_' + e).value; if (rs.indexOf('가상 채점 자동 적용') === 0) rs = '가상 채점 기준 (교사 확인)'; scores[e] = { score: r ? Number(r.value) : null, reason: rs }; });
    await call('saveTeamScore', { tid: tid, scores: scores }); toast('조 점수를 저장했어요', 'ok'); await loadTeam(tid);
  });
  const saveStu = guard(async function (i) {
    const tr = $('tr[data-m="' + i + '"]'), tid = A.team.team.tid, name = tr.dataset.name, adj = {};
    $$('.adj', tr).forEach(function (s) { adj[s.dataset.e] = s.value === '' ? null : Number(s.value); });
    const sid = $('.sid', tr).value.trim(), m = A.team.members[i];
    if (sid !== String(m.sid || '')) await call('setStudent', { tid: tid, name: name, sid: sid });
    await call('saveStudentScore', { tid: tid, name: name, absent: $('.abs', tr).checked, adj: adj, reason: $('.rsn', tr).value, peerScaled: $('.peer', tr).value === '' ? null : Number($('.peer', tr).value) });
    toast(name + ' 저장 완료', 'ok'); await loadTeam(tid);
  });

  /* ───────── 채점표 ───────── */
  // 채점표: 칸이 많아서 제목은 두 줄로, 역할은 한 줄에 하나씩 보여 준다 (CSV 는 원래 이름 그대로)
  function thLabel(h) { return esc(h).replace(h.indexOf(' ') >= 0 ? ' ' : '(', h.indexOf(' ') >= 0 ? '<br>' : '<br>('); }
  function tableHtml() {
    const t = A.table; if (!t) return '';
    const cell = function (h, v) { return h === '역할' ? String(v).split(',').map(function (x) { return esc(x.trim()); }).join('<br>') : esc(v); };
    return '<div class="card"><div class="row"><h2 class="grow" style="margin:0">채점표 (구글 시트 "채점표" 탭과 같은 내용)</h2><button class="btn ghost sm" data-act="tcsv">CSV로 저장</button></div><p class="small muted">조 점수 + 개인 조정 + 동료평가 환산을 합친 뒤 이해도 차감(20 − 이해도 점검 점수)을 뺀 학생별 점수예요. 이해도 칸이 비어 있으면 아직 채점 전이라 차감되지 않은 학생입니다. "채점 중"은 아직 빈 항목이 있다는 뜻입니다.</p><div class="tbl-wrap"><table class="tbl score-tbl"><thead><tr>' + t.headers.map(function (h) { return '<th data-h="' + esc(h) + '">' + thLabel(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + t.rows.map(function (r) { return '<tr>' + t.headers.map(function (h) { return '<td data-h="' + esc(h) + '">' + cell(h, r[h] === undefined || r[h] === null ? '' : r[h]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>';
  }

  /* ───────── 동료평가 가져오기 ───────── */
  /* ── 동료평가 집계 (구글 폼 응답 + 교사 40 · 조원 30 · 반 친구 30) ── 계산은 assets/peer-calc.js, 저장은 서버(Peer.gs) ── */
  const fmt = function (v) { return v == null || v === '' ? '-' : String(v); };
  const r2 = function (x) { return Math.round(x * 100) / 100; };
  function peerHtml() {
    return '<div id="pfhead"><div class="card"><p class="muted">저장된 동료평가 자료를 불러오는 중…</p></div></div><div id="pfbody"></div>' +
      '<details class="card"><summary><b>다른 형식의 파일 가져오기</b> <span class="small muted">(평가자·평가받은 학생·점수 열을 직접 고르는 기존 방식 · 채점표 원점수에 저장)</span></summary>' + peerLegacyHtml() + '</details>';
  }
  /* 탭을 열 때마다 서버에 저장된 응답·교사 점수·설정을 불러와 바로 보여줘요 (다시 올릴 필요 없음) */
  const pfInit = guard(async function () {
    let d;
    try { d = await call('peerGet'); }
    catch (e) { if (/알 수 없는 요청/.test(e.message)) { $('#pfhead').innerHTML = '<div class="banner bad">서버에 동료평가 저장 기능(Peer.gs)이 아직 없어요. 안내 문서의 "동료평가 저장 기능 추가" 단계를 먼저 해 주세요.</div>'; return; } throw e; }
    const t = await call('scoreTable');
    if (A.tab !== 'peer') return;
    A.pf = { table: d.exists ? d.table : null, meta: d.exists ? d.meta : null, teacher: d.teacher || [], cfg: d.cfg, cls: '', q: '', res: null, fin: null,
      roster: (t.rows || []).map(function (x) { return { cls: String(x['반']), no: String(x['조']), sid: String(x['학번'] || ''), name: String(x['이름'] || '') }; }) };
    pfRender();
  });
  function pfOptsHtml() {
    const o = A.pf.opts || { self: true, own: true, last: true };
    return '<div class="opts" style="margin:6px 0 10px"><label><input type="checkbox" id="pf_self"' + (o.self ? ' checked' : '') + '> 자기 자신을 평가한 줄 제외</label><label><input type="checkbox" id="pf_own"' + (o.own ? ' checked' : '') + '> 자기 조를 평가한 발표 평가 제외</label><label><input type="checkbox" id="pf_last"' + (o.last ? ' checked' : '') + '> 같은 학번이 여러 번 제출하면 마지막 응답만 사용</label></div>';
  }
  function pfHeadHtml() {
    const pf = A.pf, m = pf.meta, saved = !!(pf.table && m);
    return '<div class="card"><h2>동료평가 집계 (구글 폼 응답 파일)</h2>' +
      (saved ? '<div class="banner ok"><b>저장된 응답 자료가 있어요.</b> ' + esc(m.fileName || '(파일 이름 없음)') + ' · 응답 ' + esc(m.rows) + '줄 · 저장 ' + esc(m.uploadedAt) + '<br><span class="small">이 페이지에 들어올 때마다 자동으로 불러와 계산해요. 다시 올릴 필요가 없어요. 응답이 더 모이면 아래에서 새 파일로 바꿔 주세요.</span></div>'
        : '<p class="small">구글 폼 <b>[응답] → 스프레드시트 → 파일 → 다운로드(.xlsx 또는 .csv)</b> 한 파일을 올리면 서버에 저장돼요. 한 번 올리면 다음부터는 자동으로 불러와 계산해요.</p>') +
      pfOptsHtml() +
      '<details' + (saved ? '' : ' open') + '><summary><b>' + (saved ? '새 파일로 바꾸기' : '응답 파일 올리기') + '</b></summary><p><input type="file" id="pffile" accept=".csv,.tsv,.txt,.xlsx,.xls"> <details style="display:inline-block"><summary>붙여넣기</summary><textarea id="pfpaste" placeholder="응답 시트를 전체 복사해서 붙여넣기"></textarea><button class="btn ghost sm" data-act="pf-paste">확인</button></details></p></details>' +
      (saved ? '<p style="margin-top:8px"><button class="btn ghost sm" data-act="pf-del">저장된 자료 삭제</button></p>' : '') + '</div>';
  }
  async function pfUpload(table, fileName) {
    if (!table || table.length < 2) throw new Error('데이터 줄이 부족해요.');
    const rows = table.map(function (r) { return r.map(function (c) { return c == null ? '' : String(c); }); });
    PeerCalc.analyze(rows, [], {});   // 설문 구조가 맞는지 먼저 확인 (아니면 안내 문구와 함께 멈춤)
    const r = await call('peerSave', { fileName: fileName, table: rows });
    A.pf.table = rows; A.pf.meta = r.meta; toast('응답 ' + r.meta.rows + '줄을 서버에 저장했어요. 다음부터는 다시 올리지 않아도 돼요.', 'ok');
    pfRender();
  }
  function pfRender() {
    const pf = A.pf; if (!pf) return;
    $('#pfhead').innerHTML = pfHeadHtml();
    if (!pf.roster.length) { $('#pfbody').innerHTML = '<div class="banner bad">등록된 학생이 없어요. "명단 · 비밀번호" 탭에서 명단을 먼저 올려 주세요.</div>'; return; }
    if (!pf.table) { $('#pfbody').innerHTML = ''; return; }
    pfRun();
  }
  function pfRun() {
    const pf = A.pf; if (!pf || !pf.table) return;
    const oe = $('#pf_self'); if (oe) pf.opts = { self: $('#pf_self').checked, own: $('#pf_own').checked, last: $('#pf_last').checked };
    const o = pf.opts || { self: true, own: true, last: true };
    try { pf.res = PeerCalc.analyze(pf.table, pf.roster.map(function (m) { return { cls: m.cls, no: m.no, sid: m.sid, name: m.name }; }), { excludeSelf: o.self, excludeOwnTeam: o.own, lastOnly: o.last }); }
    catch (e) { pf.res = null; $('#pfbody').innerHTML = '<div class="banner bad">' + esc(e.message) + '</div>'; return; }
    const R = pf.res, N = R.notes, classes = Array.from(new Set(R.students.map(function (s) { return s.cls; }))).sort(function (a, b) { return Number(a) - Number(b); });
    const warn = [];
    if (N.evalUnmatched.length) warn.push('<b>명단에서 찾지 못한 응답자 ' + N.evalUnmatched.length + '명</b> (학번을 잘못 쓴 경우) — ' + esc(N.evalUnmatched.slice(0, 20).join(', ')));
    if (N.targetUnmatched.length) warn.push('<b>평가할 조원 이름을 찾지 못한 ' + N.targetUnmatched.length + '건</b> — ' + esc(N.targetUnmatched.slice(0, 20).join(' / ')));
    if (N.teamMismatch.length) warn.push('<b>폼에 쓴 조와 명단의 조가 다른 응답 ' + N.teamMismatch.length + '건</b> (명단 기준으로 계산) — ' + esc(N.teamMismatch.slice(0, 12).join(', ')));
    if (N.badTeam) warn.push('명단에 없는 조를 평가한 발표 평가 ' + N.badTeam + '건은 제외했어요.');
    $('#pfbody').innerHTML = '<div class="banner info small"><b>응답 ' + N.rows + '줄 중 ' + N.used + '명의 응답을 반영</b>했어요. 조원 평가 ' + N.memberRatings + '건 · 발표 평가 ' + N.presRatings + '건' +
      (N.dup ? ' · 같은 학번 중복 ' + N.dup + '건(마지막 응답만 사용)' : '') + (N.selfSkipped ? ' · 본인 평가 제외 ' + N.selfSkipped + '건' : '') + (N.ownTeamSkipped ? ' · 자기 조 발표 평가 제외 ' + N.ownTeamSkipped + '건' : '') + '</div>' +
      warn.map(function (w) { return '<div class="banner warn small">' + w + '</div>'; }).join('') +
      '<div id="pfcfg"></div><div id="pfteach"></div>' +
      '<div class="row" style="align-items:end;margin:10px 0"><div><label class="f small" for="pfcls">반 보기</label><select id="pfcls"><option value="">전체 반</option>' + classes.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '반</option>'; }).join('') + '</select></div>' +
      '<div><label class="f small" for="pfq">학생 찾기 (이름·학번)</label><input id="pfq" type="search" placeholder="예: 홍길동 또는 10105"></div></div>' +
      '<div id="pftables"></div>';
    $('#pfcls').value = pf.cls; $('#pfq').value = pf.q;
    pfCfgRender(); pfTeachRender(); pfTables();
  }
  /* 반영 비율 · 만점 · 20점 환산 급간 */
  function pfCfgRender() {
    const c = A.pf.cfg, bands = c.bands.slice().sort(function (a, b) { return b.min - a.min; });
    $('#pfcfg').innerHTML = '<details class="card"><summary><b>반영 비율 · 급간 기준</b> <span class="small muted">교사 ' + c.wTeacher + '% · 조원 ' + c.wMate + '% · 반 친구 ' + c.wClass + '% · 급간 ' + bands.length + '단계 (눌러서 바꾸기)</span></summary>' +
      '<p class="small">평가마다 만점이 달라서, 각 평가를 <b>자기 만점으로 나눈 비율(%)</b>로 맞춘 뒤 아래 비율대로 합쳐요. 종합(%)이 어느 급간에 들어가는지로 <b>동료평가 환산(20점)</b>이 정해져요.</p>' +
      '<div class="row"><div><label class="f small">교사 평가 반영(%)</label><input type="number" id="pf_wt" min="0" max="100" value="' + c.wTeacher + '"></div><div><label class="f small">조원 평가 반영(%)</label><input type="number" id="pf_wm" min="0" max="100" value="' + c.wMate + '"></div><div><label class="f small">반 친구 평가 반영(%)</label><input type="number" id="pf_wc" min="0" max="100" value="' + c.wClass + '"></div></div>' +
      '<div class="row" style="margin-top:8px"><div><label class="f small">교사 평가 만점(점)</label><input type="number" id="pf_mt" min="1" value="' + c.teacherMax + '"></div><div><label class="f small">조원 평가 만점(점, 한 명이 한 조원에게)</label><input type="number" id="pf_mm" min="1" value="' + c.mateMax + '"></div><div><label class="f small">반 친구 평가 만점(점, 한 조를 평가할 때 4문항 합)</label><input type="number" id="pf_mc" min="1" value="' + c.classMax + '"></div></div>' +
      '<h4 style="margin:14px 0 6px">20점 환산 급간</h4><p class="small muted">종합(%)이 <b>기준 이상</b>이면 그 점수를 줘요. 맨 아래 급간의 기준은 0%여야 해요. (평가 기준표의 20 · 16 · 12 · 8점 단계를 기본값으로 했어요)</p>' +
      '<table class="tbl" style="max-width:520px"><thead><tr><th>종합 비율(%) 이상</th><th>환산 점수(0~20)</th><th></th></tr></thead><tbody>' +
      bands.map(function (b, i) { return '<tr><td><input type="number" class="pf-bmin" min="0" max="100" step="0.1" value="' + b.min + '" style="width:90px"></td><td><input type="number" class="pf-bsc" min="0" max="20" step="0.5" value="' + b.score + '" style="width:90px"></td><td><button class="btn ghost sm" data-act="pf-band-del" data-i="' + i + '">삭제</button></td></tr>'; }).join('') + '</tbody></table>' +
      '<p style="margin-top:8px"><button class="btn ghost sm" data-act="pf-band-add">급간 추가</button> <button class="btn sm" data-act="pf-cfg-save">비율·급간 저장</button> <button class="btn ghost sm" data-act="pf-cfg-reset">기본값으로</button></p></details>';
  }
  function pfCfgRead() {
    const num = function (id) { return Number($('#' + id).value); };
    return { wTeacher: num('pf_wt'), wMate: num('pf_wm'), wClass: num('pf_wc'), teacherMax: num('pf_mt'), mateMax: num('pf_mm'), classMax: num('pf_mc'),
      bands: $$('#pfcfg tbody tr').map(function (tr) { return { min: Number($('.pf-bmin', tr).value), score: Number($('.pf-bsc', tr).value) }; }) };
  }
  const pfCfgSave = guard(async function (cfg) {
    const r = await call('peerSaveCfg', { cfg: cfg || pfCfgRead() });
    A.pf.cfg = r.cfg; toast('비율과 급간을 저장했어요.', 'ok'); pfCfgRender(); pfTeachRender(); pfTables();
  });
  /* 교사 평가 점수 (조별) */
  function pfTeachRender() {
    const pf = A.pf, R = pf.res, tmap = {};
    pf.teacher.forEach(function (t) { tmap[t.cls + '|' + t.no] = t; });
    const done = R.teams.filter(function (t) { const x = tmap[t.cls + '|' + t.no]; return x && x.score != null; }).length;
    $('#pfteach').innerHTML = '<details class="card"' + (done < R.teams.length ? ' open' : '') + '><summary><b>교사 평가 점수 입력 (조별)</b> <span class="small muted">' + done + ' / ' + R.teams.length + '개 조 입력됨</span></summary>' +
      '<p class="small">조별 발표를 보고 선생님이 준 점수예요. 만점 <b>' + pf.cfg.teacherMax + '점</b> 기준으로 입력하면 자동 저장돼요. (만점은 위 "반영 비율 · 급간 기준"에서 바꿀 수 있어요)</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>반</th><th>조</th><th>교사 점수 (0~' + pf.cfg.teacherMax + ')</th><th>메모</th></tr></thead><tbody>' +
      R.teams.map(function (t) { const x = tmap[t.cls + '|' + t.no] || {}; return '<tr data-cls="' + esc(t.cls) + '" data-no="' + esc(t.no) + '"><td>' + esc(t.cls) + '반</td><td>' + esc(t.no) + '조</td><td><input type="number" class="pf-t" min="0" max="' + pf.cfg.teacherMax + '" step="0.5" value="' + (x.score == null ? '' : x.score) + '" style="width:90px"></td><td><input type="text" class="pf-tm" maxlength="100" value="' + esc(x.memo || '') + '" style="width:100%;min-width:160px"></td></tr>'; }).join('') + '</tbody></table></div></details>';
  }
  const pfTeachSave = guard(async function () {
    const items = $$('#pfteach tbody tr').map(function (tr) { const v = $('.pf-t', tr).value; return { cls: tr.dataset.cls, no: tr.dataset.no, score: v === '' ? null : Number(v), memo: $('.pf-tm', tr).value }; });
    await call('peerSaveTeacher', { items: items });
    A.pf.teacher = items; toast('교사 점수를 저장했어요.', 'ok');
    const sm = $('#pfteach summary .muted'); if (sm) sm.textContent = items.filter(function (x) { return x.score != null; }).length + ' / ' + items.length + '개 조 입력됨';
    pfTables();
  });
  /* 결과 표 */
  function pfTables() {
    const pf = A.pf, R = pf && pf.res; if (!R) return;
    pf.fin = PeerCalc.finalize(R, pf.teacher, pf.cfg);
    const inCls = function (x) { return !pf.cls || x.cls === pf.cls; }, q = pf.q.trim().toLowerCase();
    const hit = function (s) { return inCls(s) && (!q || s.name.toLowerCase().indexOf(q) >= 0 || s.sid.indexOf(q) >= 0); };
    const c = pf.cfg;
    // ① 최종 동료평가 점수
    const fin = pf.fin.filter(hit), nFull = pf.fin.filter(function (f) { return f.complete; }).length;
    let h = '<div class="card"><h3>① 최종 동료평가 점수 (20점 환산)</h3><p class="small muted">종합(%) = 교사 평가 ' + c.wTeacher + '% + 조원 평가 ' + c.wMate + '% + 반 친구 평가 ' + c.wClass + '%. 각 평가는 자기 만점(교사 ' + c.teacherMax + '점 · 조원 ' + c.mateMax + '점 · 반 친구 ' + c.classMax + '점)으로 나눈 비율로 맞춰서 합쳐요.</p>' +
      '<div class="banner ' + (nFull === pf.fin.length ? 'ok' : 'warn') + ' small">세 평가가 모두 있는 학생 <b>' + nFull + ' / ' + pf.fin.length + '명</b>' + (nFull < pf.fin.length ? ' — 나머지는 "비고"에서 빠진 평가를 확인하세요 (교사 점수를 입력하거나 응답이 더 모이면 채워져요).' : '') + '</div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>학번</th><th>반</th><th>조</th><th>이름</th><th>교사 평가(%)</th><th>조원 평가(%)</th><th>반 친구 평가(%)</th><th>종합(%)</th><th>환산(20점)</th><th>비고</th></tr></thead><tbody>' +
      (fin.length ? fin.map(function (f) {
        return '<tr><td>' + esc(f.sid || '-') + '</td><td>' + esc(f.cls) + '</td><td>' + esc(f.no) + '</td><td><b>' + esc(f.name) + '</b></td><td>' + fmt(f.teacher) + '</td><td>' + fmt(f.mate) + '</td><td>' + fmt(f.klass) + '</td><td>' + fmt(f.pct) + '</td><td><b>' + fmt(f.scaled) + '</b></td><td>' + (f.complete ? '' : '<span class="badge warn">' + esc(f.missing.join('·') || '평가 없음') + ' 없음</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="10" class="muted">조건에 맞는 학생이 없어요.</td></tr>') + '</tbody></table></div>' +
      '<p style="margin-top:10px"><label class="small"><input type="checkbox" id="pf_part"> 평가가 빠진 학생도 있는 것끼리 계산해서 반영</label></p>' +
      '<p><button class="btn" data-act="pf-apply">채점표에 반영 (원점수 · 환산 20점)</button> <button class="btn ghost sm" data-act="pf-csv-f">최종 점수 CSV</button> <button class="btn ghost sm" data-act="pf-csv-t">조별 합계 CSV</button> <button class="btn ghost sm" data-act="pf-csv-s">학생별 합계 CSV</button> <button class="btn ghost sm" data-act="pf-csv-c">발표 의견 CSV</button></p>' +
      '<p class="small muted">채점표의 "동료평가 원점수"에는 종합(%)이, "동료평가 환산(20)"에는 위 환산 점수가 들어가요. 다시 반영하면 새 값으로 바뀌어요.</p></div>';
    // ② 반별 조 합계
    const teams = R.teams.filter(inCls), clsList = Array.from(new Set(teams.map(function (t) { return t.cls; })));
    h += '<div class="card"><h3>② 반별 조 합계</h3><p class="small muted">조원 평가 합계 = 그 조 학생들이 받은 점수(1~3점)의 총합. 발표 평가 합계 = 다른 조들이 준 4문항(각 1~4점, 한 번에 최대 16점)의 총합. 평가한 조 수가 달라 합계만으로는 불공평할 수 있어 <b>건당 평균</b>과 순위도 같이 보여요.</p>';
    clsList.forEach(function (cl) {
      const ts = teams.filter(function (t) { return t.cls === cl; }), sum = function (k) { return ts.reduce(function (a, t) { return a + t[k]; }, 0); };
      h += '<h4 style="margin:14px 0 6px">' + esc(cl) + '반</h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>조</th><th>인원</th><th>조원 평가 합계</th><th>조원 평가 건수</th><th>발표 평가 합계</th><th>발표 평가 건수</th><th>발표 건당 평균(16점)</th>' + PeerCalc.ITEMS.map(function (it) { return '<th>' + esc(it.label) + '(4점)</th>'; }).join('') + '<th>순위</th></tr></thead><tbody>' +
        ts.map(function (t) {
          return '<tr><td><b>' + esc(t.no) + '조</b></td><td>' + t.size + '</td><td><b>' + t.memSum + '</b></td><td>' + t.memN + '</td><td><b>' + t.presSum + '</b></td><td>' + (t.presN || '<span class="badge warn">0</span>') + '</td><td>' + fmt(t.presAvg) + '</td>' +
            t.itemAvg.map(function (v) { return '<td>' + fmt(v) + '</td>'; }).join('') + '<td>' + (t.rank ? (t.rank === 1 ? '<span class="badge ok">1위</span>' : t.rank + '위') : '-') + '</td></tr>';
        }).join('') + '<tr style="background:#f7fafb"><td><b>반 전체</b></td><td>' + sum('size') + '</td><td><b>' + r2(sum('memSum')) + '</b></td><td>' + sum('memN') + '</td><td><b>' + r2(sum('presSum')) + '</b></td><td>' + sum('presN') + '</td><td colspan="6"></td></tr></tbody></table></div>';
    });
    h += '</div>';
    // ③ 학생별 (학번순)
    const stu = R.students.filter(hit);
    h += '<div class="card"><h3>③ 학생별 받은 조원 평가 (학번순)</h3><p class="small muted">조원이 준 점수(1~3점)를 모두 더한 값이에요. "받은 평가 수"가 조원 수−1보다 적으면 노란 표시가 떠요(아직 평가하지 않은 조원이 있다는 뜻).</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>학번</th><th>반</th><th>조</th><th>이름</th><th>받은 평가 수</th><th>합계</th><th>평균</th><th>3점</th><th>2점</th><th>1점</th><th>확인</th></tr></thead><tbody>' +
      (stu.length ? stu.map(function (s) {
        const flags = [];
        if (!s.responded) flags.push('<span class="badge">미응답</span>');
        if (s.n < s.expected) flags.push('<span class="badge warn">평가 부족</span>');
        if (s.min != null && s.min <= 1) flags.push('<span class="badge bad">최하점 받음</span>');
        return '<tr><td>' + esc(s.sid || '-') + '</td><td>' + esc(s.cls) + '</td><td>' + esc(s.no) + '</td><td><b>' + esc(s.name) + '</b></td><td>' + s.n + ' / ' + s.expected + '</td><td><b>' + (s.n ? r2(s.sum) : '-') + '</b></td><td>' + fmt(s.avg) + '</td><td>' + (s.dist[3] || 0) + '</td><td>' + (s.dist[2] || 0) + '</td><td>' + (s.dist[1] || 0) + '</td><td>' + flags.join(' ') + '</td></tr>';
      }).join('') : '<tr><td colspan="11" class="muted">조건에 맞는 학생이 없어요.</td></tr>') + '</tbody></table></div></div>';
    // ④ 확인할 내용
    const nr = R.notResponded.filter(inCls);
    h += '<div class="card"><h3>④ 확인할 내용</h3>' +
      '<details' + (nr.length ? ' open' : '') + '><summary><b>설문에 응답하지 않은 학생 ' + nr.length + '명</b></summary><p class="small">' + (nr.length ? esc(nr.map(function (s) { return s.cls + '반 ' + s.no + '조 ' + s.name + '(' + (s.sid || '학번 없음') + ')'; }).join(', ')) : '모두 응답했어요.') + '</p></details>';
    const lr = R.lowReasons.filter(inCls);
    h += '<details><summary><b>최하점 사유 ' + lr.length + '건</b> <span class="small muted">(교사만 볼 수 있어요)</span></summary>' + (lr.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>평가한 학생</th><th>최하점을 준 대상</th><th>사유</th></tr></thead><tbody>' + lr.map(function (x) { return '<tr><td>' + esc(x.cls) + '반 ' + esc(x.no) + '조 ' + esc(x.name) + '</td><td>' + esc(x.targets.join(', ') || '-') + '</td><td>' + esc(x.reason) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="small">적힌 사유가 없어요.</p>') + '</details>';
    h += '<details><summary><b>발표 의견 (잘한 점 · 보완할 점)</b> <span class="small muted">조를 눌러 펼치세요</span></summary>' + teams.map(function (t) {
      return '<details style="margin:6px 0 6px 14px"><summary>' + esc(t.cls) + '반 ' + esc(t.no) + '조 <span class="small muted">(의견 ' + t.comments.length + '개)</span></summary>' + (t.comments.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>평가한 조</th><th>잘한 점</th><th>보완할 점</th></tr></thead><tbody>' + t.comments.map(function (cm) { return '<tr><td>' + esc(cm.fromNo) + '조</td><td>' + esc(cm.good) + '</td><td>' + esc(cm.improve) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="small muted">의견이 없어요.</p>') + '</details>';
    }).join('') + '</details></div>';
    const keep = $('#pf_part') && $('#pf_part').checked;
    $('#pftables').innerHTML = h;
    if (keep) $('#pf_part').checked = true;
  }
  const pfApply = guard(async function () {
    const pf = A.pf; if (!pf || !pf.fin) return;
    const part = $('#pf_part') && $('#pf_part').checked;
    const rows = pf.fin.filter(function (f) { return f.sid && f.scaled != null && (part || f.complete); });
    const skipped = pf.fin.length - rows.length;
    if (!rows.length) return toast('반영할 학생이 없어요. 교사 점수를 입력하거나 "빠진 평가는 있는 것끼리 계산" 을 체크해 보세요.', 'err');
    if (!confirm('채점표의 "동료평가 원점수 · 환산(20)"을 ' + rows.length + '명 분량으로 바꿉니다.' + (skipped ? '\n(평가가 빠졌거나 학번이 없는 ' + skipped + '명은 건드리지 않아요)' : '') + '\n이전 값은 새 값으로 바뀌어요. 계속할까요?')) return;
    const res = await call('peerApply', { rows: rows.map(function (f) { return { sid: f.sid, raw: f.pct, n: f.n, scaled: f.scaled }; }) });
    toast(res.saved + '명의 동료평가 점수를 채점표에 반영했어요.' + (res.notFound.length ? ' (학번을 못 찾은 ' + res.notFound.length + '명)' : ''), 'ok');
  });
  function pfCsv(kind) {
    const R = A.pf && A.pf.res; if (!R) return;
    if (kind === 'f') return PJ.downloadCsv('동료평가_최종점수.csv', [['학번', '반', '조', '이름', '교사 평가(%)', '조원 평가(%)', '반 친구 평가(%)', '종합(%)', '환산(20점)', '비고']].concat(A.pf.fin.map(function (f) { return [f.sid, f.cls, f.no, f.name, f.teacher == null ? '' : f.teacher, f.mate == null ? '' : f.mate, f.klass == null ? '' : f.klass, f.pct == null ? '' : f.pct, f.scaled == null ? '' : f.scaled, f.complete ? '' : f.missing.join('·') + ' 없음']; })));
    if (kind === 's') return PJ.downloadCsv('동료평가_학생별.csv', [['학번', '반', '조', '이름', '받은 평가 수', '합계', '평균', '3점', '2점', '1점']].concat(R.students.map(function (s) { return [s.sid, s.cls, s.no, s.name, s.n, s.n ? r2(s.sum) : '', s.avg == null ? '' : s.avg, s.dist[3] || 0, s.dist[2] || 0, s.dist[1] || 0]; })));
    if (kind === 't') return PJ.downloadCsv('동료평가_반별_조별합계.csv', [['반', '조', '인원', '조원평가 합계', '조원평가 건수', '발표평가 합계', '발표평가 건수', '발표 건당 평균(16점)'].concat(PeerCalc.ITEMS.map(function (it) { return it.label + ' 평균(4점)'; })).concat(['순위'])].concat(R.teams.map(function (t) { return [t.cls, t.no, t.size, t.memSum, t.memN, t.presSum, t.presN, t.presAvg == null ? '' : t.presAvg].concat(t.itemAvg.map(function (v) { return v == null ? '' : v; })).concat([t.rank || '']); })));
    if (kind === 'c') return PJ.downloadCsv('동료평가_발표의견.csv', [['평가받은 반', '평가받은 조', '평가한 조', '잘한 점', '보완할 점']].concat(R.comments.map(function (c) { return [c.cls, c.no, c.fromNo, c.good, c.improve]; })));
  }
  function peerLegacyHtml() {
    return '<p class="small">엑셀(.xlsx)·CSV 파일을 올리면 <b>어느 열이 평가자 / 평가받는 학생 / 점수인지</b> 고르는 화면이 나와요. 한 줄이 "한 사람이 한 사람을 평가한 기록"인 형태를 기준으로 하며, 학생별 점수 평균을 구해 <b>원점수</b>로 저장합니다. 20점 만점으로의 <b>환산은 하지 않아요</b>(기준이 정해지면 채점 탭에서 입력).</p>' +
      '<input type="file" id="pfile" accept=".csv,.tsv,.txt,.xlsx,.xls"> <details style="display:inline-block"><summary>붙여넣기</summary><textarea id="ppaste" placeholder="표를 복사해서 붙여넣기"></textarea><button class="btn ghost sm" data-act="pparse-paste">확인</button></details><div id="pmap"></div><div id="pres"></div>';
  }
  function peerMap(rows) {
    if (rows.length < 2) { $('#pmap').innerHTML = '<div class="banner bad">데이터 줄이 부족해요.</div>'; return; }
    const head = rows[0].map(function (c, j) { return String(c || '').trim() || ('열' + (j + 1)); });
    A.peer = { head: head, rows: rows.slice(1) };
    const opt = function (sel, filter) { const hit = filter ? head.findIndex(function (h) { return filter.test(h); }) : -1; return '<option value="">(없음)</option>' + head.map(function (h, j) { return '<option value="' + j + '"' + (j === hit ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join(''); };
    const tgGuess = head.findIndex(function (h) { return /피평가|대상|평가받/.test(h); });
    const guessScore = head.map(function (h, j) { return /점수|평가|score|\d/.test(h) && !/평가자|피평가|대상/.test(h) ? j : -1; }).filter(function (j) { return j >= 0; });
    $('#pmap').innerHTML = '<h3>열 연결하기</h3><div class="row"><div><label class="f small">평가한 사람(평가자) 열</label><select id="pev">' + opt(0, /평가자|작성자|응답자|이름$/) + '</select></div>' +
      '<div><label class="f small">평가받은 학생 열</label><select id="ptg">' + opt(0, /피평가|대상|평가받/) + '</select></div>' +
      '<div><label class="f small">반 열(이름으로 찾을 때, 선택)</label><select id="pcl">' + opt(0, /^반$/) + '</select></div></div>' +
      '<p class="f small" style="margin-top:10px">평가받은 학생을 무엇으로 찾을까요?</p><label><input type="radio" name="pkey" value="sid"' + (tgGuess >= 0 && /이름|성명/.test(head[tgGuess]) ? '' : ' checked') + '> 학번</label> &nbsp; <label><input type="radio" name="pkey" value="name"' + (tgGuess >= 0 && /이름|성명/.test(head[tgGuess]) ? ' checked' : '') + '> 이름</label>' +
      '<p class="f small" style="margin-top:10px">점수 열 (여러 개 선택 → 줄마다 평균)</p><div class="opts" id="psc">' + head.map(function (h, j) { return '<label><input type="checkbox" value="' + j + '"' + (guessScore.indexOf(j) >= 0 ? ' checked' : '') + '>' + esc(h) + '</label>'; }).join('') + '</div>' +
      '<p><label><input type="checkbox" id="pself" checked> 자기 자신을 평가한 줄은 제외</label></p>' +
      '<h3>미리보기 (처음 5줄)</h3><div class="tbl-wrap"><table class="tbl"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + A.peer.rows.slice(0, 5).map(function (r) { return '<tr>' + head.map(function (h, j) { return '<td>' + esc(r[j]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="small muted">전체 ' + A.peer.rows.length + '줄. 다시 가져오면 이전에 가져온 원점수는 새 내용으로 바뀌고, 입력해 둔 환산 점수는 유지돼요.</p><p><button class="btn" data-act="psend">가져오기</button></p>';
  }
  const peerSend = guard(async function () {
    const ev = $('#pev').value, tg = $('#ptg').value, cl = $('#pcl').value, sc = $$('#psc input:checked').map(function (i) { return Number(i.value); });
    if (tg === '') return toast('평가받은 학생 열을 골라 주세요.', 'err');
    if (!sc.length) return toast('점수 열을 하나 이상 골라 주세요.', 'err');
    const rows = A.peer.rows.map(function (r) { return { evaluator: ev === '' ? '' : r[ev], target: r[tg], cls: cl === '' ? '' : r[cl], scores: sc.map(function (j) { return parseFloat(String(r[j]).replace(/[^\d.\-]/g, '')); }).filter(function (x) { return !isNaN(x); }) }; });
    const res = await call('importPeer', { rows: rows, keyType: $('input[name="pkey"]:checked').value, excludeSelf: $('#pself').checked });
    $('#pres').innerHTML = '<div class="banner ok"><b>' + res.students + '명</b>의 원점수를 저장했어요 (사용한 줄 ' + res.used + ', 본인 평가 제외 ' + res.skippedSelf + ', 점수 없는 줄 ' + res.skippedEmpty + ').</div>' +
      (res.unmatched.length ? '<div class="banner warn"><b>명단에서 찾지 못한 대상</b> ' + esc(res.unmatched.join(', ')) + '</div>' : '') +
      (res.ambiguous.length ? '<div class="banner warn"><b>동명이인 등으로 구분하지 못함</b> ' + esc(res.ambiguous.join(', ')) + ' (반 열을 연결하거나 학번 기준으로 해 보세요)</div>' : '') +
      (res.noResponse.length ? '<details><summary>평가를 받지 못한 학생 ' + res.noResponse.length + '명</summary><p class="small">' + esc(res.noResponse.join(', ')) + '</p></details>' : '');
  });

  /* ───────── 설정 ───────── */
  function settingsHtml() {
    const s = A.ov.settings;
    return '<div class="card"><h2>설정</h2><p><label class="f" for="s_school">학교 이름 (세특 "주의 단어" 검사에 사용)</label><input id="s_school" type="text" value="' + esc(s.schoolName) + '" maxlength="40"></p>' +
      '<p><label class="f" for="s_base">결석 학생 기본 점수</label><input id="s_base" type="number" min="0" max="100" value="' + esc(s.baseScore) + '" style="width:120px"></p>' +
      '<p><label class="f" for="s_url">사이트 주소 (보고서 링크의 앞부분)</label><input id="s_url" type="text" value="' + esc(s.siteUrl) + '"><span class="hint">처음 관리자 로그인할 때 자동으로 채워져요. 주소를 바꾸면 이미 만든 보고서 링크도 함께 바뀝니다.</span></p>' +
      '<h3 style="margin-top:18px">최종 제출 마감과 제출 권한</h3>' +
      '<p><label class="f" for="s_s3">3차시(마지막 수행평가) 종료 일시</label><input id="s_s3" type="datetime-local" value="' + esc(s.session3At || '') + '" style="max-width:260px"><span class="hint">입력하면 이 시각부터 아래 시간 뒤가 "최종 제출 마감"이에요. 학생 화면에 마감 시각이 표시돼요.</span></p>' +
      '<p><label class="f" for="s_dh">마감까지 주는 시간 (시간)</label><input id="s_dh" type="number" min="1" max="720" value="' + esc(s.deadlineHours || '48') + '" style="width:120px"></p>' +
      '<p><label class="f" for="s_pd">발표 자료 올리는 기한 (선택)</label><input id="s_pd" type="datetime-local" value="' + esc(s.pptDue || '') + '" style="max-width:260px"><span class="hint">활동지를 제출한 조가 보고서를 보고 발표 자료를 올리는 기한이에요. 학생 화면에 표시되고, 아래 "마감 후 막기"를 켜면 이 시각 뒤에는 올릴 수 없어요. 비워 두면 기한이 없어요.</span></p>' +
      '<p><label><input type="checkbox" id="s_dl"' + (s.deadlineLock === '1' ? ' checked' : '') + '> 마감 시각이 지나면 수정·파일 올리기·제출을 막기</label><br><span class="small muted">끄면 마감 뒤에도 제출은 되지만 진행 현황에 "마감 후 제출"로 표시돼요.</span></p>' +
      '<p><label><input type="checkbox" id="s_ls"' + (s.leaderSubmit !== '0' ? ' checked' : '') + '> 최종 제출은 팀장(프로젝트 매니저)만 할 수 있게 하기</label></p>' +
      '<button class="btn" data-act="save-settings">저장</button></div>' +
      '<div class="card"><h2>구글 시트 안내</h2><p class="small">모든 데이터는 연결된 구글 시트에 있어요. 주요 탭: <b>제출</b>(조별 보고서 한 줄), <b>채점표</b>(학생별 점수), <b>가상채점</b>(규칙 기반 제안과 근거), <b>조채점·개인채점</b>(교사 입력), <b>수정이력</b>(누가 언제 얼마나 썼는지), <b>로그</b>. 이 탭들은 화면에서 자동으로 갱신되니 <b>시트에서 직접 고치지 않는 것</b>을 권해요.</p></div>';
  }


  /* ───────── 차시별 점검 ───────── */
  const LV_TXT = { 1: '참여 미흡', 2: '보통', 3: '적극적', 4: '매우 적극적' };
  const CK_TXT = [['ok', '✓ 충족'], ['part', '△ 보완 필요'], ['no', '✗ 미흡'], ['', '점검 전']];
  async function loadSess() { A.sess.data = await call('adminSessions', {}); A.sess.cls = String(A.sess.cls || ''); const have = A.sess.data.teams.some(function (t) { return String(t.cls) === A.sess.cls; }); if (!A.sess.cls || !have) { const f = A.sess.data.teams[0]; A.sess.cls = f ? String(f.cls) : ''; } }
  async function flushSess() { const q = A.sess.q; await Promise.all(Object.keys(q).map(function (k) { return q[k]; })); }

  function sessHtml() {
    const S = A.sess, d = S.data;
    if (!d.teams.length) return '<div class="card"><h2>차시별 점검</h2><p>아직 등록된 조가 없어요. "명단 · 비밀번호" 탭에서 역할표를 먼저 올려 주세요.</p></div>';
    const classes = Array.from(new Set(d.teams.map(function (t) { return String(t.cls); })));
    const teams = d.teams.filter(function (t) { return !S.cls || String(t.cls) === String(S.cls); });
    let h = '<div class="card"><div class="row"><h2 class="grow" style="margin:0">차시별 점검</h2><select id="sclf" style="width:auto" aria-label="반 선택">' + classes.map(function (c) { return '<option value="' + esc(c) + '"' + (S.cls === c ? ' selected' : '') + '>' + esc(c) + '반</option>'; }).join('') + '</select></div>' +
      '<p class="small muted">수업 중에 학생별 참여도를 누르고, 잘한 점과 질문·고민을 적어 두세요. <b>누르거나 입력하면 바로 저장</b>돼요. 기록은 마지막 "최종 피드백"에서 자동 정리됩니다.' +
      (d.deadline ? '<br>최종 제출 마감: <b>' + esc(d.deadline.at) + '</b> (3차시 ' + esc(d.deadline.baseAt) + ' + ' + d.deadline.hours + '시간' + (d.deadline.lock ? ', 마감 후 수정 잠금' : '') + ')' : '<br>최종 제출 마감이 아직 정해지지 않았어요. "설정" 탭에서 3차시 종료 일시를 입력하면 48시간 뒤가 자동으로 마감돼요.') + '</p>' +
      '<div class="sess-tabs" role="group" aria-label="차시 선택">' + [1, 2, 3].map(function (n) { return '<button data-sub="' + n + '" aria-pressed="' + (S.sub === n) + '">' + n + '차시</button>'; }).join('') + '<button data-sub="fb" aria-pressed="' + (S.sub === 'fb') + '">최종 피드백</button></div>';
    h += S.sub === 'fb' ? fbBody(teams) : sessBody(S.sub, teams);
    return h + '</div>';
  }
  function sessBody(n, teams) {
    const sess = A.sess.data.sessions[n - 1];
    return '<div class="banner info small"><b>' + esc(sess.title) + '</b> · ' + esc(sess.desc) + '</div>' +
      '<p class="small muted">참여도: ' + [4, 3, 2, 1].map(function (k) { return k + ' ' + LV_TXT[k]; }).join(' · ') + ' — <b>기본값은 3(적극적)</b>이에요. 다른 학생만 바꿔 주세요.</p>' + teams.map(function (t) { try { return teamCard(t, n); } catch (e) { return '<div class="banner bad">' + esc(t.cls + '-' + t.no) + '조를 표시하지 못했어요: ' + esc(e.message) + '</div>'; } }).join('');
  }
  function hintHtml(h) { return !h ? '' : (typeof h === 'string' ? esc(h) : '<a href="' + esc(h.url) + '" target="_blank" rel="noopener">코랩 파일 열어 보기 ↗</a>'); }
  function teamCard(t, n) {
    const sess = A.sess.data.sessions[n - 1], tc = t.team[n], hs = (t.hints || {})[n] || {};
    let h = '<details class="card sesscard" open data-tid="' + esc(t.tid) + '" data-n="' + n + '"><summary><b>' + esc(t.cls) + '-' + esc(t.no) + '</b> ' + esc(t.field) +
      ' <span class="badge brand">팀장 ' + esc(t.leaders.join(', ') || '미지정') + '</span> <span class="small muted" data-sum></span><span class="grow"></span><span class="savestate" data-ss></span></summary><div class="sbody">';
    if (sess.checks.length) {
      h += '<h4 style="margin:6px 0 0">점검 항목</h4>' + sess.checks.map(function (c, i) {
        return '<div class="chkrow"><div><b>' + (i + 1) + '.</b> ' + esc(c.label) + '</div><div class="small muted">' + hintHtml(hs['c' + (i + 1)]) + '</div>' +
          '<div class="seg chk" role="radiogroup" aria-label="' + esc(c.short) + '">' + CK_TXT.map(function (o) { return '<label><input type="radio" name="ck_' + esc(t.tid) + '_' + n + '_' + i + '" value="' + o[0] + '"' + (tc.c[i] === o[0] ? ' checked' : '') + '>' + o[1] + '</label>'; }).join('') + '</div></div>';
      }).join('') + (hs.fix ? '<p class="small">팀장이 전달한 수정 완료 코랩: <a href="' + esc(hs.fix) + '" target="_blank" rel="noopener">열어 보기 ↗</a></p>' : '');
    }
    h += '<h4 style="margin:10px 0 0">학생별 참여도와 기록</h4>' + t.members.map(function (m, idx) {
      const r = m.rec[n], nm = 'pl_' + t.tid + '_' + n + '_' + idx;
      return '<div class="stu-grid" data-name="' + esc(m.name) + '"><div><b>' + esc(m.name) + '</b>' + (m.absent ? ' <span class="badge bad">결석</span>' : '') + '<div class="small muted">' + esc(m.roles.join(' · ') || '역할 미지정') + '</div></div><div>' +
        '<div class="seg" role="radiogroup" aria-label="' + esc(m.name) + ' 참여도 4단계">' + [4, 3, 2, 1].map(function (k) { return '<label><input type="radio" name="' + nm + '" value="' + k + '"' + (r.level === k ? ' checked' : '') + '>' + k + ' ' + LV_TXT[k] + '</label>'; }).join('') + '<label title="기록 지우기"><input type="radio" name="' + nm + '" value="0"' + (!r.level ? ' checked' : '') + '>기록 없음</label></div>' +
        '<label class="f small" style="margin-top:6px">잘한 점 · 특이사항 (비고)</label><textarea data-f="note" rows="2" maxlength="1000" placeholder="예) 조원의 질문에 차분히 답하며 역할 분담을 이끌었다.">' + esc(r.note) + '</textarea>' +
        '<label class="f small">적극적으로 질문하거나 고민한 내용</label><textarea data-f="ask" rows="2" maxlength="1500" placeholder="예) 결측치를 평균으로 채워도 되는지 질문함.">' + esc(r.ask) + '</textarea></div></div>';
    }).join('') + '<div style="border-top:1px solid var(--line);padding-top:8px"><label class="f small">조 전체 메모 (이 차시에 대한 총평·특이사항)</label><textarea data-f="memo" rows="2" maxlength="1500">' + esc(tc.memo) + '</textarea></div></div></details>';
    return h;
  }
  function sessSummary(card) {
    const g = $$('.stu-grid', card), done = g.filter(function (x) { const r = x.querySelector('input[type=radio]:checked'); return r && Number(r.value) > 0; }).length;
    const ck = $$('.chkrow', card), ckd = ck.filter(function (x) { const r = x.querySelector('input:checked'); return r && r.value; }).length;
    const el = $('[data-sum]', card); if (el) el.textContent = '· 참여도 ' + done + '/' + g.length + '명' + (ck.length ? ' · 점검 ' + ckd + '/' + ck.length : '');
  }
  function sessPayload(card) {
    const tid = card.dataset.tid, n = Number(card.dataset.n);
    return {
      tid: tid, session: n,
      students: $$('.stu-grid', card).map(function (g) { const r = g.querySelector('input[type=radio]:checked'); return { name: g.dataset.name, level: r ? Number(r.value) : 0, note: g.querySelector('[data-f="note"]').value, ask: g.querySelector('[data-f="ask"]').value }; }),
      checks: [0, 1, 2].map(function (i) { const r = card.querySelector('input[name="ck_' + tid + '_' + n + '_' + i + '"]:checked'); return r ? r.value : ''; }),
      memo: card.querySelector('[data-f="memo"]').value,
    };
  }
  function sessSave(card) {
    sessSummary(card);
    const key = card.dataset.tid + '|' + card.dataset.n, ss = $('[data-ss]', card);
    if (ss) { ss.textContent = '저장 중…'; ss.classList.remove('err'); }
    const run = async function () {
      try { await call('saveSession', sessPayload(card)); if (ss) ss.textContent = '✓ 저장됨 ' + new Date().toTimeString().slice(0, 5); }
      catch (e) { if (ss) { ss.textContent = '저장 실패: ' + e.message; ss.classList.add('err'); } toast(e.message, 'err'); }
    };
    A.sess.q[key] = (A.sess.q[key] || Promise.resolve()).then(run);
    return A.sess.q[key];
  }

  /* 최종 피드백 */
  function fbBody(teams) {
    const S = A.sess;
    return '<p class="small muted">기록한 참여도·중간 점검·보고서 내용을 모아 <b>피드백 초안이 자동으로 만들어져요.</b> 문장을 고친 뒤 <b>공개</b>하면 학생 화면 6단계와 보고서 맨 끝에 나타납니다. 공개 전에는 학생에게 보이지 않아요.</p>' +
      '<div class="row" style="margin-bottom:8px"><button class="btn sm" data-act="fb-pub-all">이 반 전체 공개</button><button class="btn sm ghost" data-act="fb-unpub-all">이 반 전체 비공개</button></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>반-조</th><th>분야</th><th>학생에게</th><th>개인별 내용</th><th></th></tr></thead><tbody>' + teams.map(function (t) {
        return '<tr' + (S.fbTid === t.tid ? ' style="background:var(--brand-l)"' : '') + '><td><b>' + esc(t.cls) + '-' + esc(t.no) + '</b></td><td>' + esc(t.field) + '</td><td>' + (t.fb.published ? '<span class="badge ok">공개 중</span>' : '<span class="badge">비공개</span>') + (t.fb.edited ? ' <span class="badge brand">교사 수정</span>' : '') + '</td><td class="small">' + (t.fb.showIndividual ? '공개' : '비공개') + '</td><td><button class="btn sm ghost" data-fbopen="' + esc(t.tid) + '">미리보기 · 편집</button></td></tr>';
      }).join('') + '</tbody></table></div><div id="fbpane">' + (S.fb ? fbPane() : '') + '</div>';
  }
  function fbPane() {
    const f = A.sess.fb, tm = A.sess.data.teams.filter(function (t) { return t.tid === A.sess.fbTid; })[0];
    return '<div class="card" style="margin-top:14px"><h3>' + esc(tm ? tm.cls + '반 ' + tm.no + '조' : '') + ' 피드백 편집</h3>' +
      '<label class="f" for="fb_overall">총평 (자동 초안을 고쳐 써도 돼요)</label><textarea id="fb_overall" rows="5" maxlength="3000">' + esc(f.overall) + '</textarea>' +
      '<label class="f" for="fb_project">프로젝트 내용 평가 한 줄</label><textarea id="fb_project" rows="3" maxlength="3000">' + esc(f.project.comment) + '</textarea>' +
      '<label class="f" for="fb_note">선생님 한마디 (직접 쓰는 칸, 비워 두면 표시되지 않아요)</label><textarea id="fb_note" rows="3" maxlength="3000">' + esc(f.note) + '</textarea>' +
      '<p><label><input type="checkbox" id="fb_pub"' + (f.published ? ' checked' : '') + '> 학생에게 공개 (학생 화면 6단계 · 보고서 맨 끝)</label><br><label><input type="checkbox" id="fb_ind"' + (f.showIndividual ? ' checked' : '') + '> 개인별 참여도 표와 "잘한 점·질문·고민" 기록도 함께 공개 <span class="small muted">(보고서 링크를 가진 조원 모두가 볼 수 있어요)</span></label></p>' +
      '<div class="row"><button class="btn" data-act="fb-save">저장</button><button class="btn ghost" data-act="fb-reset">자동 초안으로 되돌리기</button></div></div>' +
      '<div style="margin-top:14px">' + PJ.feedbackHtml(f, { admin: true }) + '</div>';
  }
  async function openFb(tid) {
    A.sess.fbTid = tid; A.sess.fb = await call('adminFeedback', { tid: tid });
    $('#main').innerHTML = sessHtml(); const p = $('#fbpane'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function saveFb() {
    const tid = A.sess.fbTid;
    await call('saveFeedback', { tid: tid, overall: $('#fb_overall').value, project: $('#fb_project').value, note: $('#fb_note').value, published: $('#fb_pub').checked, showIndividual: $('#fb_ind').checked });
    toast('피드백을 저장했어요' + ($('#fb_pub').checked ? ' (학생에게 공개 중)' : ' (비공개)'), 'ok');
    await loadSess(); await openFb(tid);
  }
  async function bulkFb(pub) {
    const teams = A.sess.data.teams.filter(function (t) { return !A.sess.cls || String(t.cls) === String(A.sess.cls); });
    if (!confirm(teams.length + '개 조의 피드백을 ' + (pub ? '공개' : '비공개') + '로 바꿀까요?' + (pub ? '\n(자동 초안 그대로 공개돼요. 개인별 내용은 각 조에서 따로 켜야 보여요.)' : ''))) return;
    await call('setFeedbackPublish', { tids: teams.map(function (t) { return t.tid; }), published: pub });
    toast('바꿨어요', 'ok'); await loadSess(); $('#main').innerHTML = sessHtml();
  }

  /* ───────── 이벤트 ───────── */
  async function onClick(e) {
    const t2 = e.target.closest('[data-t2]'); if (t2) return go(t2.dataset.t2);
    const sb = e.target.closest('[data-sub]'); if (sb) return guard(async function () { await flushSess(); A.sess.sub = sb.dataset.sub === 'fb' ? 'fb' : Number(sb.dataset.sub); await loadSess(); $('#main').innerHTML = sessHtml(); })();
    const fo = e.target.closest('[data-fbopen]'); if (fo) return guard(function () { return openFb(fo.dataset.fbopen); })();
    const op = e.target.closest('[data-open]'); if (op) { A.team = { team: { tid: op.dataset.open } }; return go('score').then(function () { const s = $('#tsel'); if (s) s.value = op.dataset.open; }); }
    const vw = e.target.closest('[data-view]'); if (vw) { window.open('index.html?view=' + encodeURIComponent(vw.dataset.view), '_blank'); return; }   // noopener 를 쓰지 않아야 관리자 로그인 정보가 새 탭에 전달돼요
    const ro = e.target.closest('[data-reopen]'); if (ro) { if (!confirm('이 조가 다시 수정할 수 있게 할까요? (보고서 링크는 그대로 유지돼요)')) return; return guard(async function () { await call('reopenTeam', { tid: ro.dataset.reopen }); toast('수정을 허용했어요', 'ok'); go('overview'); })(); }
    const us = e.target.closest('[data-use]'); if (us) { const r = $('input[name="lv_' + us.dataset.use + '"][value="' + us.dataset.v + '"]'); if (r) { r.checked = true; $$('.lv', us.closest('.vs')).forEach(function (l) { l.classList.toggle('sel', l.contains(r)); }); } return; }
    const ss = e.target.closest('[data-save-stu]'); if (ss) return saveStu(Number(ss.dataset.saveStu));
    const cp = e.target.closest('[data-copy]'); if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast('복사했어요', 'ok'); } catch (x) { toast('복사하지 못했어요', 'err'); } return; }
    const ac = e.target.closest('[data-act]'); if (!ac) return;
    const act = ac.dataset.act;
    if (act === 'refresh') return go('overview');
    if (act === 'fb-save') return guard(saveFb)();
    if (act === 'fb-pub-all') return guard(function () { return bulkFb(true); })();
    if (act === 'fb-unpub-all') return guard(function () { return bulkFb(false); })();
    if (act === 'fb-reset') { const f = A.sess.fb; $('#fb_overall').value = f.auto.overall; $('#fb_project').value = f.auto.comment; toast('자동 초안으로 되돌렸어요. 저장을 눌러야 반영돼요.', 'ok'); return; }
    if (act === 'save-team') return saveTeam();
    if (act === 'psend') return peerSend();
    if (act === 'pf-paste') { const v = $('#pfpaste').value; if (!v.trim()) return; return guard(function () { return pfUpload(PJ.parseTable(v), '(붙여넣기)'); })(); }
    if (act === 'pf-apply') return pfApply();
    if (act === 'pf-csv-f') return pfCsv('f');
    if (act === 'pf-csv-s') return pfCsv('s');
    if (act === 'pf-csv-t') return pfCsv('t');
    if (act === 'pf-csv-c') return pfCsv('c');
    if (act === 'pf-del') return guard(async function () { if (!confirm('저장된 동료평가 응답 자료를 서버에서 지웁니다. (교사 점수·비율 설정은 그대로, 채점표에 이미 반영한 점수도 그대로예요)\n계속할까요?')) return; await call('peerClear'); A.pf.table = null; A.pf.meta = null; A.pf.res = null; toast('저장된 자료를 지웠어요.', 'ok'); pfRender(); })();
    if (act === 'pf-cfg-save') return pfCfgSave();
    if (act === 'pf-cfg-reset') return pfCfgSave({ wTeacher: 40, wMate: 30, wClass: 30, teacherMax: 20, mateMax: 3, classMax: 16, bands: [{ min: 85, score: 20 }, { min: 70, score: 16 }, { min: 55, score: 12 }, { min: 0, score: 8 }] });
    if (act === 'pf-band-add') { const c = pfCfgRead(); c.bands.push({ min: 50, score: 10 }); A.pf.cfg = Object.assign({}, A.pf.cfg, c); return pfCfgRender(); }
    if (act === 'pf-band-del') { const c = pfCfgRead(); c.bands.splice(Number(e.target.closest('[data-i]').dataset.i), 1); if (!c.bands.length) return toast('급간은 하나 이상 있어야 해요.', 'err'); A.pf.cfg = Object.assign({}, A.pf.cfg, c); return pfCfgRender(); }
    if (act === 'rparse-paste') { const v = $('#rpaste').value; if (!v.trim()) return; return previewRoster(PJ.parseTable(v)); }
    if (act === 'iparse-paste') { const v = $('#ipaste').value; if (!v.trim()) return; return guard(sendIds)(PJ.parseTable(v)); }
    if (act === 'pparse-paste') { const v = $('#ppaste').value; if (!v.trim()) return; return peerMap(PJ.parseTable(v)); }
    if (act === 'rsend') return guard(async function () {
      if (!A.roster) return;
      const r = await call('importRoster', { cls: A.roster.cls, teams: A.roster.teams });
      $('#rprev').innerHTML = '<div class="banner ok">' + esc(A.roster.cls) + '반: 새 조 ' + r.created + '개, 갱신 ' + r.updated + '개, 학생 ' + r.students + '명을 등록했어요.</div>' + (r.warnings.length ? '<div class="banner warn"><ul class="small">' + r.warnings.slice(0, 20).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' : '') + '<p>다음: ② 학번 명부 → ③ 비밀번호 발급</p>';
      A.roster = null; await loadOverview();
    })();
    if (act === 'pw-new' || act === 'pw-all') return guard(async function () {
      if (act === 'pw-all' && !confirm('모든 조의 비밀번호를 새로 발급합니다. 기존 비밀번호는 쓸 수 없게 돼요. 계속할까요?')) return;
      const r = await call('issuePasswords', { scope: act === 'pw-all' ? 'all' : 'new' });
      A.lastPw = r.list; $('#pwout').innerHTML = r.list.length ? pwHtml() : '<div class="banner info">새로 발급할 조가 없어요.</div>'; await loadOverview();
    })();
    if (act === 'pw-csv') return PJ.downloadCsv('조별_비밀번호.csv', [['반', '조', '분야', '비밀번호', '조원']].concat(A.lastPw.map(function (x) { return [x.cls, x.no, x.field, x.pw, x.members.join(', ')]; })));
    if (act === 'pw-print') { const s = $('#slips'); const w = document.createElement('div'); w.id = 'printArea'; w.innerHTML = s.innerHTML; document.body.appendChild(w); $$('body > :not(#printArea):not(script)').forEach(function (n) { n.dataset.hid = n.style.display || ' '; n.style.display = 'none'; }); window.print(); $$('[data-hid]').forEach(function (n) { n.style.display = n.dataset.hid === ' ' ? '' : n.dataset.hid; delete n.dataset.hid; }); w.remove(); return; }
    if (act === 'vall') return guard(async function () { const r = await call('runVirtualAll'); toast(r.teams + '개 조의 가상 채점을 기록했어요. 제출한 ' + r.appliedTeams + '개 조의 ' + r.applied + '개 항목을 채점표에 반영했어요' + (r.kept ? ' (이미 저장한 점수 ' + r.kept + '개는 그대로)' : '') + (r.notSubmitted ? ' · 미제출 ' + r.notSubmitted + '개 조는 제외' : ''), 'ok'); })();
    if (act === 'tcsv') return PJ.downloadCsv('채점표.csv', [A.table.headers].concat(A.table.rows.map(function (r) { return A.table.headers.map(function (h) { return r[h]; }); })));
    if (act === 'save-settings') return guard(async function () { const r = await call('saveSettings', { schoolName: $('#s_school').value, baseScore: $('#s_base').value, siteUrl: $('#s_url').value, session3At: $('#s_s3').value, pptDue: $('#s_pd').value, deadlineHours: $('#s_dh').value, deadlineLock: $('#s_dl').checked, leaderSubmit: $('#s_ls').checked }); A.ov.settings = r.settings; toast('저장했어요', 'ok'); })();
  }
  async function onChange(e) {
    const sc = e.target.closest('.sesscard'); if (sc) return sessSave(sc);
    if (e.target.id === 'sclf') return guard(async function () { await flushSess(); A.sess.cls = String(e.target.value); A.sess.fbTid = ''; A.sess.fb = null; $('#main').innerHTML = sessHtml(); })();
    if (e.target.id === 'ptg' && A.peer) { const h = A.peer.head[Number(e.target.value)] || ''; const r = $('input[name="pkey"][value="' + (/이름|성명/.test(h) ? 'name' : 'sid') + '"]'); if (r) r.checked = true; return; }
    if (e.target.id === 'clsf') { A.filter = e.target.value; $('#main').innerHTML = overviewHtml(); return; }
    if (e.target.id === 'tsel') return guard(function () { return loadTeam(e.target.value); })();
    if (e.target.name && e.target.name.indexOf('lv_') === 0) { $$('.lv', e.target.closest('.vs')).forEach(function (l) { l.classList.toggle('sel', l.contains(e.target)); }); return; }
    if (e.target.id === 'rfile' && e.target.files[0]) return guard(async function () { previewRoster(await PJ.readTableFile(e.target.files[0])); })();
    if (e.target.id === 'ifile' && e.target.files[0]) return guard(async function () { await sendIds(await PJ.readTableFile(e.target.files[0])); })();
    if (e.target.id === 'pffile' && e.target.files[0]) return guard(async function () { const f = e.target.files[0]; await pfUpload(await PJ.readTableFile(f), f.name); })();
    if (e.target.classList && (e.target.classList.contains('pf-t') || e.target.classList.contains('pf-tm'))) return pfTeachSave();
    if (/^pf_(self|own|last)$/.test(e.target.id)) return pfRun();
    if (e.target.id === 'pfcls' && A.pf) { A.pf.cls = e.target.value; return pfTables(); }
    if (e.target.id === 'pfile' && e.target.files[0]) return guard(async function () { peerMap(await PJ.readTableFile(e.target.files[0])); })();
  }

  boot();
})();
