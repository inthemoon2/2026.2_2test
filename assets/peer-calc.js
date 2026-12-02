/* 동료평가(구글 폼 응답) 집계 — 화면과 분리한 계산 코드
 *
 * 설문 구조 (2026. 2학기 2차 조별 발표 및 조원 평가)
 *   · 조원 평가: 학번 · 이름 · 우리 조 → [평가할 조원 이름 + 도움 정도(1~3)] × 최대 5명 → 최하점 사유
 *   · 조별 평가: [평가할 조 선택 + 4문항(1~4) + 잘한 점 + 보완할 점] × 최대 9블록
 * 같은 질문이 여러 번 반복되므로 "열 이름"이 아니라 "열 순서"로 묶어서 읽어요.
 *
 * analyze(표, 명단, 옵션) → 결과. 서버 호출이 없는 순수 계산이라 브라우저와 node 에서 모두 돌아가요. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PeerCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ITEMS = [
    { key: 'q1', label: '문제 이해', re: /문제를?\s*해결하려는/ },
    { key: 'q2', label: '데이터 이해', re: /어떤\s*데이터/ },
    { key: 'q3', label: '사회 문제 도움', re: /사회\s*문제/ },
    { key: 'q4', label: '설명 가능', re: /친구에게/ }
  ];
  var s = function (v) { return v == null ? '' : String(v).trim(); };
  var num = function (v) { var t = s(v).replace(/[^\d.\-]/g, ''); if (t === '' || t === '-' || t === '.') return null; var x = parseFloat(t); return isNaN(x) ? null : x; };
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  var nameKey = function (v) { return s(v).replace(/\([^)]*\)/g, '').replace(/\s+/g, ''); };

  /* 학번: 숫자만 남기고, 4자리(1724 = 1학년 7반 24번)와 5자리(10724)를 같은 학생으로 봐요 */
  function sidKeys(v) {
    var d = s(v).replace(/\D/g, ''), out = [];
    if (!d) return out;
    out.push(d);
    if (d.length === 4) out.push(d[0] + '0' + d[1] + d.slice(2));
    else if (d.length === 5 && d[1] === '0') out.push(d[0] + d[2] + d.slice(3));
    return out;
  }

  /* ───────── 1) 열 찾기 ───────── */
  function detect(head) {
    var h = head.map(s), c = { sid: -1, name: -1, team: -1, pairs: [], reason: -1, blocks: [] }, cur = null;
    for (var j = 0; j < h.length; j++) {
      var t = h[j];
      if (c.sid < 0 && /학번/.test(t)) { c.sid = j; continue; }
      if (c.name < 0 && /^이름$/.test(t)) { c.name = j; continue; }
      if (c.team < 0 && /우리\s*조/.test(t)) { c.team = j; continue; }
      if (/평가할\s*조원/.test(t)) {
        cur = null;
        if (j + 1 < h.length && /조원은|도움이\s*되었/.test(h[j + 1])) { c.pairs.push({ name: j, score: j + 1 }); j++; } else c.pairs.push({ name: j, score: -1 });
        continue;
      }
      if (/최하점/.test(t)) { c.reason = j; cur = null; continue; }
      if (/평가할\s*조\s*선택/.test(t)) { cur = { team: j, q1: -1, q2: -1, q3: -1, q4: -1, good: -1, improve: -1 }; c.blocks.push(cur); continue; }
      if (cur) {
        var hit = false;
        for (var k = 0; k < ITEMS.length; k++) { if (cur[ITEMS[k].key] < 0 && ITEMS[k].re.test(t)) { cur[ITEMS[k].key] = j; hit = true; break; } }
        if (hit) continue;
        if (cur.good < 0 && /잘한\s*점/.test(t)) { cur.good = j; continue; }
        if (cur.improve < 0 && /보완/.test(t)) { cur.improve = j; continue; }
      }
    }
    return c;
  }

  /* ───────── 2) 집계 ───────── */
  function analyze(table, roster, opts) {
    opts = opts || {};
    var excludeSelf = opts.excludeSelf !== false, excludeOwnTeam = opts.excludeOwnTeam !== false, lastOnly = opts.lastOnly !== false;
    if (!table || table.length < 2) throw new Error('데이터 줄이 부족해요. 구글 폼 응답 시트를 그대로 내려받은 파일인지 확인해 주세요.');
    var col = detect(table[0]);
    if (col.sid < 0) throw new Error('"학번" 열을 찾지 못했어요. 구글 폼 응답 시트(첫 줄이 질문 제목인 파일)를 올려 주세요.');
    if (!col.pairs.length && !col.blocks.length) throw new Error('"평가할 조원 이름" 또는 "평가할 조 선택" 열을 찾지 못했어요. 질문 제목을 바꾸지 않은 응답 파일인지 확인해 주세요.');

    // 명단 색인
    var bySid = {}, byTeam = {}, byNameTeam = {}, teams = {};
    roster.forEach(function (m) {
      var st = { cls: s(m.cls), no: s(m.no), sid: s(m.sid), name: s(m.name), n: 0, sum: 0, dist: {}, min: null, responded: false };
      m._st = st;
      sidKeys(st.sid).forEach(function (k) { if (!bySid[k]) bySid[k] = st; });
      var tk = st.cls + '|' + st.no;
      (byTeam[tk] = byTeam[tk] || []).push(st);
      var nk = nameKey(st.name) + '|' + st.no;
      (byNameTeam[nk] = byNameTeam[nk] || []).push(st);
      teams[tk] = teams[tk] || { cls: st.cls, no: st.no, size: 0, memN: 0, memSum: 0, presN: 0, presSum: 0, itemSum: [0, 0, 0, 0], itemN: [0, 0, 0, 0], comments: [] };
      teams[tk].size++;
    });
    var students = roster.map(function (m) { return m._st; });

    var body = table.slice(1).filter(function (r) { return r.some(function (x) { return s(x) !== ''; }); });
    var notes = { rows: body.length, used: 0, dup: 0, evalUnmatched: [], targetUnmatched: [], selfSkipped: 0, ownTeamSkipped: 0, teamMismatch: [], badTeam: 0, noClass: 0, memberRatings: 0, presRatings: 0, lowestZero: 0 };

    // 같은 학번이 여러 번 낸 경우 → 마지막 응답만
    var order = [], seen = {};
    body.forEach(function (r, i) {
      var ev = bySid[sidKeys(r[col.sid])[0]] || sidKeys(r[col.sid]).map(function (k) { return bySid[k]; }).filter(Boolean)[0];
      var key = ev ? 'S' + ev.sid : 'R' + s(r[col.sid]) + '|' + (col.name >= 0 ? nameKey(r[col.name]) : '');
      if (lastOnly && seen[key] != null) { notes.dup++; order[seen[key]] = null; }
      seen[key] = order.length; order.push({ r: r, ev: ev, row: i + 2 });
    });
    order = order.filter(Boolean);

    var pairsOut = [], comments = [], lowReasons = [], respondedEv = {}, unmatchedSeen = {}, unmatchedT = {};

    order.forEach(function (o) {
      var r = o.r, ev = o.ev;
      var evName = col.name >= 0 ? s(r[col.name]) : '', formTeam = col.team >= 0 ? parseInt(s(r[col.team]), 10) : NaN;
      if (!ev && evName && !isNaN(formTeam)) {   // 학번이 안 맞으면 이름+조로 한 번 더
        var cand = byNameTeam[nameKey(evName) + '|' + formTeam] || [];
        if (cand.length === 1) ev = cand[0];
      }
      if (!ev) {
        var uk = s(r[col.sid]) + ' ' + evName;
        if (!unmatchedSeen[uk]) { unmatchedSeen[uk] = 1; notes.evalUnmatched.push(uk.trim() || '(빈 응답, 줄 ' + o.row + ')'); }
        return;
      }
      notes.used++; ev.responded = true;
      var tk = ev.cls + '|' + ev.no, mates = byTeam[tk] || [];
      if (!isNaN(formTeam) && String(formTeam) !== ev.no) notes.teamMismatch.push(ev.sid + ' ' + ev.name + ' (폼 ' + formTeam + '조 / 명단 ' + ev.no + '조)');

      // 조원 평가
      var givenLow = [];
      col.pairs.forEach(function (p) {
        var typed = s(r[p.name]), sc = p.score >= 0 ? num(r[p.score]) : null;
        if (!typed && sc == null) return;
        if (!typed || sc == null) return;
        var key = nameKey(typed), hit = mates.filter(function (m) { return nameKey(m.name) === key; });
        if (!hit.length) hit = mates.filter(function (m) { return m.name.length > 2 && nameKey(m.name).slice(1) === key; });
        if (!hit.length && key.length >= 2) hit = mates.filter(function (m) { var mk = nameKey(m.name); return mk.indexOf(key) >= 0 || key.indexOf(mk) >= 0; });
        if (hit.length !== 1) { var t2 = ev.name + '→' + typed; if (!unmatchedT[t2]) { unmatchedT[t2] = 1; notes.targetUnmatched.push(ev.cls + '반 ' + ev.no + '조 ' + ev.name + ' 가 쓴 "' + typed + '"' + (hit.length > 1 ? ' (동명이인)' : '')); } return; }
        var tg = hit[0];
        if (tg === ev && excludeSelf) { notes.selfSkipped++; return; }
        tg.n++; tg.sum += sc; tg.dist[sc] = (tg.dist[sc] || 0) + 1; tg.min = tg.min == null ? sc : Math.min(tg.min, sc);
        teams[tk].memN++; teams[tk].memSum += sc; notes.memberRatings++;
        pairsOut.push({ evaluator: ev.sid, target: tg.sid, score: sc });
        givenLow.push({ name: tg.name, sc: sc });
      });
      var reason = col.reason >= 0 ? s(r[col.reason]) : '';
      if (reason && !/^(없음|없다|없어요|x|-|해당\s*없음|해당없음|아니오|아니요)\.?$/i.test(reason)) {
        var low = givenLow.length ? Math.min.apply(null, givenLow.map(function (g) { return g.sc; })) : null;
        lowReasons.push({ cls: ev.cls, no: ev.no, sid: ev.sid, name: ev.name, targets: givenLow.filter(function (g) { return low != null && g.sc === low; }).map(function (g) { return g.name + '(' + g.sc + '점)'; }), reason: reason });
      }

      // 조별 평가 (다른 조 발표)
      col.blocks.forEach(function (b) {
        var tn = parseInt(s(r[b.team]), 10);
        if (isNaN(tn)) return;
        var vals = ITEMS.map(function (it) { return b[it.key] >= 0 ? num(r[b[it.key]]) : null; });
        if (!vals.some(function (v) { return v != null; })) return;
        if (tn === parseInt(ev.no, 10) && excludeOwnTeam) { notes.ownTeamSkipped++; return; }
        var T = teams[ev.cls + '|' + tn];
        if (!T) { notes.badTeam++; return; }
        T.presN++; notes.presRatings++;
        vals.forEach(function (v, i) { if (v != null) { T.presSum += v; T.itemSum[i] += v; T.itemN[i]++; } });
        var good = b.good >= 0 ? s(r[b.good]) : '', imp = b.improve >= 0 ? s(r[b.improve]) : '';
        if (good || imp) T.comments.push({ fromNo: ev.no, good: good, improve: imp });
      });
    });

    // 학생별 결과
    var stuOut = students.map(function (st) {
      var size = (byTeam[st.cls + '|' + st.no] || []).length, exp = Math.max(0, size - 1);
      return { cls: st.cls, no: st.no, sid: st.sid, name: st.name, n: st.n, sum: st.sum, avg: st.n ? r2(st.sum / st.n) : null, dist: st.dist, min: st.min, expected: exp, responded: st.responded };
    });
    var sidNum = function (x) { var d = x.sid.replace(/\D/g, ''); return d ? parseInt(d, 10) : Infinity; };
    stuOut.sort(function (a, b) { return (sidNum(a) - sidNum(b)) || (Number(a.cls) - Number(b.cls)) || (Number(a.no) - Number(b.no)) || a.name.localeCompare(b.name, 'ko'); });

    // 반 · 조별 결과
    var teamOut = Object.keys(teams).map(function (k) {
      var T = teams[k];
      return { cls: T.cls, no: T.no, size: T.size, memN: T.memN, memSum: r2(T.memSum), presN: T.presN, presSum: r2(T.presSum), presAvg: T.presN ? r2(T.presSum / T.presN) : null,
        itemAvg: T.itemSum.map(function (v, i) { return T.itemN[i] ? r2(v / T.itemN[i]) : null; }), comments: T.comments };
    }).sort(function (a, b) { return (Number(a.cls) - Number(b.cls)) || (Number(a.no) - Number(b.no)); });
    var byCls = {};
    teamOut.forEach(function (t) { (byCls[t.cls] = byCls[t.cls] || []).push(t); });
    Object.keys(byCls).forEach(function (c) {
      var rk = byCls[c].filter(function (t) { return t.presAvg != null; }).sort(function (a, b) { return b.presAvg - a.presAvg; }), prev = null, pos = 0;
      rk.forEach(function (t, i) { if (t.presAvg !== prev) { pos = i + 1; prev = t.presAvg; } t.rank = pos; });
    });

    var notResponded = stuOut.filter(function (x) { return !x.responded; });
    return { cols: { pairs: col.pairs.length, blocks: col.blocks.length, hasReason: col.reason >= 0 }, students: stuOut, teams: teamOut, lowReasons: lowReasons, notResponded: notResponded, notes: notes, pairs: pairsOut,
      comments: teamOut.reduce(function (a, t) { t.comments.forEach(function (c) { a.push({ cls: t.cls, no: t.no, fromNo: c.fromNo, good: c.good, improve: c.improve }); }); return a; }, []) };
  }

  /* ───────── 3) 교사 40 · 조원 30 · 반 친구 30 → 20점 환산 ─────────
   * 평가마다 만점이 달라서(조원 1~3점, 반 친구 4문항×4점=16점, 교사 점수는 교사가 정한 만점)
   * 먼저 "자기 만점 대비 비율(%)"로 맞춘 뒤 비율대로 합쳐요.
   *   교사 비율   = 그 조의 교사 점수 ÷ 교사 만점
   *   조원 비율   = 내가 받은 조원 점수의 평균 ÷ 3
   *   반 친구 비율 = 우리 조가 다른 조들에게 받은 건당 평균 ÷ 16
   *   종합(%) = 교사×40% + 조원×30% + 반 친구×30%  (비율 합이 100이 아니어도 비율대로 계산)
   * 값이 없는 평가가 있으면 있는 것끼리 비율을 다시 맞추고 "일부 항목만 반영"으로 표시해요.
   * 종합(%)가 급간 기준의 어느 칸에 들어가는지로 20점 환산 점수를 정해요. */
  function bandScore(pct, bands) {
    var b = (bands || []).slice().sort(function (x, y) { return y.min - x.min; });
    for (var i = 0; i < b.length; i++) if (pct >= b[i].min) return b[i].score;
    return b.length ? b[b.length - 1].score : null;
  }
  function finalize(res, teacher, cfg) {
    var tmap = {}, team = {}, clamp = function (x) { return Math.max(0, Math.min(1, x)); };
    (teacher || []).forEach(function (t) { if (t.score != null && t.score !== '' && !isNaN(Number(t.score))) tmap[s(t.cls) + '|' + s(t.no)] = Number(t.score); });
    res.teams.forEach(function (t) { team[t.cls + '|' + t.no] = t; });
    var W = { t: Number(cfg.wTeacher) || 0, m: Number(cfg.wMate) || 0, c: Number(cfg.wClass) || 0 };
    return res.students.map(function (st) {
      var k = st.cls + '|' + st.no, T = team[k], comp = [], miss = [];
      var rt = tmap[k] != null && cfg.teacherMax > 0 ? clamp(tmap[k] / cfg.teacherMax) : null;
      var rm = st.n ? clamp(st.avg / cfg.mateMax) : null;
      var rc = T && T.presN ? clamp(T.presAvg / cfg.classMax) : null;
      var parts = [['교사 평가', rt, W.t], ['조원 평가', rm, W.m], ['반 친구 평가', rc, W.c]], sw = 0, sv = 0;
      parts.forEach(function (p) { if (p[2] <= 0) return; if (p[1] == null) miss.push(p[0]); else { sw += p[2]; sv += p[2] * p[1]; } });
      var pct = sw > 0 ? Math.round(sv / sw * 1000 + 1e-9) / 10 : null;   // 부동소수점 오차로 84.75 가 84.7 이 되지 않도록 아주 작은 값을 더해요
      return { cls: st.cls, no: st.no, sid: st.sid, name: st.name, n: st.n,
        teacher: rt == null ? null : Math.round(rt * 1000) / 10, mate: rm == null ? null : Math.round(rm * 1000) / 10, klass: rc == null ? null : Math.round(rc * 1000) / 10,
        pct: pct, scaled: pct == null ? null : bandScore(pct, cfg.bands), complete: sw > 0 && !miss.length, missing: miss };
    });
  }

  return { analyze: analyze, detect: detect, sidKeys: sidKeys, ITEMS: ITEMS, finalize: finalize, bandScore: bandScore };
});
