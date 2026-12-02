/* 이해도 점검 — 서버 호출 도우미 (공유 웹앱의 PJ.api 를 그대로 사용)
 * 서버가 돌려주는 값은 { ok:true/false, ... } 모양이라, 이 파일이 오류를 같은 모양으로 맞춰 줘요. */
(function () {
  const BUSY = /잠금|[Ll]ock|too many|동시|일시적|busy|접속자가 많아/;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function once(action, payload, token) {
    try {
      const d = await PJ.api(action, payload || {}, token);
      return (d && typeof d === 'object') ? d : { ok: true, data: d };
    } catch (e) {
      const net = e.code === 'NETWORK' || e.code === 'BAD_RESPONSE';
      return { ok: false, network: net, auth: e.code === 'BAD_TOKEN' || e.code === 'EXPIRED' || e.code === 'FORBIDDEN', error: e.message || '오류가 발생했어요.' };
    }
  }
  async function call(action, payload, token) {
    let r = null;
    for (let i = 0; i < 5; i++) {
      r = await once(action, payload, token);
      if (r && r.ok === false && !r.network && BUSY.test(r.error || '') && i < 4) { await sleep(1500 * (i + 1) + Math.random() * 2500); continue; }
      break;
    }
    if (r && r.ok === false && !r.network && BUSY.test(r.error || '')) { r.error = '지금 접속자가 많아 서버가 바빠요. 잠시 뒤 다시 시도해 주세요. (내용은 이 컴퓨터에 보관 중)'; r.network = true; }
    if (r && r.auth) r.error = '로그인이 풀렸어요. 페이지를 새로고침해서 다시 로그인해 주세요.';
    return r;
  }
  const cap = a => 'und' + a.charAt(0).toUpperCase() + a.slice(1);
  window.UNDAPI = {
    student: function (a, p) { return call(cap(a), p, PJ.store.get('pj_token') || ''); },
    admin: function (a, p) { return call(cap(a), p, PJ.store.get('pj_admin') || ''); }
  };
  window.el = function (tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in (attrs || {})) {
      if (k === 'class') n.className = attrs[k];
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c)); });
    return n;
  };
})();
