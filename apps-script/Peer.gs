/* 동료평가 집계 저장 (서버) — Understanding.gs 와 같은 프로젝트에 별도 파일로 추가해요.
 *
 * 하는 일
 *  - 교사가 올린 구글 폼 응답 파일을 시트에 저장 → 다시 들어와도 다시 올릴 필요 없음
 *  - 교사 평가 점수(조별), 반영 비율, 20점 환산 급간 기준 저장
 *  - 계산한 동료평가 점수를 [개인채점] 시트(→ 채점표)에 반영
 * 계산은 화면(assets/peer-calc.js)에서 하고, 여기서는 저장·반영만 해요.
 * 만드는 시트: 동료평가_응답 / 동료평가_교사 / 동료평가_설정 (기존 시트는 건드리지 않음) */

var P_SH = { RAW: '동료평가_응답', TEACHER: '동료평가_교사', CFG: '동료평가_설정' };
var P_DEFAULT_CFG = {
  wTeacher: 40, wMate: 30, wClass: 30,          // 반영 비율(%) : 교사 / 조원 / 반 친구들
  teacherMax: 20, mateMax: 3, classMax: 16,     // 각 평가의 만점 (조원 1~3점, 반 친구 4문항×4점, 교사 점수는 교사가 정함)
  bands: [{ min: 85, score: 20 }, { min: 70, score: 16 }, { min: 55, score: 12 }, { min: 0, score: 8 }]   // 종합 비율(%) 이상 → 환산 점수
};

function peer_actions_() {
  return {
    peerGet:         { auth: 'a', run: P_get_ },
    peerSave:        { auth: 'a', run: P_save_ },
    peerClear:       { auth: 'a', run: P_clear_ },
    peerSaveCfg:     { auth: 'a', run: P_saveCfg_ },
    peerSaveTeacher: { auth: 'a', run: P_saveTeacher_ },
    peerApply:       { auth: 'a', run: P_apply_ }
  };
}

function P_sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (s) return s;
  try { s = ss_().insertSheet(name); } catch (e) { s = ss_().getSheetByName(name); if (!s) throw e; return s; }
  if (name === P_SH.TEACHER) { s.getRange(1, 1, 1, 4).setValues([['반', '조', '교사점수', '메모']]).setFontWeight('bold').setBackground('#e8f0fe'); s.getRange('A:D').setNumberFormat('@'); s.setFrozenRows(1); }
  if (name === P_SH.CFG) { s.getRange(1, 1, 1, 2).setValues([['항목', '값']]).setFontWeight('bold').setBackground('#e8f0fe'); s.getRange('A:B').setNumberFormat('@'); s.setFrozenRows(1); }
  return s;
}

function P_cfgAll_() {
  var s = P_sheet_(P_SH.CFG), v = s.getDataRange().getDisplayValues(), o = {};
  for (var i = 1; i < v.length; i++) { if (v[i][0]) { try { o[v[i][0]] = JSON.parse(v[i][1]); } catch (e) { o[v[i][0]] = v[i][1]; } } }
  return o;
}
function P_cfgSet_(key, val) {
  var s = P_sheet_(P_SH.CFG), v = s.getDataRange().getDisplayValues(), json = JSON.stringify(val);
  for (var i = 1; i < v.length; i++) if (v[i][0] === key) { s.getRange(i + 1, 2).setValue(json); return; }
  s.getRange(s.getLastRow() + 1, 1, 1, 2).setValues([[key, json]]);
}
function P_cfg_() {
  var all = P_cfgAll_(), c = JSON.parse(JSON.stringify(P_DEFAULT_CFG)), saved = all.cfg || {};
  Object.keys(c).forEach(function (k) { if (saved[k] !== undefined && saved[k] !== null) c[k] = saved[k]; });
  return c;
}

function P_get_() {
  var all = P_cfgAll_(), meta = all.meta || null, table = [];
  var sh = ss_().getSheetByName(P_SH.RAW);
  if (meta && sh && sh.getLastRow() > 0) table = sh.getDataRange().getDisplayValues();
  var t = P_sheet_(P_SH.TEACHER).getDataRange().getDisplayValues(), teacher = [];
  for (var i = 1; i < t.length; i++) if (t[i][0] !== '' || t[i][1] !== '') teacher.push({ cls: t[i][0], no: t[i][1], score: t[i][2] === '' ? null : Number(t[i][2]), memo: t[i][3] });
  return { exists: !!(meta && table.length > 1), meta: meta, table: table, teacher: teacher, cfg: P_cfg_() };
}

function P_save_(p) {
  var table = p.table;
  if (!Array.isArray(table) || table.length < 2) throw fail_('BAD_INPUT', '데이터 줄이 부족해요.');
  if (table.length > 1500) throw fail_('BAD_INPUT', '응답이 너무 많아요(1,500줄 이하).');
  var cols = 0;
  table.forEach(function (r) { if (!Array.isArray(r)) throw fail_('BAD_INPUT', '표 모양이 올바르지 않아요.'); cols = Math.max(cols, r.length); });
  if (cols > 250) throw fail_('BAD_INPUT', '열이 너무 많아요(250칸 이하).');
  var rect = table.map(function (r) { var o = []; for (var j = 0; j < cols; j++) o.push(r[j] == null ? '' : String(r[j]).slice(0, 3000)); return o; });
  return withLock_(function () {
    var sh = P_sheet_(P_SH.RAW);
    sh.clear();
    sh.getRange(1, 1, rect.length, cols).setNumberFormat('@').setValues(rect);
    sh.getRange(1, 1, 1, cols).setFontWeight('bold').setBackground('#e8f0fe'); sh.setFrozenRows(1);
    var meta = { fileName: String(p.fileName || '').slice(0, 120), uploadedAt: now_(), rows: rect.length - 1, cols: cols };
    P_cfgSet_('meta', meta);
    log_('관리자', '동료평가 응답 저장', meta.rows + '줄');
    return { meta: meta };
  });
}

function P_clear_() {
  return withLock_(function () {
    var sh = ss_().getSheetByName(P_SH.RAW); if (sh) sh.clear();
    P_cfgSet_('meta', null);
    log_('관리자', '동료평가 응답 삭제', '');
    return { ok: true };
  });
}

function P_saveCfg_(p) {
  var c = p.cfg || {}, out = {};
  ['wTeacher', 'wMate', 'wClass'].forEach(function (k) { var x = Number(c[k]); if (isNaN(x) || x < 0 || x > 100) throw fail_('BAD_INPUT', '반영 비율은 0~100 사이로 입력해 주세요.'); out[k] = x; });
  if (out.wTeacher + out.wMate + out.wClass <= 0) throw fail_('BAD_INPUT', '반영 비율의 합이 0보다 커야 해요.');
  ['teacherMax', 'mateMax', 'classMax'].forEach(function (k) { var x = Number(c[k]); if (isNaN(x) || x <= 0 || x > 1000) throw fail_('BAD_INPUT', '만점은 0보다 큰 숫자여야 해요.'); out[k] = x; });
  var b = (c.bands || []).map(function (x) { return { min: Number(x.min), score: Number(x.score) }; });
  if (!b.length || b.some(function (x) { return isNaN(x.min) || isNaN(x.score) || x.min < 0 || x.min > 100 || x.score < 0 || x.score > 20; })) throw fail_('BAD_INPUT', '급간은 "비율(0~100) 이상 → 점수(0~20)" 형태로 입력해 주세요.');
  b.sort(function (x, y) { return y.min - x.min; });
  if (b[b.length - 1].min > 0) throw fail_('BAD_INPUT', '가장 낮은 급간의 기준은 0%여야 해요(점수가 비는 학생이 없도록).');
  out.bands = b;
  return withLock_(function () { P_cfgSet_('cfg', out); log_('관리자', '동료평가 비율·급간 저장', ''); return { cfg: P_cfg_() }; });
}

function P_saveTeacher_(p) {
  var items = Array.isArray(p.items) ? p.items : [], max = P_cfg_().teacherMax, rows = [];
  items.forEach(function (x) {
    var cls = String(x.cls == null ? '' : x.cls).trim(), no = String(x.no == null ? '' : x.no).trim();
    if (!cls || !no) return;
    var sc = x.score === null || x.score === '' || x.score === undefined ? '' : Number(x.score);
    if (sc !== '' && (isNaN(sc) || sc < 0 || sc > max)) throw fail_('BAD_SCORE', cls + '반 ' + no + '조 교사 점수는 0~' + max + ' 사이로 입력해 주세요.');
    rows.push([cls, no, sc, String(x.memo || '').slice(0, 300)]);
  });
  return withLock_(function () {
    var sh = P_sheet_(P_SH.TEACHER);
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows.map(function (r) { return [r[0], r[1], r[2] === '' ? '' : String(r[2]), r[3]]; }));
    return { saved: rows.length };
  });
}

/* 계산된 점수를 개인채점(→ 채점표)에 넣어요: 동료원점수=종합 비율(%), 동료응답수=받은 조원 평가 수, 동료환산=20점 환산 */
function P_apply_(p) {
  var rows = Array.isArray(p.rows) ? p.rows : [];
  if (!rows.length || rows.length > 2000) throw fail_('BAD_INPUT', '반영할 학생이 없거나 너무 많아요.');
  return withLock_(function () {
    var stud = readAll_('students'), bySid = {};
    stud.forEach(function (s) { var d = String(s['학번']).replace(/\D/g, ''); if (d) bySid[d] = s; });
    var ssAll = readAll_('sscore'), ssMap = {}, res = { saved: 0, notFound: [] };
    ssAll.forEach(function (r) { ssMap[r['팀ID'] + '|' + r['이름']] = r; });
    rows.forEach(function (x) {
      var s = bySid[String(x.sid == null ? '' : x.sid).replace(/\D/g, '')];
      if (!s) { res.notFound.push(String(x.sid)); return; }
      var sc = Number(x.scaled), raw = Number(x.raw);
      if (isNaN(sc) || sc < 0 || sc > 20 || isNaN(raw)) return;
      var k = s['팀ID'] + '|' + s['이름'];
      if (!ssMap[k]) { ssMap[k] = { 팀ID: s['팀ID'], 이름: s['이름'], 학번: s['학번'] }; ssAll.push(ssMap[k]); }
      ssMap[k]['동료원점수'] = Math.round(raw * 100) / 100; ssMap[k]['동료응답수'] = Number(x.n) || 0; ssMap[k]['동료환산'] = sc; ssMap[k]['수정일시'] = now_();
      res.saved++;
    });
    rewrite_('sscore', ssAll);
    refreshView_();
    log_('관리자', '동료평가 점수 채점표 반영', res.saved + '명');
    res.notFound = res.notFound.slice(0, 30);
    return res;
  });
}
