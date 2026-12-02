/* 돈워리 베이비해피 앱 화면. 규칙·데이터 계산은 app/prototype/index.html과 같아요. */
const D = window.AIHYETAEK_DATA;
D.national.forEach((r, i) => r._id = 'n' + i);
D.local.forEach((r, i) => r._id = 'l' + i);
const BY = {}; [...D.national, ...D.local].forEach(r => BY[r._id] = r);

// 오늘 날짜 (?today=2026-12-02 로 바꿔서 확인할 수 있어요)
const TODAY = (() => {
  const q = new URLSearchParams(location.search).get('today');
  const t = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? new Date(q + 'T00:00:00') : new Date();
  t.setHours(0, 0, 0, 0); return t;
})();
const MIN_DATE = '2018-01-01', MAX_DATE = '2027-12-31';
const ORD_TXT = ['', '첫째', '둘째', '셋째 이상'];
const GUS = [...new Set(D.local.map(r => r.구군))].sort((a, b) => a.localeCompare(b, 'ko'));

/* ---------- 저장 ---------- */
const KEY = 'aihyetaek.v1';
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.gu && s.birth && s.order ? s : null; } catch (e) { return null; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
let STATE = load();
let DRAFT = Object.assign({ gu: '', birth: '', order: 0 }, STATE || {});

/* ---------- 도우미 (프로토타입과 동일) ---------- */
const esc = s => (s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const d = s => s ? new Date(s + 'T00:00:00') : null;
const p2 = n => String(n).padStart(2, '0');
const fmt = dt => `${dt.getFullYear()}.${p2(dt.getMonth() + 1)}.${p2(dt.getDate())}`;
const iso = dt => `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
function addYears(dt, n) { const x = new Date(dt); x.setFullYear(x.getFullYear() + n); return x; }

function inRange(birth, s, e) {
  const S = d(s), E = d(e);
  if (S && birth < S) return false;
  if (E && birth > E) return false;
  return true;
}
function overlaps(a1, a2, s, e) {
  const S = d(s) || new Date('1900-01-01'), E = d(e) || new Date('2100-01-01');
  return a1 <= E && S <= a2;
}
function orderOk(r, ORDER) {
  const t = [r.혜택명, r.대상, r.자녀순위조건].join(' ');
  const mentionsFirst = /첫째|첫 째|모든 출생아|출생순위 (무관|상관없이)|전 자녀/.test(t);
  if (ORDER === 1 && !mentionsFirst && /(둘째|두 ?째|2자녀|셋째|넷째)\S*\s*(이상|이후|부터)/.test(t)) return false;
  if (ORDER === 2 && !mentionsFirst && !/둘째/.test(t) && /(셋째|넷째|3자녀)\S*\s*(이상|이후|부터)/.test(t)) return false;
  return true;
}
// 신청기한 읽기 (계산은 프로토타입과 같고, 끝나는 날·남은 날을 함께 돌려줘요)
function deadline(text, birth) {
  if (!text || !/(출생|출산)/.test(text)) return null;
  const cands = [[/(\d+)\s*개월/, 'M'], [/(\d+)\s*일\s*(이내|안|까지|전)/, 'D'], [/(\d+)\s*년/, 'Y']]
    .map(([re, u]) => { const m = text.match(re); return m ? { i: m.index, n: +m[1], u } : null; })
    .filter(Boolean).sort((a, b) => a.i - b.i);
  if (!cands.length) return null;
  const c = cands[0], end = new Date(birth);
  if (c.u === 'M') end.setMonth(end.getMonth() + c.n);
  else if (c.u === 'D') end.setDate(end.getDate() + c.n);
  else end.setFullYear(end.getFullYear() + c.n);
  const verb = /^사용|사용기간/.test(text) ? '사용' : '신청';
  const left = Math.round((end - TODAY) / 864e5);
  const base = { end, left, verb, date: fmt(end) };
  if (birth > TODAY) return { ...base, cls: 'ok', unborn: true, txt: `${fmt(end)}까지 ${verb}` };
  if (left < 0) return { ...base, cls: 'over', txt: `${verb}기한이 지났을 수 있어요` };
  if (left <= 30) return { ...base, cls: left <= 7 ? 'red' : 'soon', txt: `D-${left} ${verb} 마감` };
  return { ...base, cls: 'ok', txt: `${fmt(end)}까지 ${verb}` };
}
const dday = n => n === 0 ? 'D-DAY' : `D-${n}`;
function badge(dl) {
  if (!dl) return '';
  if (dl.cls === 'over') return '<span class="dl over">기한 지남</span>';
  if (dl.unborn) return '<span class="dl ok">태어난 뒤 시작</span>';
  return `<span class="dl ${dl.cls}">${dday(dl.left)}</span>`;
}
function trustInfo(t) {
  if (/담당/.test(t)) return { c: 'g', t: '✓ 담당 부서 확인', why: '담당 부서에 직접 확인한 내용이에요.' };
  if (/공식|공공DB|^상$/.test(t)) return { c: 'b', t: '▤ 공식 자료 기준', why: '기관 공식 페이지·공고·조례를 바탕으로 정리했어요.' };
  return { c: 'n', t: '◌ 확인 전 · 신청 전에 꼭 확인해요', why: '아직 기관에 확인하지 못했어요. 신청 전에 담당 기관에 꼭 확인해 주세요.' };
}
const trustLabel = t => { const i = trustInfo(t); return `<span class="lab ${i.c}">${i.t}</span>`; };
function srcUrl(u) {
  if (!u) return null;
  const first = u.split(/\s+|,\s*|;\s*/).find(x => /^https?:/.test(x));
  if (!first) return null;
  let host = ''; try { host = new URL(first).hostname.replace(/^www\./, ''); } catch (e) {}
  return { url: first, host };
}
const isPlan = r => /예정|개편안/.test(r.상태 || '');
const scopeOf = r => r.구군 ? (/부산시|부산형/.test(r.혜택명 + r.메모) ? '부산시' : r.구군) : '전국 공통';
const nameOf = r => r.혜택명.replace(/^\[부산시 공통\]\s*/, '');
const amountOf = r => r.금액 || '금액은 담당 기관에 확인해요';
const per = r => {
  const s = r.적용출생일_시작 ? r.적용출생일_시작.replace(/-/g, '.') : '';
  const e = r.적용출생일_끝 ? r.적용출생일_끝.replace(/-/g, '.') : '';
  return `적용 기간 ${s || '처음'} ~ ${e || '지금까지'} (${r.적용기준.split('(')[0]} 기준)`;
};

/* ---------- 찾기 (프로토타입 run()과 같은 규칙) ---------- */
let CACHE = null;
function compute(s) {
  const key = [s.gu, s.birth, s.order].join('|');
  if (CACHE && CACHE.key === key) return CACHE;
  const birth = d(s.birth), lifeEnd = addYears(birth, 13), ORDER = +s.order, gu = s.gu;
  const natBirth = D.national.filter(r => /^출생일/.test(r.적용기준) && inRange(birth, r.적용출생일_시작, r.적용출생일_끝) && orderOk(r, ORDER));
  const locDated = D.local.filter(r => r.구군 === gu && (r.적용출생일_시작 || r.적용출생일_끝) && inRange(birth, r.적용출생일_시작, r.적용출생일_끝) && orderOk(r, ORDER));
  const aroundBirth = r => /임신|출산|산모|분만|난임|미숙아|선천성/.test(r.혜택명) && !/크레딧|전기요금/.test(r.혜택명);
  const pregStart = new Date(birth); pregStart.setDate(pregStart.getDate() - 300);
  const pregEnd = new Date(birth); pregEnd.setDate(pregEnd.getDate() + 90);
  const natPeriod = D.national.filter(r => !/^출생일/.test(r.적용기준) && orderOk(r, ORDER) &&
    (aroundBirth(r) ? overlaps(pregStart, pregEnd, r.적용출생일_시작, r.적용출생일_끝)
                    : overlaps(birth, lifeEnd, r.적용출생일_시작, r.적용출생일_끝)));
  const groups = {};
  natPeriod.forEach(r => (groups[r.혜택ID] ||= []).push(r));
  const g2 = Object.values(groups).map(list => list.slice().sort((a, b) => (a.적용출생일_시작 || '').localeCompare(b.적용출생일_시작 || '')));
  const locOther = D.local.filter(r => r.구군 === gu && !(r.적용출생일_시작 || r.적용출생일_끝) && orderOk(r, ORDER));
  const g1 = [...natBirth, ...locDated].map(r => ({ r, dl: deadline(r.신청기한, birth) }));
  // 타임라인 순서: 열려 있는 것(가까운 순) → 기한을 계산할 수 없는 것 → 기한 지난 것
  const rank = x => !x.dl ? 1 : x.dl.cls === 'over' ? 2 : 0;
  g1.sort((a, b) => rank(a) - rank(b) || (a.dl && b.dl ? a.dl.end - b.dl.end : 0));
  const dls = {}; g1.forEach(x => dls[x.r._id] = x.dl);
  CACHE = { key, birth, gu, ORDER, g1, g2, g3: locOther, dls, born: birth <= TODAY,
    age13: lifeEnd <= TODAY,
    total: g1.length + g2.length + locOther.length };
  return CACHE;
}

/* ---------- 조각 ---------- */
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';

function card(r, o = {}) {
  const plan = isPlan(r);
  const dl = o.dl;
  return `<a class="card ${plan ? 'plan' : ''} ${dl && dl.cls === 'over' ? 'past' : ''}" href="#/detail/${r._id}">
    <div class="row"><div style="min-width:0">
      <div class="scope">${esc(scopeOf(r))}${r.버전 ? ` · ${esc(r.버전)}` : ''}</div>
      <div class="name">${esc(nameOf(r))}</div></div>${o.noChev ? '' : CHEV}</div>
    <div class="amt">${esc(amountOf(r))}</div>
    ${o.showDeadline && r.신청기한 ? `<div class="meta"><b style="color:var(--ink)">신청기한</b> ${esc(r.신청기한)}</div>` : ''}
    <div class="labs">${plan ? '<span class="lab plan">발표안 · 확정 전</span>' : ''}${trustLabel(r.신뢰도)}</div>
  </a>`;
}

function timeline(g1, born) {
  const dated = g1.filter(x => x.dl && x.dl.cls !== 'over'), over = g1.filter(x => x.dl && x.dl.cls === 'over'), none = g1.filter(x => !x.dl);
  const node = ({ r, dl }) => {
    const cls = dl.cls === 'over' ? 'over' : dl.cls === 'red' ? 'red' : '';
    const head = dl.cls === 'over' ? `<span class="dt mute">${dl.date}까지 ${dl.verb}</span>${badge(dl)}`
      : `<span class="dt">${dl.unborn && !born ? '태어나면 ' : ''}${dl.date}까지 ${dl.verb}</span>${badge(dl)}`;
    return `<li class="tl-i ${cls}"><div class="tl-d">${head}</div>${card(r, { dl })}</li>`;
  };
  const noneNode = none.length ? `<li class="tl-i none"><div class="tl-d"><span class="dt mute">신청기한은 카드에서 확인해요</span></div>
    <div class="list">${none.map(({ r }) => card(r, { dl: null, showDeadline: true })).join('')}</div></li>` : '';
  return `<ul class="tl">${dated.map(node).join('')}${noneNode}${over.map(node).join('')}</ul>`;
}

function group2(list) {
  const first = list[0];
  const gname = list.length > 1 ? first.혜택명.replace(/\s*(v\d+.*|\d{4}.*|\(.*\))$/, '') || first.혜택명 : first.혜택명;
  return `<div class="grp"><div class="gh"><div class="scope">전국 공통${list.length > 1 ? ` · 기간별 ${list.length}개 규칙` : ''}</div><div class="name">${esc(gname)}</div></div>
    ${list.map(r => `<a class="ver ${isPlan(r) ? 'plan' : ''}" href="#/detail/${r._id}">
      <div class="vb"><div class="vp">${esc(per(r))}${r.버전 ? ` · ${esc(r.버전)}` : ''}</div>
      <div class="va">${esc(amountOf(r))}</div>
      ${isPlan(r) ? '<div class="labs" style="margin-top:6px"><span class="lab plan">발표안 · 확정 전</span></div>' : ''}</div>${CHEV}</a>`).join('')}
    <div class="labs" style="margin:0 0 12px">${trustLabel(first.신뢰도)}</div></div>`;
}

function topBar(title, backFn = true) {
  return `<header class="bar">${backFn ? `<button class="back-btn" data-act="back" aria-label="뒤로 가기">${BACK}</button>` : ''}<div class="t">${esc(title)}</div></header>`;
}
const empty = (t, s, btn) => `<div class="empty"><b>${t}</b>${s}${btn || ''}</div>`;
function summaryLine(c) {
  return `${fmt(c.birth)} ${c.born ? '출생' : '출산 예정'} · ${c.gu} · ${ORD_TXT[c.ORDER]}`;
}

/* ---------- 화면 ---------- */
function screenResults() {
  const c = compute(STATE);
  const open = c.g1.filter(x => x.dl && x.dl.cls !== 'over').sort((a, b) => a.dl.end - b.dl.end);
  const nx = open[0];
  const nextHtml = nx ? `<a class="next ${nx.dl.cls === 'red' ? 'red' : ''}" href="#/deadline"><span class="tx"><b>${c.born ? '가장 가까운 마감' : '태어나면 가장 먼저 챙길 것'}</b>${esc(nameOf(nx.r))} · ${nx.dl.date}까지</span>${c.born ? badge(nx.dl) : ''}${CHEV}</a>` : '';
  const g3show = c.g3.slice(0, 5), g3more = c.g3.slice(5);
  const notices = [];
  if (!c.born) notices.push('아직 태어나기 전이라 <b>출산 예정일</b> 기준으로 계산했어요. 실제 출생일이 정해지면 날짜를 바꿔 주세요.');
  if (c.age13) notices.push('아이가 12세를 넘었어요. 이 서비스는 0~12세 혜택을 기준으로 해서 받을 수 있는 혜택이 많지 않아요.');
  return `<section class="screen"><div class="brand"><i></i><span class="wm"><b>‘돈’</b>워리 <b class="bb">B</b>ㅔ이비 해피</span><span class="priv">민간 서비스 · 정부와 무관</span></div>
    <div class="summary">
      <div class="who"><span>${esc(summaryLine(c))}</span><a href="#/me" aria-label="내 정보 바꾸기">바꾸기</a></div>
      ${c.total ? `<div class="big">혜택 <b>${c.total}</b>가지를<br>찾았어요</div>` : '<div class="big">찾은 혜택이 없어요</div>'}
      <div class="pills">
        <button class="pill" data-scroll="s1">${c.born ? '출생일 기준' : '태어나면'} <b>${c.g1.length}</b></button>
        <button class="pill" data-scroll="s2">자라면서 받는 것 <b>${c.g2.length}</b></button>
        <button class="pill" data-scroll="s3">조건 맞으면 <b>${c.g3.length}</b></button>
      </div>
      ${nextHtml}
    </div>
    ${notices.map(n => `<div class="notice">${n}</div>`).join('')}
    <div class="sec" id="s1"><h2>${c.born ? '이 출생일에 해당하는 혜택' : '태어나면 받을 수 있는 혜택'}<span class="cnt">${c.g1.length}</span></h2>
      <p class="lead">${c.born ? '출생일 기준으로 받을 수 있는지와 금액이 정해져요. 신청기한 순으로 모았어요.' : '출산 예정일 기준이에요. 태어난 날부터 신청기한이 시작돼요.'}</p>
      ${c.g1.length ? timeline(c.g1, c.born) : empty('해당하는 혜택이 없어요', '이 출생일에 딱 맞는 혜택이 없을 수 있어요. 아래 혜택도 확인해 보세요.')}</div>
    <div class="sec" id="s2"><h2>아이가 자라는 동안 받는 국가 혜택<span class="cnt">${c.g2.length}</span></h2>
      <p class="lead">받는 달·쓰는 해에 따라 금액이 바뀌어요. 이 아이가 0~12세인 동안 겹치는 규칙만 모았어요.</p>
      ${c.g2.length ? c.g2.map(group2).join('') : empty('해당하는 혜택이 없어요', '이 나이에 겹치는 국가 혜택 규칙이 없어요.')}</div>
    <div class="sec" id="s3"><h2>${esc(c.gu)} · 조건이 맞으면<span class="cnt">${c.g3.length}</span></h2>
      <p class="lead">출생일과 상관없이 소득·가구 조건 등을 보는 혜택이에요. 눌러서 누가 받을 수 있는지 확인해 주세요.</p>
      ${c.g3.length ? `<div class="list">${g3show.map(r => card(r)).join('')}</div>
        ${g3more.length ? `<div id="more" hidden class="list" style="margin-top:10px">${g3more.map(r => card(r)).join('')}</div>
        <button class="btn ghost" style="margin-top:12px" data-act="more">나머지 ${g3more.length}개 더 보기</button>` : ''}`
        : empty('해당하는 혜택이 없어요', `${esc(c.gu)}에서 따로 찾은 혜택이 없어요.`)}</div>
    <div class="sec"><p class="about" style="margin:26px 0 24px">돈워리 베이비해피는 민간 서비스이며 정부·지자체와 관련이 없어요. 신청 전에 꼭 담당 기관에서 한 번 더 확인해 주세요.</p></div>
  </section>`;
}

function screenDeadline() {
  const c = compute(STATE);
  const open = c.g1.filter(x => x.dl && x.dl.cls !== 'over').sort((a, b) => a.dl.end - b.dl.end);
  const nodl = c.g1.filter(x => !x.dl).length, over = c.g1.filter(x => x.dl && x.dl.cls === 'over').length;
  return `<section class="screen"><div class="brand"><i></i>마감</div>
    <div class="pad"><h1 class="q" tabindex="-1" style="font-size:24px">${c.born ? '놓치면 안 되는 신청 마감' : '태어나면 챙길 신청 마감'}</h1>
    <p class="qs">${esc(summaryLine(c))}${c.born ? '' : ' · 출산 예정일 기준'}</p>
    ${open.length ? `<div class="list">${open.map(({ r, dl }) => `<a class="card ${dl.cls === 'red' ? '' : ''}" href="#/detail/${r._id}">
        <div class="row"><div class="scope">${esc(scopeOf(r))}</div>${badge(dl)}</div>
        <div class="name">${esc(nameOf(r))}</div>
        <div class="amt" style="font-size:22px;-webkit-line-clamp:2">${esc(dl.date)}<span style="font-size:15px;font-weight:600;color:var(--sub)"> 까지 ${dl.verb}</span></div>
        <div class="meta">${esc(amountOf(r))}</div></a>`).join('')}</div>`
      : empty('지금 열려 있는 마감이 없어요', c.g1.length ? '출생일 기준 혜택의 신청기한이 모두 지났거나 날짜를 계산할 수 없어요.' : '이 출생일에 해당하는 출생일 기준 혜택이 없어요.', '<a class="btn ghost sm" href="#/">결과 보기</a>')}
    ${(nodl || over) ? `<p class="about" style="margin-top:18px">${over ? `기한이 지났을 수 있는 혜택 ${over}개` : ''}${over && nodl ? ', ' : ''}${nodl ? `기한을 날짜로 계산할 수 없는 혜택 ${nodl}개` : ''}는 이 목록에서 뺐어요. 결과 화면의 카드에서 확인해 주세요.</p>` : ''}
    <p class="about" style="margin-top:12px">기한은 ${c.born ? '출생일' : '출산 예정일'}을 기준으로 계산한 날짜예요. 정확한 날짜는 신청 전에 담당 기관에서 확인해 주세요.</p></div></section>`;
}

function screenMe() {
  const s = STATE;
  return `<section class="screen"><div class="brand"><i></i>내 정보</div>
    <div class="pad"><h1 class="q" tabindex="-1" style="font-size:24px">우리 아이 정보</h1>
    <p class="qs">바꾸면 결과가 바로 다시 계산돼요. 이 기기에만 저장돼요.</p>
    <a class="setrow" href="#/edit/gu"><span class="vb"><span class="k">사는 곳</span><br><span class="v">${esc(s.gu)}</span></span><span class="ed">바꾸기</span></a>
    <a class="setrow" href="#/edit/date"><span class="vb"><span class="k">${d(s.birth) > TODAY ? '출산 예정일' : '아이 출생일'}</span><br><span class="v">${fmt(d(s.birth))}</span></span><span class="ed">바꾸기</span></a>
    <a class="setrow" href="#/edit/order"><span class="vb"><span class="k">몇째</span><br><span class="v">${ORD_TXT[s.order]}</span></span><span class="ed">바꾸기</span></a>
    <div class="setrow dis" aria-disabled="true"><span class="vb"><span class="k">아이 추가</span><br><span class="v">다른 아이도 함께 보기</span></span><span class="ed">준비 중</span></div>
    <h2 style="font-size:18px;margin:26px 4px 10px">데이터 안내</h2>
    <div class="priv-box"><b>민간 서비스예요.</b> 돈워리 베이비해피는 정부·지자체와 관련이 없어요.</div>
    <div class="about">
      <p><b>출처·확인일</b> 금액·조건은 각 기관 공식 페이지와 조례를 바탕으로 정리했고, 모든 카드에 확인일과 출처 링크를 붙였어요.</p>
      <p><b>신청 전 확인</b> 소득·거주·신청기한은 바뀔 수 있어요. 신청하기 전에 꼭 담당 기관에서 한 번 더 확인해 주세요.</p>
      <p><b>기준일</b> 2026-12-02 기준. 전국 공통 ${D.national.length}개 규칙, 부산 16개 구·군 ${D.local.length}개 항목을 담았어요.</p>
      <p><b>2027 개편안</b> 점선 카드는 발표된 안이에요. 확정되기 전이라 달라질 수 있어요.</p>
    </div>
    <button class="linkbtn" style="margin-top:12px" data-act="reset">처음부터 다시 입력하기</button></div></section>`;
}

/* 온보딩 · 편집 */
function qGu(edit) {
  return `<h1 class="q" tabindex="-1">${edit ? '사는 곳을 골라 주세요' : '어느 구·군에 사세요?'}</h1>
    <p class="qs">부산 16개 구·군 시범판이에요. 구마다 받는 지원이 달라요.</p>
    <div class="grid2">${GUS.map(g => `<button class="opt" data-gu="${esc(g)}" aria-pressed="${DRAFT.gu === g}">${esc(g)}<span class="chk"></span></button>`).join('')}</div><div class="spacer"></div>`;
}
function qDate() {
  const years = []; for (let y = 2018; y <= 2027; y++) years.push(y);
  const cy = DRAFT.birth ? +DRAFT.birth.slice(0, 4) : 0;
  return `<h1 class="q" tabindex="-1">아이 출생일을<br>알려 주세요</h1>
    <p class="qs">아직 태어나기 전이면 <b>출산 예정일</b>을 넣어 주세요.</p>
    <div class="datebox"><label for="bd">출생일 또는 출산 예정일</label>
      <input id="bd" type="date" min="${MIN_DATE}" max="${MAX_DATE}" value="${esc(DRAFT.birth)}" aria-describedby="bdmsg">
      <div class="chips" role="group" aria-label="태어난 해 빠르게 고르기">${years.map(y => `<button class="chip" data-year="${y}" aria-pressed="${cy === y}">${y}</button>`).join('')}</div>
      <div class="msg" id="bdmsg" role="status">2018년 1월 1일부터 2027년 12월 31일까지 고를 수 있어요.</div></div>`;
}
function qOrder() {
  const o = [[1, '첫째', '첫 아이예요'], [2, '둘째', '위에 형·누나가 있어요'], [3, '셋째 이상', '위에 두 명 이상 있어요']];
  return `<h1 class="q" tabindex="-1">몇째 아이예요?</h1>
    <p class="qs">몇째인지에 따라 지원 금액이 달라지는 혜택이 있어요.</p>
    <div class="stack">${o.map(([v, t, s]) => `<button class="opt big" data-ord="${v}" aria-pressed="${+DRAFT.order === v}"><span>${t}<small>${s}</small></span><span class="chk"></span></button>`).join('')}</div>`;
}
function screenStart(step) {
  const dots = `<div class="dots" role="img" aria-label="3단계 중 ${step}단계">${[1, 2, 3].map(i => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}"></span>`).join('')}</div>`;
  const bar = `<header class="bar">${step > 1 ? `<button class="back-btn" data-act="back" aria-label="이전 질문">${BACK}</button>` : '<span style="width:48px"></span>'}${dots}</header>`;
  const hero = step === 1 ? `<div class="hero"><span class="wm big"><b>‘돈’</b>워리 <b class="bb">B</b>ㅔ이비 해피</span><span class="tag">민간 서비스 · 정부와 무관</span></div>` : '';
  const body = step === 1 ? qGu(false) : step === 2 ? qDate() : qOrder();
  const cta = step === 2 ? `<div class="cta"><button class="btn" id="next" disabled>다음</button></div>` : '';
  return `<section class="screen">${bar}<div class="pad">${hero}${body}</div>${cta}</section>`;
}
function screenEdit(which) {
  const t = { gu: '사는 곳 바꾸기', date: '출생일 바꾸기', order: '몇째 바꾸기' }[which];
  const body = which === 'gu' ? qGu(true) : which === 'date' ? qDate() : qOrder();
  const cta = which === 'date' ? `<div class="cta"><button class="btn" id="next" disabled>저장하기</button></div>` : '';
  return `<section class="screen">${topBar(t)}<div class="pad">${body}</div>${cta}</section>`;
}

function screenDetail(id) {
  const r = BY[id];
  if (!r) return `<section class="screen">${topBar('혜택 상세')}<div class="pad">${empty('혜택을 찾을 수 없어요', '목록으로 돌아가 다시 골라 주세요.', '<a class="btn ghost sm" href="#/">결과 보기</a>')}</div></section>`;
  const c = STATE ? compute(STATE) : null;
  const dl = c ? c.dls[id] : null;
  const plan = isPlan(r);
  const src = srcUrl(r.출처URL);
  const ti = trustInfo(r.신뢰도);
  const amt = amountOf(r);
  const who = [r.대상 || r.대상조건, r.자녀순위조건 && `몇째: ${r.자녀순위조건}`, r.연령구간 && `나이: ${r.연령구간}`, r.지급방식 && `지급: ${r.지급방식}`].filter(Boolean);
  const memo = (r.메모 || '').trim();
  const prep = memo.split(/(?<=[.。])\s+/).filter(x => /(준비물|구비서류|구비\s*[:：]\s*\S|지참|신분증|통장 ?사본)/.test(x)).join(' ');
  let dlHtml = '';
  if (dl) {
    const pre = dl.unborn ? '태어나면 ' : '';
    dlHtml = `<div class="dlbox">${badge(dl)}<span>${dl.cls === 'over' ? `${dl.date}까지였어요 · ${esc(dl.txt)}` : `${pre}${dl.date}까지 ${dl.verb}`}</span></div>
      <p class="sm" style="margin-top:6px">${dl.unborn ? '출산 예정일' : '출생일'} ${esc(fmt(c.birth))} 기준으로 계산했어요.</p>`;
  }
  return `<section class="screen">${topBar(nameOf(r))}
    <div class="d-head"><div class="d-scope"><span class="sc">${esc(scopeOf(r))}</span>${r.버전 ? `<span>${esc(r.버전)}</span>` : ''}${plan ? '<span class="lab plan">발표안 · 확정 전</span>' : ''}</div>
      <h1 class="d-name" tabindex="-1">${esc(nameOf(r))}</h1></div>
    <div class="d-amt ${plan ? 'plan' : ''}"><div class="k">받을 수 있는 금액</div><div class="v ${amt.length > 40 ? 'long' : ''}">${esc(amt)}</div>
      ${plan ? '<p class="sm" style="margin-top:8px;font-size:14px;color:var(--sub)">발표된 안이에요. 확정되기 전이라 달라질 수 있어요.</p>' : ''}</div>
    <div class="dsec"><h3>누가 받나요?</h3>${who.length ? who.map(x => `<p>${esc(x)}</p>`).join('') : '<p>대상은 담당 기관에 확인해 주세요.</p>'}</div>
    <div class="dsec"><h3>신청기한</h3><p>${esc(r.신청기한 || '정해진 기한이 따로 적혀 있지 않아요. 담당 기관에 확인해 주세요.')}</p>${dlHtml}</div>
    <div class="dsec"><h3>신청처</h3><p>${esc(r.신청처 || '담당 기관')}</p></div>
    ${prep ? `<div class="dsec"><h3>준비물</h3><p>${esc(prep)}</p></div>` : ''}
    ${memo ? `<div class="dsec memo"><h3>참고</h3><p>${esc(memo)}</p></div>` : ''}
    <div class="trustbox"><div>${trustLabel(r.신뢰도)} <span>${esc((r.확인일 || '').replace(/-/g, '.'))} 확인</span></div>
      <div style="margin-top:6px">${esc(ti.why)}</div>
      ${src ? `<a class="src" href="${esc(src.url)}" target="_blank" rel="noopener">출처 보기 · ${esc(src.host)} ›</a>` : ''}
      <div style="margin-top:4px">돈워리 베이비해피는 민간 서비스예요. 신청 전에 꼭 담당 기관에서 확인해 주세요.</div></div>
    <div class="spacer"></div>
    <div class="dcta">${src ? `<a class="btn" href="${esc(src.url)}" target="_blank" rel="noopener">신청하러 가기</a>
      <div class="btn-note">출처·신청 안내 페이지(${esc(src.host)})가 새 탭에서 열려요</div>`
      : `<button class="btn" disabled>안내 페이지 주소가 없어요</button><div class="btn-note">${esc(r.신청처 || '담당 기관')}에 직접 문의해 주세요</div>`}</div>
  </section>`;
}

/* ---------- 라우터 ---------- */
const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
let stack = [], scrollMem = {}, curHash = null;

function route() {
  const h = location.hash || '#/';
  const parts = h.replace(/^#\//, '').split('/');
  const head = parts[0] || 'home';
  if (!STATE && head !== 'start') { location.replace('#/start/1'); return null; }
  return { head, a: parts[1] };
}

function render() {
  const rt = route(); if (!rt) return;
  const h = location.hash || '#/';
  // 방향 정하기
  let dir = 'fwd';
  if (stack.length > 1 && stack[stack.length - 2] === h) { stack.pop(); dir = 'back'; }
  else if (stack[stack.length - 1] !== h) stack.push(h);
  else dir = 'none';
  const isTab = ['home', 'deadline', 'me'].includes(rt.head);
  const prevTab = ['home', 'deadline', 'me'].includes((curHash || '').replace(/^#\//, '').split('/')[0] || 'home');
  if (dir === 'fwd' && isTab && prevTab && curHash) dir = 'fade';
  if (curHash) scrollMem[curHash] = view.scrollTop;

  let html;
  switch (rt.head) {
    case 'start': { const n = Math.min(3, Math.max(1, +rt.a || 1)); html = screenStart(n); break; }
    case 'edit': DRAFT = Object.assign({ gu: '', birth: '', order: 0 }, STATE); html = screenEdit(rt.a); break;
    case 'detail': html = screenDetail(rt.a); break;
    case 'deadline': html = screenDeadline(); break;
    case 'me': html = screenMe(); break;
    default: html = screenResults();
  }
  view.innerHTML = html;
  const sc = view.firstElementChild;
  sc.classList.add(dir === 'back' ? 'back' : dir === 'fade' ? 'fade' : 'fwd');
  if (dir === 'none') sc.style.animation = 'none';
  tabs.hidden = !isTab;
  tabs.querySelectorAll('a').forEach(a => {
    const t = a.dataset.tab, on = (t === 'home' && rt.head === 'home') || t === rt.head;
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  view.scrollTop = dir === 'back' ? (scrollMem[h] || 0) : 0;
  curHash = h;
  document.title = '돈워리 베이비해피 · ' + ({ start: '시작', edit: '정보 바꾸기', detail: '혜택 상세', deadline: '마감', me: '내 정보' }[rt.head] || '결과');
  if (dir !== 'back') sc.querySelector('h1[tabindex]')?.focus({ preventScroll: true });
  bind(rt);
}

function go(hash) { location.hash = hash; }
function back() { if (stack.length > 1) history.back(); else go('#/'); }

function commit() {
  STATE = { gu: DRAFT.gu, birth: DRAFT.birth, order: +DRAFT.order };
  save(STATE); CACHE = null; scrollMem = {};
}
const validDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= MIN_DATE && v <= MAX_DATE && !isNaN(new Date(v + 'T00:00:00'));

function bind(rt) {
  const edit = rt.head === 'edit';
  const step = rt.head === 'start' ? Math.min(3, Math.max(1, +rt.a || 1)) : 0;
  const which = edit ? rt.a : ['gu', 'date', 'order'][step - 1];
  view.querySelectorAll('[data-gu]').forEach(b => b.onclick = () => {
    DRAFT.gu = b.dataset.gu;
    view.querySelectorAll('[data-gu]').forEach(x => x.setAttribute('aria-pressed', x === b));
    setTimeout(() => { if (edit) { commit(); history.back(); } else go('#/start/2'); }, 160);
  });
  view.querySelectorAll('[data-ord]').forEach(b => b.onclick = () => {
    DRAFT.order = +b.dataset.ord;
    view.querySelectorAll('[data-ord]').forEach(x => x.setAttribute('aria-pressed', x === b));
    setTimeout(() => {
      if (!(DRAFT.gu && DRAFT.birth)) { go('#/start/1'); return; }
      commit(); if (edit) history.back(); else { stack = ['#/']; location.replace('#/'); }
    }, 160);
  });
  const inp = view.querySelector('#bd');
  if (inp) {
    const nextBtn = view.querySelector('#next'), msg = view.querySelector('#bdmsg');
    const upd = () => {
      const v = inp.value, ok = validDate(v);
      nextBtn.disabled = !ok;
      msg.classList.remove('err');
      if (!v) msg.textContent = '2018년 1월 1일부터 2027년 12월 31일까지 고를 수 있어요.';
      else if (!ok) { msg.textContent = '2018년 1월 1일부터 2027년 12월 31일 사이 날짜만 고를 수 있어요.'; msg.classList.add('err'); }
      else {
        DRAFT.birth = v;
        const fut = d(v) > TODAY;
        msg.textContent = fut ? `${fmt(d(v))} · 아직 태어나기 전이에요. 출산 예정일로 계산할게요.` : `${fmt(d(v))} 출생으로 계산할게요.`;
      }
      view.querySelectorAll('[data-year]').forEach(c => c.setAttribute('aria-pressed', ok && v.slice(0, 4) === c.dataset.year));
    };
    inp.addEventListener('input', upd); inp.addEventListener('change', upd); upd();
    view.querySelectorAll('[data-year]').forEach(c => c.onclick = () => {
      const y = +c.dataset.year, cur = inp.value && validDate(inp.value) ? d(inp.value) : TODAY;
      let m = cur.getMonth(), day = cur.getDate();
      const t = new Date(y, m, day); if (t.getMonth() !== m) day = 28; // 2월 29일 보정
      inp.value = `${y}-${p2(m + 1)}-${p2(day)}`; upd();
    });
    nextBtn.onclick = () => {
      if (nextBtn.disabled) return;
      DRAFT.birth = inp.value;
      if (edit) { commit(); history.back(); } else go('#/start/3');
    };
  }
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-scroll]'); if (!t) return;
  if (t.dataset.act === 'back') back();
  else if (t.dataset.act === 'more') { document.getElementById('more').hidden = false; t.remove(); }
  else if (t.dataset.act === 'reset') {
    if (confirm('저장된 정보를 지우고 처음부터 다시 입력할까요?')) {
      try { localStorage.removeItem(KEY); } catch (er) {}
      STATE = null; DRAFT = { gu: '', birth: '', order: 0 }; CACHE = null; stack = []; curHash = null; location.hash = '#/start/1';
    }
  } else if (t.dataset.scroll) { document.getElementById(t.dataset.scroll)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
});
window.addEventListener('hashchange', render);
render();
