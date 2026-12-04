/* 내 역할 이해도 점검 — 학생 화면 (공유 웹앱의 탭 안에 들어가요)
 * 자동 생성 파일: 옛 student.js 를 그대로 옮기고 로그인(공유 웹앱 로그인 사용)만 뺐어요. */
(function () {
  const TEMPLATE = `<!-- 2. 안내 -->
<section id="screen-intro" class="wrapin hidden">
  <div class="card">
    <h1 id="introTitle"></h1>
    <p class="sub" id="introSub"></p>
    <div id="introRoles" class="row" style="margin-bottom:14px"></div>
    <div class="msg info" id="introTime" style="font-size:1.05rem;font-weight:700"></div>
    <h3 style="margin-top:18px">시작하기 전에 읽어 주세요</h3>
    <ul class="rules">
      <li>면접에서 <b>내 프로젝트와 내 역할을 설명한다</b>고 생각하고 쓰면 돼요. 어려운 문제가 아니에요.</li>
      <li><b>[시작하기]</b>를 누르는 순간부터 시간이 흘러요. 새로고침하거나 다시 접속해도 <b>남은 시간이 이어져요.</b></li>
      <li>내용은 <b>20초마다 자동 저장</b>돼요. 한 문항당 <b id="introMax">500</b>자까지 쓸 수 있고, 최소 글자 수는 없어요.</li>
      <li class="rule-warn">⚠ 작성 중에 <b>다른 브라우저 탭·창·프로그램으로 넘어가면(화면 이탈) 1회당 <span id="introPenalty">5</span>점이 감점</b>되고, 벗어난 <b>횟수와 시간</b>이 모두 기록돼요. 검색하거나 다른 화면을 보지 마세요.</li>
      <li>시간이 끝나면 <b>자동으로 제출</b>돼요. 끝나기 전에 다 썼다면 직접 제출해도 돼요.</li>
      <li>제출하면 답안이 <b>안전하게 저장</b>되고, 내 답안을 <b>PDF로 저장</b>할 수 있어요. 채점은 선생님이 따로 진행해요.</li>
    </ul>
    <div style="margin-top:18px">
      <label for="startPw" style="display:block;font-weight:700;margin-bottom:6px">시작 비밀번호 <span class="sub" style="font-weight:400">(선생님이 알려 줘요)</span></label>
      <input type="text" id="startPw" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="비밀번호를 입력하세요" style="max-width:320px">
    </div>
    <div class="row" style="margin-top:12px">
      <button class="btn" id="startBtn">시작하기</button>
    </div>
    <div id="introMsg"></div>
  </div>
</section>

<!-- 3. 작성 -->
<section id="screen-write" class="hidden">
  <div class="topbar"><div class="in">
    <div><b id="wTitle"></b><div class="saved" id="savedAt">자동 저장 대기 중</div></div>
    <span class="chip danger hidden" id="leaveBadge"></span>
    <div class="timer" id="timer">--:--</div>
  </div></div>
  <div class="wrapin">
    <div class="msg info" id="warnMsg" style="display:none"></div>
    <div id="qList"></div>
    <div class="card center">
      <p class="sub">다 썼다면 제출하세요. 제출하면 수정할 수 없어요.</p>
      <button class="btn" id="undSubmitBtn">제출하기</button>
      <div id="writeMsg"></div>
    </div>
  </div>
</section>

<!-- 4. 결과 -->
<section id="screen-result" class="wrapin hidden">
  <div class="card">
    <h1>✅ 제출 완료</h1>
    <div class="msg info" id="resRemain" style="font-size:1.1rem;font-weight:800"></div>
    <p class="sub" id="resMeta"></p>
    <div id="resSummary"></div>
    <div class="row" style="margin-top:14px">
      <button class="btn" id="pdfBtn">📄 PDF로 저장</button>
      <button class="btn ghost" id="refreshBtn">결과 새로고침</button>
    </div>
    <div id="resNotice"></div>
  </div>
  <div id="resList"></div>
</section>

<!-- 모달: 제출 확인 -->
<div class="overlay hidden" id="mSubmit"><div class="modal">
  <h2>제출할까요?</h2>
  <p>제출하면 <b>더 이상 수정할 수 없어요.</b></p>
  <div id="mSubmitWarn" class="msg err hidden"></div>
  <div class="row" style="justify-content:flex-end"><button class="btn gray" id="mSubmitNo">더 쓸게요</button><button class="btn" id="mSubmitYes">제출할게요</button></div>
</div></div>

<!-- 모달: 제출 중 -->
<div class="overlay hidden" id="mBusy"><div class="modal center">
  <div class="spinner"></div><h3 id="busyTitle">제출하고 있어요</h3><p class="sub" id="busySub">창을 닫지 말고 잠시만 기다려 주세요. (최대 1분)</p>
  <div id="busyErr"></div>
</div></div>

<!-- 모달: PDF 저장 -->
<div class="overlay hidden" id="mLeave"><div class="modal center">
  <h2>⚠ 화면 이탈이 감지됐어요</h2>
  <p class="sub" id="mLeaveText"></p>
  <p class="sub">다른 프로그램이 저절로 실행된 경우라면 시험이 끝난 뒤 선생님께 말씀드리세요. 확인 후 조정해 줘요.</p>
  <button class="btn" id="mLeaveOk">확인하고 계속 쓰기</button>
</div></div>

<div class="overlay hidden" id="mPdf"><div class="modal center">
  <h2>📄 내 답안을 PDF로 저장할까요?</h2>
  <p class="sub">내 컴퓨터에 다운로드돼요. 지금 저장하지 않아도, 이 화면에서 다시 저장할 수 있어요.</p>
  <div class="row" style="justify-content:center"><button class="btn" id="mPdfYes">네, 저장할게요</button><button class="btn gray" id="mPdfNo">나중에</button></div>
</div></div>

<div class="pdf-holder"><div id="pdfDoc"></div></div>

`;
  let current = null;

  function loadPdfLib() {
    if (window.html2pdf || document.getElementById('h2p')) return;
    const s = document.createElement('script'); s.id = 'h2p'; s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js'; document.head.appendChild(s);
  }
  function mount(host) {
    if (current) current();
    loadPdfLib();
    host.innerHTML = '<div class="und">' + TEMPLATE + '</div>';
    const root = host.firstChild;
    const $ = s => root.querySelector(s);
    const BODY = function () {
/* 학생 페이지 */
let S = null, unmountFn = null, awayTimer = null;            // 서버에서 받은 상태
let offset = 0;          // 서버시각 - 내 시계
let tickTimer = null, saveTimer = null;
let dirty = false, submitting = false, pdfOffered = false;
const answers = {};      // { 문항id: 글 }

const sapi = (action, p) => UNDAPI.student(action, p);
const screens = ['intro', 'write', 'result'];
function show(name) { screens.forEach(s => $('#screen-' + s).classList.toggle('hidden', s !== name)); window.scrollTo(0, 0); }
function msg(sel, text, cls) { const n = $(sel); n.replaceChildren(); if (text) n.append(el('div', { class: 'msg ' + (cls || 'err') }, text)); }
const lsKey = () => 'ans_' + (S ? S.sid : '');
function lsGet() { try { return JSON.parse(localStorage.getItem(lsKey()) || '{}'); } catch (e) { return {}; } }
function lsSet() { try { localStorage.setItem(lsKey(), JSON.stringify(answers)); } catch (e) { } }

function applyState(r) {
  S = r; offset = r.serverNow - Date.now();
  if (r.status === 'ready') return showIntro();
  if (r.status === 'running') return showWrite();
  return showResult();
}

/* ───── 안내 ───── */
function showIntro() {
  $('#introTitle').textContent = S.name + ' 학생, 안녕하세요!';
  $('#introSub').textContent = `${S.cls}반 ${S.team}조 · 학번 ${S.sid}`;
  $('#introRoles').replaceChildren(...S.roles.map(r => el('span', { class: 'chip' }, r)));
  $('#introTime').textContent = `맡은 역할 ${S.roles.length}개 → 작성 시간 ${S.minutes}분 (문항 ${S.questions.length}개)`;
  $('#introMax').textContent = S.maxChars; $('#introPenalty').textContent = S.leavePenalty;
  $('#introPenalty').closest('li').classList.toggle('hidden', !(S.leavePenalty > 0));
  msg('#introMsg', '');
  show('intro');
}
$('#startPw').addEventListener('keydown', e => { if (e.key === 'Enter') $('#startBtn').click(); });
$('#startBtn').onclick = async () => {
  const pw = $('#startPw').value.trim();
  if (!pw) { msg('#introMsg', '선생님이 알려 준 시작 비밀번호를 먼저 입력해 주세요.'); return $('#startPw').focus(); }
  $('#startBtn').disabled = true;
  msg('#introMsg', '시작을 준비하고 있어요…', 'info');
  await new Promise(res => setTimeout(res, Math.random() * 2500)); // 여러 명이 동시에 누르면 서버가 막히지 않도록 살짝 분산
  const r = await sapi('start', { pw });
  $('#startBtn').disabled = false;
  if (!r.ok) { if (/비밀번호/.test(r.error || '')) $('#startPw').select(); return msg('#introMsg', r.error); }
  $('#startPw').value = '';
  applyState(r);
};


/* ───── 작성 ───── */
function showWrite() {
  const local = lsGet();
  (S.answers || []).forEach(a => { answers[a.id] = local[a.id] != null && local[a.id].length >= a.answer.length ? local[a.id] : a.answer; });
  S.questions.forEach(q => { if (answers[q.id] == null) answers[q.id] = local[q.id] || ''; });

  $('#wTitle').textContent = `${S.cls}반 ${S.team}조 · ${S.name}`;
  const list = $('#qList'); list.replaceChildren();
  let lastRole = null;
  S.questions.forEach(q => {
    if (q.role !== lastRole) {
      lastRole = q.role;
      list.append(el('div', { class: 'role-head' }, el('span', { class: 'chip' }, '역할'), el('h2', {}, q.role)));
    }
    const ta = el('textarea', { maxlength: S.maxChars, placeholder: '여기에 써 주세요', 'data-qid': q.id });
    ta.value = answers[q.id] || '';
    const cnt = el('div', { class: 'count' });
    const upd = () => { const n = ta.value.length; cnt.textContent = `${n} / ${S.maxChars}자`; cnt.classList.toggle('full', n >= S.maxChars); };
    ta.addEventListener('input', () => { answers[q.id] = ta.value; dirty = true; lsSet(); upd(); });
    ta.addEventListener('blur', () => saveNow());
    upd();
    list.append(el('div', { class: 'card qcard' },
      el('div', { class: 'qno' }, `문항 ${q.no}`), el('div', { class: 'qtext' }, q.q),
      el('div', { class: 'hint' }, '💡 ' + q.hint), ta, cnt));
  });
  show('write');
  away = null;
  updLeaveBadge();
  stopTimers();
  tickTimer = setInterval(tick, 500); tick();
  saveTimer = setInterval(() => saveNow(), 25000);
}
function stopTimers() { clearInterval(tickTimer); clearInterval(saveTimer); tickTimer = saveTimer = null; }

function remainMs() { return S.endsAt - (Date.now() + offset); }
function tick() {
  const ms = remainMs(), t = $('#timer');
  const sec = Math.max(0, Math.ceil(ms / 1000));
  t.textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  t.classList.toggle('warn', sec <= 300 && sec > 60); t.classList.toggle('danger', sec <= 60);
  const w = $('#warnMsg');
  if (sec <= 60) { w.style.display = ''; w.className = 'msg err'; w.textContent = '⏰ 1분 남았어요! 곧 자동으로 제출돼요.'; }
  else if (sec <= 300) { w.style.display = ''; w.className = 'msg info'; w.textContent = '⏰ 5분 남았어요. 마무리해 주세요.'; }
  else w.style.display = 'none';
  if (ms <= 0 && !submitting) doSubmit(true);
}

let savePromise = null;
async function saveNow() {
  if (!S || S.status !== 'running' || submitting) return;
  const body = Object.assign(dirty ? { answers } : {}, { vis: isAway() ? 0 : 1, ts: Date.now() }); // 바뀐 게 없으면 '살아있음'+화면 상태 신호만 가볍게 보냄
  dirty = false;
  savePromise = sapi('save', body, 30000);
  const r = await savePromise;
  const n = $('#savedAt');
  if (r.ok) n.textContent = '✔ 자동 저장됨 ' + new Date().toLocaleTimeString('ko-KR');
  else { dirty = true; n.textContent = '⚠ 저장 실패 — 인터넷을 확인하세요 (내용은 이 컴퓨터에 임시 보관 중)'; if (r.timeup || r.done) doSubmit(true); }
}

/* ───── 화면 이탈 감지 (다른 탭·창·프로그램으로 넘어가면 1회 감점 + 벗어난 시간 기록) ───── */
let away = null; // 이탈 중이면 { start }
const fmtSec = s => s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`;
const isAway = () => document.visibilityState !== 'visible' || !document.hasFocus();
function updLeaveBadge() {
  const b = $('#leaveBadge'), n = S ? (S.leaves || 0) : 0;
  b.classList.toggle('hidden', !n);
  b.textContent = n ? `⚠ 화면 이탈 ${n}회 · ${fmtSec(S.leaveSec || 0)}` + (S.leavePenalty > 0 ? ` (−${n * S.leavePenalty}점)` : '') : '';
}
function watching() { return S && S.status === 'running' && !submitting && !$('#screen-write').classList.contains('hidden'); }
function checkAway() {
  if (!watching()) return;
  if (isAway()) {
    if (!away) {
      away = { start: Date.now() };
      S.leaves = (S.leaves || 0) + 1; updLeaveBadge();
      sapi('away', { start: away.start }, 20000);
    }
  } else if (away) {
    const rec = away; away = null;
    sendLeave(rec, Date.now(), 0);
  }
}
function sendLeave(rec, end, attempt) {
  const secs = Math.max(0, Math.round((end - rec.start) / 1000));
  if (!attempt) { S.leaveSec = (S.leaveSec || 0) + secs; updLeaveBadge(); showLeaveModal(secs); }
  sapi('leave', { start: rec.start, end }, 20000).then(r => {
    if (r.ok && typeof r.leaves === 'number') { S.leaves = r.leaves; S.leaveSec = r.leaveSec; updLeaveBadge(); }
    else if (r.network && attempt < 5) setTimeout(() => sendLeave(rec, end, attempt + 1), 2000);
  });
}
function showLeaveModal(secs) {
  const n = S.leaves, p = S.leavePenalty;
  $('#mLeaveText').textContent = `이탈 시간 ${fmtSec(secs)} · 지금까지 ${n}회` + (p > 0 ? `, 감점 −${n * p}점` : '') + ' (누적 이탈 시간 ' + fmtSec(S.leaveSec || 0) + ')';
  $('#mLeave').classList.remove('hidden');
}
document.addEventListener('visibilitychange', checkAway);
['blur', 'focus', 'pageshow'].forEach(ev => window.addEventListener(ev, checkAway));
awayTimer = setInterval(checkAway, 700);
$('#mLeaveOk').onclick = () => $('#mLeave').classList.add('hidden');

/* ───── 제출 ───── */
$('#undSubmitBtn').onclick = () => {
  const empty = S.questions.filter(q => !(answers[q.id] || '').trim()).length;
  const w = $('#mSubmitWarn');
  w.classList.toggle('hidden', !empty); w.textContent = empty ? `아직 비어 있는 문항이 ${empty}개 있어요.` : '';
  $('#mSubmit').classList.remove('hidden');
};
$('#mSubmitNo').onclick = () => $('#mSubmit').classList.add('hidden');
$('#mSubmitYes').onclick = () => { $('#mSubmit').classList.add('hidden'); doSubmit(false); };

async function doSubmit(auto) {
  if (submitting) return;
  submitting = true; stopTimers(); lsSet();
  if (savePromise) { try { await savePromise; } catch (e) { } } // 진행 중인 자동 저장이 끝난 뒤 제출
  if (auto) { root.querySelectorAll('textarea').forEach(t => { t.disabled = true; }); await new Promise(res => setTimeout(res, Math.random() * 12000)); } // 시간 종료 때 한꺼번에 몰리지 않게 분산
  $('#mSubmit').classList.add('hidden');
  $('#busyTitle').textContent = auto ? '⏰ 시간이 끝나 자동으로 제출하고 있어요' : '답안을 제출하고 있어요';
  $('#busyErr').replaceChildren(); $('.spinner').classList.remove('hidden');
  $('#mBusy').classList.remove('hidden');
  let r = null;
  for (let i = 0; i < 6; i++) {
    r = await sapi('submit', { answers }, 120000);
    if (r.ok) break;
    if (!r.network) break;
    await new Promise(res => setTimeout(res, 2500 + Math.random() * 3000));
  }
  if (r && r.ok) {
    $('#mBusy').classList.add('hidden'); submitting = false;
    applyState(r); offerPdf(); return;
  }
  $('.spinner').classList.add('hidden');
  $('#busyErr').append(el('div', { class: 'msg err' }, (r && r.error) || '제출에 실패했어요.'),
    el('p', { class: 'sub' }, '내용은 이 컴퓨터에 보관되어 있어요. 인터넷을 확인한 뒤 다시 시도하세요.'),
    el('button', { class: 'btn', onclick: () => { submitting = false; doSubmit(auto); } }, '다시 시도'));
}

/* ───── 결과 ───── */
function levelOf(p) { return p >= 80 ? ['아주 잘 이해했어요 🎉', 'ok'] : p >= 60 ? ['대체로 이해했어요 👍', 'ok'] : p >= 40 ? ['조금 더 복습해 봐요 📖', 'warn'] : ['내 역할을 다시 한번 살펴봐요 🔎', 'danger']; }
const r1 = n => Math.round(n * 10) / 10;

let resTimer = null;
function updRemain() {
  const box = $('#resRemain'), ms = S.endsAt ? S.endsAt - (Date.now() + offset) : 0;
  if (ms > 0) { box.className = 'msg info'; box.textContent = '⏱ 남은 시험 시간 ' + String(Math.floor(Math.ceil(ms / 1000) / 60)).padStart(2, '0') + ':' + String(Math.ceil(ms / 1000) % 60).padStart(2, '0'); }
  else { box.className = 'msg okm'; box.textContent = '⏱ 시험 시간이 끝났어요.'; clearInterval(resTimer); }
}
function showResult() {
  stopTimers();
  clearInterval(resTimer); updRemain(); resTimer = setInterval(updRemain, 500);
  const R = S.result, pending = R.gradeStatus === '대기' || R.gradeStatus === '';
  $('#resMeta').textContent = `${S.cls}반 ${S.team}조 · 학번 ${S.sid} · 제출 ${R.submittedAt || ''}`;
  const sum = $('#resSummary'); sum.replaceChildren();
  const notice = $('#resNotice'); notice.replaceChildren();

  if (!S.showResult) {
    sum.append(el('div', { class: 'msg okm' }, '답안이 잘 제출되었어요. 채점 결과는 선생님이 확인한 뒤 안내해 주세요.'));
  } else if (pending) {
    sum.append(el('div', { class: 'msg okm' }, '답안이 안전하게 제출되었어요. 채점은 선생님이 진행한 뒤 안내해 줘요. 아래에서 내 답안을 PDF로 저장할 수 있어요.'));
  } else {
    const pct = R.max ? R.total / R.max * 100 : 0, [label, cls] = levelOf(pct);
    sum.append(el('div', { class: 'row', style: 'align-items:flex-end;gap:16px' },
      el('div', { class: 'score-big' }, `${r1(R.total)} / ${R.max}`), el('span', { class: 'chip ' + cls }, label)));
    if (R.leaves > 0) sum.append(el('div', { class: 'msg err', style: 'margin-top:10px' },
      `⚠ 시험 중 화면 이탈 ${R.leaves}회 (총 ${fmtSec(R.leaveSec || 0)})` + (R.penalty ? ` → 감점 −${r1(R.penalty)}점 (원점수 ${r1(R.raw)}점)` : '') + '. 선생님이 확인 후 조정할 수 있어요.'));
    S.roles.forEach(role => {
      const its = R.items.filter(i => i.role === role), got = its.reduce((a, i) => a + (i.score || 0), 0), mx = its.reduce((a, i) => a + i.max, 0);
      sum.append(el('div', { style: 'margin-top:12px' }, el('b', {}, role), ` — ${r1(got)} / ${mx}`, el('div', { class: 'bar' }, el('i', { style: `width:${mx ? got / mx * 100 : 0}%` }))));
    });
  }

  const list = $('#resList'); list.replaceChildren();
  let last = null;
  R.items.forEach(it => {
    if (it.role !== last) { last = it.role; list.append(el('div', { class: 'role-head' }, el('span', { class: 'chip' }, '역할'), el('h2', {}, it.role))); }
    const card = el('div', { class: 'card' },
      el('div', { class: 'row', style: 'justify-content:space-between' }, el('b', {}, `문항 ${it.no}. ${it.title}`),
        S.showResult && it.score != null ? el('span', { class: 'chip' }, `${r1(it.score)} / ${it.max}점`) : null),
      el('div', { class: 'sub', style: 'margin:.3em 0' }, it.q),
      el('div', { class: 'myans' }, it.answer || '(작성하지 않음)'));
    if (S.showResult && it.score != null) {
      if (it.feedback) card.append(el('div', { class: 'fb' }, '💬 ' + it.feedback));
      if (it.rubric && it.rubric.length) card.append(el('ul', { class: 'crit' }, it.rubric.map((t, i) => el('li', { class: it.hits[i] ? 'hit' : '' }, t))));
    }
    list.append(card);
  });
  show('result');
}
$('#refreshBtn').onclick = async () => { const r = await sapi('login'); if (r.ok) applyState(r); else msg('#resNotice', r.error); };

/* ───── PDF ───── */
function offerPdf() { if (!pdfOffered) { pdfOffered = true; $('#mPdf').classList.remove('hidden'); } }
$('#pdfBtn').onclick = makePdf;
$('#mPdfYes').onclick = () => { $('#mPdf').classList.add('hidden'); makePdf(); };
$('#mPdfNo').onclick = () => $('#mPdf').classList.add('hidden');

function makePdf() {
  const R = S.result, doc = $('#pdfDoc'); doc.replaceChildren();
  doc.append(el('h1', {}, '내 역할 이해도 점검'), el('div', { class: 'meta' },
    `${S.cls}반 ${S.team}조 · 학번 ${S.sid} · ${S.name} · 제출 ${R.submittedAt || ''}`, el('br'), '역할: ' + S.roles.join(', '),
    S.showResult && R.total != null && R.gradeStatus !== '대기' ? el('div', {}, `총점 ${r1(R.total)} / ${R.max}` + (R.leaves > 0 ? ` (화면 이탈 ${R.leaves}회·${fmtSec(R.leaveSec || 0)}, 감점 −${r1(R.penalty || 0)})` : '')) : null));
  let last = null;
  R.items.forEach(it => {
    if (it.role !== last) { last = it.role; doc.append(el('div', { class: 'pdf-role' }, '■ ' + it.role)); }
    const q = el('div', { class: 'pdf-q' }, el('b', {}, `문항 ${it.no}. ${it.title}`), el('div', {}, it.q), el('div', { class: 'pdf-a' }, it.answer || '(작성하지 않음)'));
    if (S.showResult && it.score != null) { q.append(el('div', {}, `점수: ${r1(it.score)} / ${it.max}`)); if (it.feedback) q.append(el('div', { class: 'pdf-fb' }, it.feedback)); }
    doc.append(q);
  });
  const name = `이해도점검_${S.sid}.pdf`;
  if (window.html2pdf) {
    html2pdf().set({ margin: [10, 10, 10, 10], filename: name, image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: '.pdf-q' } }).from(doc).save();
  } else { alert('PDF 도구를 불러오지 못했어요. 열리는 인쇄 창에서 "PDF로 저장"을 선택해 주세요.'); window.print(); }
}

/* ───── 시작 ───── */
const onBeforeUnload = e => { if (S && S.status === 'running' && !submitting) { e.preventDefault(); e.returnValue = ''; } };
window.addEventListener('beforeunload', onBeforeUnload);
window.UND_RUNNING = () => !!(S && S.status === 'running' && !submitting);   // 시험 중에는 공유 웹앱의 다른 탭으로 못 가게 막는 데 쓰임
unmountFn = () => {
  stopTimers(); clearInterval(resTimer); clearInterval(awayTimer);
  document.removeEventListener('visibilitychange', checkAway);
  ['blur', 'focus', 'pageshow'].forEach(ev => window.removeEventListener(ev, checkAway));
  window.removeEventListener('beforeunload', onBeforeUnload);
  window.UND_RUNNING = () => false;
};
(async function init() {
  msg('#introMsg', '불러오는 중…', 'info'); show('intro'); $('#startBtn').disabled = true;
  const r = await sapi('login');
  $('#startBtn').disabled = false;
  if (!r.ok) { $('#introTitle').textContent = '내 역할 이해도 점검'; return msg('#introMsg', r.error || '불러오지 못했어요.'); }
  msg('#introMsg', ''); applyState(r);
})();

    return function () { if (unmountFn) unmountFn(); };
    };
    current = BODY();
  }
  window.UNDS = { mount: mount, unmount: function () { if (current) { current(); current = null; } } };
})();
