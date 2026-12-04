/* 돈워리 베이비해피 앱 화면 v2 (설문 + 조건 맞춰 보기). 날짜 계산 규칙은 app/prototype/index.html과 같아요. */
const D = window.AIHYETAEK_DATA;
D.national.forEach((r, i) => r._id = 'n' + i);
/* 지역 자료: data.js에는 전국 공통 + 시·군·구 목록(DWB_REGIONS)만 있고, 고른 시·도 파일(data/<코드>.js)만 불러와요 */
const REG = window.DWB_REGIONS || {}, CODE = window.DWB_CODE || {};
const BY = {}; D.national.forEach(r => BY[r._id] = r);
const LOADED = {}, LOADING = {}, ALLLOCAL = [];
const sgOf = (r, sido) => sido === '부산광역시' ? r.구군 : r.구군.replace(sido + ' ', '');
function prepLocal(sido, rows) {
  const ix = Object.keys(CODE).indexOf(sido);
  rows.forEach((r, i) => { r._id = 'l' + ix + '_' + i; r._sido = sido; r._sg = sgOf(r, sido); r._auto = sido !== '부산광역시'; BY[r._id] = r; ALLLOCAL.push(r); });
  LOADED[sido] = rows;
}
function loadSido(sido) {   // 고른 시·도 파일 하나만 불러와요(한 번 불러온 건 다시 안 받아요)
  if (LOADED[sido]) return Promise.resolve(LOADED[sido]);
  if (LOADING[sido]) return LOADING[sido];
  return LOADING[sido] = new Promise(res => {
    const done = ok => { delete LOADING[sido]; if (!LOADED[sido]) { const rows = (window.DWB_LOCAL && window.DWB_LOCAL[sido]) || []; prepLocal(sido, ok ? rows : []); if (!ok) LOADED[sido].failed = true; } indexRid(); res(LOADED[sido]); };
    const sc = document.createElement('script'); sc.src = 'data/' + CODE[sido] + '.js?v=7';
    sc.onload = () => done(true); sc.onerror = () => done(false); document.head.appendChild(sc);
  });
}
const localFor = (sido, gu) => (LOADED[sido] || []).filter(r => (r._sg === '_본청' || (gu && r._sg === gu)) && !dongOf(r));   // 동 단위 혜택은 빼요(구까지만)

// 오늘 날짜 (?today=2026-12-02 로 바꿔서 확인할 수 있어요)
const TODAY = (() => {
  const q = new URLSearchParams(location.search).get('today');
  const t = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? new Date(q + 'T00:00:00') : new Date();
  t.setHours(0, 0, 0, 0); return t;
})();
const MIN_DATE = '2018-01-01', MAX_DATE = '2027-12-31';
const ORD_TXT = ['', '첫째', '둘째', '셋째 이상'];
const gusOf = sido => (REG[sido] || []).filter(x => x !== '_본청');
const SIDOS = Object.keys(REG);
const READY_SIDO = '부산광역시';
const hasGu = sido => gusOf(sido).length > 0;

/* 2026년 기준 중위소득 (월, 원). 출처: 보건복지부 고시 '2026년 기준 중위소득' (4인 6,494,738원, 전년 대비 6.51% 인상)
   https://www.mohw.go.kr/menu.es?mid=a10708010900  · 복지로 안내 https://www.bokjiro.go.kr/ssis-tbu/cms/pc/news/promotion/1308418_1118.html
   7인 이상은 7인 값으로 계산해요(8인 이상 증가분은 고시 원문에서 확인 필요). */
const MEDIAN_2026 = { 1: 2564238, 2: 4199292, 3: 5359036, 4: 6494738, 5: 7556719, 6: 8555952, 7: 9515150 };
/* 2025년 기준 중위소득 (월, 원) — 지난 기준 참고용. 4인 6,097,773원. 출처: 보건복지부 '2025년 기준 중위소득' (복지로 안내 https://www.bokjiro.go.kr/ssis-tbu/cms/pc/news/promotion/1306979_1118.html) */
const MEDIAN_2025 = { 1: 2392013, 2: 3932658, 3: 5025353, 4: 6097773, 5: 7108192, 6: 8064805, 7: 8988428 };
const MEDIAN_SRC = 'https://www.mohw.go.kr/menu.es?mid=a10708010900';
const MEDIAN_NOTE = "보건복지부 '2026년 기준 중위소득' (제77차 중앙생활보장위원회 2025.7.31 의결 · 보건복지부 고시). 2025년은 같은 부처의 '2025년 기준 중위소득'. 고시 번호는 위 링크의 고시 원문에서 확인해요.";
const manFloor = w => Math.floor(w / 10000);
const fmtMan = w => manFloor(w).toLocaleString() + '만원';
const hhnOf = S => known(S.hhN) && +S.hhN >= 1 ? Math.min(7, Math.round(+S.hhN)) : 0;
const incKnown = S => known(S.incM) && String(S.incM) !== '' && !isNaN(+S.incM);
function myPct(S) { const n = hhnOf(S); return n && incKnown(S) ? +S.incM * 10000 / MEDIAN_2026[n] * 100 : null; }
function incStatus(N, p) { const df = p - N; return df <= -5 ? 'ok' : df >= 5 ? 'no' : 'unk'; }   // 통과 / 초과 / 근접(±5%p)
const INC_WORD = { ok: '통과', no: '초과', unk: '근접' };
const incNum = r => { const v = (r.조건_소득상한 || '').trim(); return /^\d+(\.\d+)?$/.test(v) ? +v : null; };
/* 데이터의 '상위 N%'·'하위 N%'는 쉬운 말로 바꿔 보여 줘요 ('차상위'는 그대로) */
const plain = t => (t || '').replace(/통상임금\s*(\d+)\s*%/g, '월급의 $1%').replace(/통상임금/g, '월급').replace(/(소득\s*)?(?<!차)상위\s*약?\s*(\d+(?:\.\d+)?)\s*%/g, '소득이 높은 쪽 $2%').replace(/(소득\s*)?(?<!차)하위\s*약?\s*(\d+(?:\.\d+)?)\s*%/g, '소득이 낮은 쪽 $2%');
const hasPlain = t => /(?<!차)(상위|하위)\s*약?\s*\d/.test(t || '');
const BANDS = [50, 100, 150, 180, 200];
const bandLabel = b => b === '?' || b === '' || b == null ? '잘 모르겠어요' : +b === 999 ? '중위 200% 초과' : `중위 ${b}% 이하`;

/* ---------- 설문 선택지 ---------- */
const OPT = {
  sit: [['prep', '임신 준비 중'], ['infert', '난임 진단·시술 중'], ['preg', '임신 중'], ['born', '아이를 낳았어요'], ['raising', '아이를 키우고 있어요']],
  infStage: [['diag', '진단만'], ['iui', '인공수정'], ['ivf_fresh', '체외수정(신선)'], ['ivf_frozen', '체외수정(동결)'], ['egg', '난자 채취·동결']],
  marriage: [['legal', '법적 혼인'], ['de', '사실혼']],
  order: [[1, '첫째'], [2, '둘째'], [3, '셋째 이상']],
  twin: [['n', '한 명이에요'], ['y', '쌍둥이(이상)예요']],
  onestop: [['y', '네, 출생신고 때 같이 신청했어요'], ['n', '아니요, 따로 신청할 거예요']],
  hhN: [[1, '1명'], [2, '2명'], [3, '3명'], [4, '4명'], [5, '5명'], [6, '6명'], [7, '7명 이상']],
  dual: [['dual', '맞벌이예요'], ['single', '한 사람만 일해요'], ['none', '둘 다 일하지 않아요']],
  role: [['mom', '엄마예요'], ['dad', '아빠예요'], ['other', '다른 보호자예요']],
  empMe: [['y', '가입돼 있어요'], ['n', '가입하지 않았어요']],
  empSp: [['y', '가입돼 있어요'], ['n', '가입하지 않았어요'], ['none', '배우자가 없어요']],
  hh: [['single_parent', '한부모 (미혼모·미혼부 포함)'], ['grand', '조손 가정'], ['disab', '장애 (부모 또는 아이)'], ['basic', '기초생활·차상위'], ['teen', '청소년 산모 (만 24세 이하)'], ['multicult', '다문화'], ['adopt', '입양 가정'], ['mil', '군인 가족'], ['farm', '농어업인'], ['nk', '북한이탈주민'], ['none', '해당 없음']],
  care: [['parent', '엄마·아빠가 직접'], ['grand', '조부모·친척이'], ['service', '돌봄 서비스(아이돌보미 등)'], ['daycare', '어린이집']],
  health: [['premie', '이른둥이예요 (37주 전에 태어났거나 2.5kg 미만)'], ['congen', '선천성 이상 진단을 받았어요'], ['screen', '신생아 청각·대사이상 검사에서 재검사나 진단을 받았어요'], ['highrisk', '임신 중 고위험 임신질환으로 입원했어요 (조기진통·임신중독증 등)'], ['none', '해당 없어요']],
  months: [['lt6', '6개월 미만'], ['6to12', '6개월~1년'], ['gt12', '1년 이상']],
};
const INF_TOKEN = { diag: '진단', iui: '인공수정', ivf_fresh: '체외수정_신선', ivf_frozen: '체외수정_동결', egg: '난자채취' };
const INF_LABEL = { 진단: '진단', 인공수정: '인공수정', 체외수정_신선: '체외수정(신선)', 체외수정_동결: '체외수정(동결)', 난자채취: '난자 채취·동결' };
const HH_TOKEN = { single_parent: '한부모', grand: '조손', disab: '장애', basic: '기초생활', teen: '청소년산모', multicult: '다문화', adopt: '입양', mil: '군인', farm: '농어업', nk: '북한이탈' };
const HH_LAB = { 한부모: '한부모(미혼모·미혼부 포함) 가정', 조손: '조손 가정', 장애: '장애인 가정', 기초생활: '기초생활·차상위 가구', 청소년산모: '청소년 산모(만 24세 이하)', 다문화: '다문화 가정', 입양: '입양 가정', 군인: '군인 가족', 농어업: '농어업인', 북한이탈: '북한이탈주민', 다태아: '다태아(쌍둥이 등) 가정', 다자녀: '다자녀 가정', 저소득: '저소득 가구' };
const optTxt = (k, v) => (OPT[k].find(o => String(o[0]) === String(v)) || [0, ''])[1];

/* ---------- 저장 (v2, v1 정보는 옮겨 와요) ---------- */
const KEY = 'aihyetaek.v2', KEY1 = 'aihyetaek.v1';
const BLANK = { sido: '', gu: '', dong: '', sit: null, infStage: '', infAge: '', infCount: '', marriage: '', birth: '', order: '', twin: '', onestop: '',
  income: '', hhN: '', incM: '', incU: '', incRaw: '', dual: '', role: '', empMe: '', empSp: '', salM: '', salD: '', hh: null, care: null, health: null, months: '' };
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object') return s;
  } catch (e) {}
  try {   // v1 → v2
    const o = JSON.parse(localStorage.getItem(KEY1));
    if (o && o.gu && o.birth && o.order) {
      const m = { ...BLANK, sido: READY_SIDO, gu: o.gu, birth: o.birth, order: +o.order, sit: [new Date(o.birth + 'T00:00:00') > TODAY ? 'preg' : 'born'], done: true };
      localStorage.setItem(KEY, JSON.stringify(m)); return m;
    }
  } catch (e) {}
  return null;
}
function migrate(o) {   // 옛 저장(부산만 고르던 때·'광주광역시'·'전라남도')을 지금 목록에 맞춰요
  if (!o || typeof o !== 'object') return o;
  if (o.sido === '광주광역시' || o.sido === '전라남도') o.sido = '전남광주통합특별시';
  if (o.sido && o.sido !== '?' && !REG[o.sido]) { o.sido = ''; o.gu = ''; o.done = false; }
  if (o.gu && o.gu !== '?' && !(REG[o.sido] || []).includes(o.gu)) o.gu = hasGu(o.sido) ? '' : o.gu;
  if (!hasGu(o.sido) && o.sido && o.sido !== '?') o.gu = '';
  return o;
}
const store = migrate(loadStore());
let DRAFT = Object.assign({}, BLANK, store || {}); delete DRAFT.done;
let STATE = store && store.done ? Object.assign({}, DRAFT) : null;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, DRAFT, { done: !!STATE }))); } catch (e) {} };
function setAns(k, v) {
  DRAFT[k] = v;
  if (k === 'sido' && REG[v]) loadSido(v);   // 미리 불러와 둬요
  if (STATE) { STATE = Object.assign({}, DRAFT); CACHE = null; }
  persist();
}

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
function trustInfo(t, auto) {
  if (t === '보도') return { c: 'press', t: '언론 보도 기준', why: '공식 문서를 찾지 못해 언론 보도를 바탕으로 정리했어요. 금액·조건이 다를 수 있으니 신청 전에 시·군·구청 안내로 꼭 확인해 주세요.' };
  if (t === '중' && auto) return { c: 'n', t: '복지로 기준 · 구청 안내로 한 번 더 확인해요', why: '복지로에 올라온 안내를 자동으로 모은 내용이에요. 아직 사람이 확인하지 않았어요. 신청 전에 구청·시청 안내로 한 번 더 확인해 주세요.' };
  if (/담당/.test(t)) return { c: 'g', t: '✓ 담당 부서 확인', why: '담당 부서에 직접 확인한 내용이에요.' };
  if (/공식|공공DB|^상$|^높음$/.test(t)) return { c: 'b', t: '▤ 공식 자료 기준', why: '기관 공식 페이지·공고·조례를 바탕으로 정리했어요.' };
  return { c: 'n', t: '◌ 확인 전 · 신청 전에 꼭 확인해요', why: '아직 기관에 확인하지 못했어요. 신청 전에 담당 기관에 꼭 확인해 주세요.' };
}
const trustLabel = (t, auto) => { const i = trustInfo(t, auto); return `<span class="lab ${i.c}">${i.t}</span>`; };
function srcUrl(u) {
  if (!u) return null;
  const first = u.split(/\s+|,\s*|;\s*/).find(x => /^https?:/.test(x));
  if (!first) return null;
  let host = ''; try { host = new URL(first).hostname.replace(/^www\./, ''); } catch (e) {}
  return { url: first, host };
}
const isPlan = r => /예정|개편안/.test(r.상태 || '') || !!r.정책단계;
const isFuture = r => !!r.정책단계 && !(r.정책단계 === '확정·시행 예정' && r.적용출생일_시작 && new Date(r.적용출생일_시작 + 'T00:00:00') <= TODAY);   // v11: 곧 바뀌는 정책(확정 전·시작 전)은 현재 목록에 섞지 않고 따로 보여 줘요
const scopeOf = r => r.구군 ? (r._auto ? (r._sg === '_본청' ? r._sido : r._sg) : /부산시|부산형/.test(r.혜택명 + r.메모) ? '부산시' : r.구군) : '전국 공통';
const nameOf = r => r.혜택명.replace(/^\[부산시 공통\]\s*/, '');
/* 혜택 유형 (빌드할 때 data-pipeline/rules_common.py classify()가 붙인 값) */
const TINFO = {
  '현금': { k: 'cash', ic: '돈', lab: '돈으로 받아요', chip: '돈으로 받아요', how: '돈(현금)으로 받아요.' },
  '바우처·포인트': { k: 'vch', ic: '쿠', lab: '바우처·포인트', chip: '바우처·포인트', how: '바우처·포인트·지역화폐처럼 쓰는 곳이 정해진 돈이에요. 현금 합계에는 넣지 않았어요.' },
  '현물(물건)': { k: 'gd', ic: '물', lab: '물건으로 받아요', chip: '물건으로 받아요', how: '돈이 아니라 물건(용품·식품·대여 등)으로 받아요. 받는 곳과 방법은 신청처에서 확인해 주세요.' },
  '서비스·돌봄': { k: 'sv', ic: '돌', lab: '서비스·돌봄', chip: '서비스·돌봄', how: '방문·교육·검진·상담 같은 서비스로 받아요. 이용 방법은 신청처에서 확인해 주세요.' },
  '감면·할인': { k: 'dc', ic: '할', lab: '할인·감면', chip: '할인·감면', how: '요금·이용료를 깎아 주는 혜택이에요. 쓸 때 증명서나 카드를 보여 주는 경우가 많아요.' },
  '휴가·제도': { k: 'lv', ic: '휴', lab: '휴가·제도', chip: '휴가·제도', how: '회사나 세금·연금 제도로 받는 혜택이에요. 회사(인사팀)나 해당 기관에 문의해 주세요.' },
  '의료비 지원': { k: 'md', ic: '의', lab: '의료비', chip: '의료비', how: '병원비·시술비를 지원해 줘요. 지원 결정을 받은 뒤 병원을 이용하는 경우가 많아요.' },
};
const typeOf = r => TINFO[r.혜택유형] ? r.혜택유형 : '';
const typeChip = r => { const t = TINFO[typeOf(r)]; return t ? `<span class="tchip t-${t.k}"><i>${t.ic}</i>${t.lab}</span>` : ''; };
const getLine = r => { const g = (r.받는것 || '').trim(); if (r.금액_헤드라인 && ['현금', '바우처·포인트'].includes(r.혜택유형)) return ''; return g ? `<div class="get"><b>받는 것</b>${esc(g)}</div>` : ''; };
const INKIND = ['현물(물건)', '서비스·돌봄'];
let TFILTER = '전체';   // 결과 화면 유형 칩 (저장하지 않아요)
const CHIPS = ['전체', '현금', '바우처·포인트', '현물(물건)', '서비스·돌봄', '감면·할인', '의료비 지원', '휴가·제도'];
const amountOf = r => r.금액 || (r._auto ? '금액은 기관 안내 확인' : '금액은 담당 기관에 확인해요');
const per = r => {
  const s = r.적용출생일_시작 ? r.적용출생일_시작.replace(/-/g, '.') : '';
  const e = r.적용출생일_끝 ? r.적용출생일_끝.replace(/-/g, '.') : '';
  return `적용 기간 ${s || '처음'} ~ ${e || '지금까지'} (${r.적용기준.split('(')[0]} 기준)`;
};


/* ---------- 조건 맞춰 보기 ---------- */
const STATUS = { ok: '받을 수 있어요', unk: '확인이 필요해요', no: '해당 안 될 수 있어요' };
const splitV = v => (v || '').split(/[|;]/).map(x => x.trim()).filter(Boolean);
const sidoShort = s => (s || '').replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, '') || '지역';
const hasSit = (S, k) => Array.isArray(S.sit) && S.sit.includes(k);
const sitKnown = S => Array.isArray(S.sit) && S.sit.length && !S.sit.includes('?');
const known = v => v !== '' && v != null && v !== '?';
/* 고른 시·군·구 혜택 중 복지로 자동수집(신뢰도 '중')이 절반을 넘을 때만 노란 안내를 보여요 */
function autoMost(S) {
  if (!known(S.sido) || !REG[S.sido] || !LOADED[S.sido]) return false;
  let rows = known(S.gu) ? LOADED[S.sido].filter(r => r._sg === S.gu) : [];   // 고른 시·군·구 자료만 봐요(시·도 본청 제외)
  if (!rows.length) rows = localFor(S.sido, '');
  if (!rows.length) return false;
  return rows.filter(r => r._auto && r.신뢰도 === '중').length / rows.length > 0.5;
}
const birthOf = S => /^\d{4}-\d{2}-\d{2}$/.test(S.birth || '') ? d(S.birth) : null;

// 지금 상황 → 조건_단계 값
function myStages(S) {
  if (!sitKnown(S)) return null;
  const st = new Set(), b = birthOf(S);
  if (hasSit(S, 'prep')) st.add('임신준비');
  if (hasSit(S, 'infert')) { st.add('난임'); st.add('임신준비'); }
  if (hasSit(S, 'preg')) { st.add('임신'); st.add('출산'); st.add('영유아'); }
  const ageY = b ? (TODAY - b) / 864e5 / 365.25 : null;
  if (hasSit(S, 'born')) { st.add('출산'); if (ageY == null || ageY < 7) st.add('영유아'); else st.add('아동'); }
  if (hasSit(S, 'raising')) { if (ageY == null) { st.add('영유아'); st.add('아동'); } else st.add(ageY < 7 ? '영유아' : '아동'); if (ageY != null && ageY < 1.2) st.add('출산'); }
  return st;
}
function stageCheck(r, S) {
  const need = splitV(r.조건_단계);
  if (!need.length) return null;
  const mine = myStages(S);
  if (!mine) return { k: '지금 상황', st: 'unk', txt: `${need.join('·')} 단계 혜택이에요. 지금 상황을 몰라 확인이 필요해요` };
  return need.some(x => mine.has(x)) ? { k: '지금 상황', st: 'ok', txt: `지금 상황(${need.join('·')})에 맞아요` }
    : { k: '지금 상황', st: 'no', txt: `${need.join('·')} 단계에 받는 혜택이에요` };
}
const stageOk = (r, S) => { const c = stageCheck(r, S); return !c || c.st !== 'no'; };

// 동 단위 혜택: "(중2동)"처럼 특정 동 주민만 받는 것
const DONG_RE = /\(([가-힣]+\d*동)\)\s*$/;
const dongOf = r => { const m = nameOf(r).match(DONG_RE); if (!m) return ''; return (r.대상 || '').includes(m[1]) || /축하|선물|출생|통장|기념/.test(nameOf(r)) ? m[1] : ''; };
const dongsOf = S => known(S.sido) && known(S.gu) ? [...new Set(localFor(S.sido, S.gu).filter(r => r._sg === S.gu).map(dongOf).filter(Boolean))].sort() : [];
// 아이가 아직 안 태어났는지 (출산 예정일이 미래이거나, 상황이 임신 중·준비 중뿐일 때)
const unborn = S => known(S.birth) ? d(S.birth) > TODAY : sitKnown(S) && !['born', 'raising'].some(k => hasSit(S, k));
// 혜택의 아이 대상 나이 → [최소 개월, 최대 개월] (엄마 나이·난임 조건은 빼요)
function kidAgeRange(r) {
  const nm = nameOf(r).match(/(\d+)\s*~\s*(\d+)\s*세/), t = (r.조건_나이 || '').trim() || (nm ? `만 ${nm[1]}~${nm[2]}세` : '');
  if (!t || /여성|산모|부모|본인|엄마|아빠|부부|임산부|신청인/.test(t) || (r.조건_난임시술 || '').trim()) return null;
  let m;
  if ((m = t.match(/(\d+)\s*~\s*(\d+)\s*개월/))) return [+m[1], +m[2]];
  if ((m = t.match(/만?\s*(\d+)\s*~\s*(\d+)\s*세/))) return [+m[1] * 12, (+m[2] + 1) * 12 - 1];
  if ((m = t.match(/(\d+)\s*개월\s*(이하|미만)/))) return [0, m[2] === '미만' ? +m[1] - 1 : +m[1]];
  if ((m = t.match(/만?\s*(\d+)\s*세\s*(이하|미만)/))) return [0, m[2] === '미만' ? +m[1] * 12 - 1 : (+m[1] + 1) * 12 - 1];
  return null;
}
function evaluate(r, S) {
  const checks = [], blank = [];
  const any = ['조건_단계', '조건_소득상한', '조건_가구', '조건_고용보험', '조건_거주개월', '조건_난임시술', '조건_나이', '제외되는경우'].some(k => (r[k] || '').trim());
  const push = c => c && checks.push(c);
  push(stageCheck(r, S));
  // 소득
  const iv = (r.조건_소득상한 || '').trim();
  if (!iv) blank.push('소득');
  else if (iv === '무관') push({ k: '소득', st: 'ok', txt: '소득과 상관없이 받아요' });
  else if (iv === '기타') push({ k: '소득', st: 'unk', txt: '건강보험료·재산 등 다른 기준을 봐요. 담당 기관에서 확인해요' });
  else if (isNaN(parseFloat(iv))) blank.push('소득');
  else {
    const N = parseFloat(iv), n = hhnOf(S), p = myPct(S);
    const thr = n ? `우리 집(${n}인 가구) 소득 합계 월 ${fmtMan(MEDIAN_2026[n] * N / 100)} 이하` : `기준중위소득 ${N}% 이하`;
    if (p != null) {
      const st = incStatus(N, p);
      push({ k: '소득', st, txt: `${thr}예요. 내 소득은 기준중위소득의 약 ${Math.round(p)}%예요 → ${INC_WORD[st]}${st === 'unk' ? ' (기준 근처라 정확한 심사로 확인해야 해요)' : ''}. 대략 계산이에요`, inc: { N, n, p, st } });
    } else if (!known(S.income)) push({ k: '소득', st: 'unk', txt: `${thr}예요.${n ? '' : ' 가구원 수를 알려 주시면 월 금액으로 보여 드려요.'} 내 소득을 몰라 확인이 필요해요` });
    else {
      const b = +S.income, prev = b === 999 ? 200 : (BANDS[BANDS.indexOf(b) - 1] || 0);
      if (b <= N) push({ k: '소득', st: 'ok', txt: `${thr}예요. 내 구간(${bandLabel(b)})은 기준에 맞아요` });
      else if (prev >= N) push({ k: '소득', st: 'no', txt: `${thr}예요. 내 구간(${bandLabel(b)})은 기준을 넘어요` });
      else push({ k: '소득', st: 'unk', txt: `${thr}예요. 내 구간(${bandLabel(b)})에서는 정확한 금액 확인이 필요해요. 월 소득을 직접 넣으면 비교해 드려요` });
    }
  }
  // 가구
  const hreq = splitV(r.조건_가구);
  if (hreq.length) {
    const hhKnown = Array.isArray(S.hh) && S.hh.length && !S.hh.includes('?');
    const mine = new Set((hhKnown ? S.hh : []).map(x => HH_TOKEN[x]).filter(Boolean));
    const ord = +S.order || 0;
    let assumed = false;
    const st = hreq.map(t => {
      if (mine.has(t)) return 'ok';
      if (t === '다자녀') return ord >= 3 ? 'ok' : (ord === 2 || S.twin === 'y' || !ord) ? 'unk' : 'no';
      if (t === '다태아') return S.twin === 'y' ? 'ok' : S.twin === 'n' ? 'no' : 'unk';
      if (t === '저소득') return mine.has('기초생활') ? 'ok' : known(S.income) ? (+S.income <= 100 ? 'ok' : +S.income >= 999 ? 'no' : 'unk') : (assumed = true, 'no');
      if (t === '조부모돌봄' || t === '돌봄서비스이용') {
        const cv = Array.isArray(S.care) && S.care.length && !S.care.includes('?') ? S.care : null, want = t === '조부모돌봄' ? 'grand' : 'service';
        return !cv ? 'unk' : cv.includes(want) ? 'ok' : 'no';
      }
      if (t === '맞벌이') return S.dual === 'dual' ? 'ok' : (S.dual === 'single' || S.dual === 'none') ? 'no' : 'unk';
      if (!hhKnown) assumed = true;
      return 'no';
    });
    const s = st.includes('ok') ? 'ok' : st.includes('unk') ? 'unk' : 'no';
    const careOnly = hreq.every(t => t === '조부모돌봄' || t === '돌봄서비스이용');
    if (careOnly) { const g = hreq[0] === '조부모돌봄'; push({ k: '돌봄', st: s, txt: s === 'ok' ? (g ? '조부모·친척이 돌보는 경우에 해당해요' : '돌봄 서비스를 쓰는 경우에 해당해요') : s === 'no' ? (g ? '조부모·친척이 아이를 돌볼 때 받는 혜택이에요' : '돌봄 서비스(아이돌보미 등)를 쓸 때 받는 혜택이에요') : (g ? '조부모·친척이 돌볼 때 받는 혜택이에요. 돌봄 방법을 몰라 확인이 필요해요' : '돌봄 서비스를 쓸 때 받는 혜택이에요. 돌봄 방법을 몰라 확인이 필요해요') }); }
    else push({ k: '가구', st: s, txt: s === 'ok' ? `해당 가구(${hreq.join('·')})예요` : s === 'no' && assumed && !hhKnown ? `${hreq.map(t => HH_LAB[t] || t).join(' · ')} 대상이에요. 해당하면 내 정보의 ‘우리 집에 해당하는 것’에서 골라 주세요` : s === 'no' ? `${hreq.map(t => HH_LAB[t] || t).join(' · ')} 대상이에요 (내 답: ${hhKnown ? (S.hh.includes('none') ? '해당 없음' : S.hh.map(x => optTxt('hh', x)).join('·')) : '쌍둥이 여부 등'})` : `${hreq.map(t => HH_LAB[t] || t).join(' · ')} 대상이에요. 우리 집이 해당하는지 확인이 필요해요` });
  }
  // 고용보험
  const ev = (r.조건_고용보험 || '').trim();
  if (!ev) blank.push('고용보험');
  else if (ev === '무관') push({ k: '고용보험', st: 'ok', txt: '고용보험과 상관없이 받아요' });
  else {
    const me = S.empMe, sp = S.empSp === 'none' ? 'n' : S.empSp;
    const anyY = me === 'y' || sp === 'y', allN = me === 'n' && sp === 'n';
    if (ev === '필요') push({ k: '고용보험', st: anyY ? 'ok' : allN ? 'no' : 'unk', txt: anyY ? '고용보험 가입(본인 또는 배우자)이 확인돼요' : allN ? '본인 또는 배우자가 고용보험에 가입해 있어야 해요' : '본인 또는 배우자의 고용보험 가입이 필요해요. 확인이 필요해요' });
    else push({ k: '고용보험', st: anyY ? 'no' : allN ? 'ok' : 'unk', txt: anyY ? '고용보험에 가입하지 않은 분만 받아요' : allN ? '고용보험 미가입 조건에 맞아요' : '고용보험 미가입자만 받아요. 확인이 필요해요' });
  }
  // 거주
  const rv = (r.조건_거주개월 || '').trim();
  if (rv === '' || isNaN(+rv)) blank.push('거주');
  else if (+rv === 0) push({ k: '거주', st: 'ok', txt: '거주 기간 조건이 없어요' });
  else {
    const N = +rv, area = r.구군 ? sidoShort(r._sido || S.sido) : sidoShort(S.sido);
    const rng = { lt6: [0, 5], '6to12': [6, 12], gt12: [12, 1e9] }[S.months];
    const txt = `${area} ${N}개월 이상 거주해야 해요`;
    if (!rng) push({ k: '거주', st: 'unk', txt: `${txt}. 거주 기간을 몰라 확인이 필요해요` });
    else if (rng[0] >= N) push({ k: '거주', st: 'ok', txt: `${txt} (조건에 맞아요)` });
    else if (rng[1] < N) push({ k: '거주', st: 'no', txt });
    else push({ k: '거주', st: 'unk', txt: `${txt}. 내 거주 기간(${optTxt('months', S.months)})으로는 확인이 필요해요` });
  }
  // 동
  const dg = '';
  if (dg) push(!known(S.dong) ? { k: '동', st: 'no', txt: `${dg} 주민만 받는 혜택이에요. ${dg}에 사시면 내 정보의 ‘사는 동’에서 골라 주세요` }
    : S.dong === dg ? { k: '동', st: 'ok', txt: `${dg}에 살아요` } : { k: '동', st: 'no', txt: `${dg} 주민만 받는 혜택이에요` });
  // 아기·임신 건강 상태 (미숙아·선천성이상아·고위험 임산부만 받는 혜택)
  const nm = nameOf(r), wP = /미숙아|이른둥이|조산아|저체중/.test(nm), wC = /선천성\s*이상아/.test(nm), wH = /고위험\s*임산부/.test(nm);
  if (wP || wC || wH) {
    const hv = Array.isArray(S.health) && S.health.length && !S.health.includes('?') ? S.health : null;
    const want = [wP && 'premie', wC && 'congen', wH && 'highrisk'].filter(Boolean);
    const who = wH ? '고위험 임신질환으로 입원한 임산부' : [wP && '미숙아(이른둥이)', wC && '선천성이상아'].filter(Boolean).join('·');
    const k = wH ? '임신 상태' : '아기 상태';
    if (!wH && unborn(S)) push({ k, st: 'no', txt: `아기가 태어난 뒤 ${who}로 진단받으면 받는 혜택이에요. 아직 태어나기 전이에요` });
    else push(!hv ? { k, st: 'unk', txt: `${who}일 때 받는 혜택이에요. 해당하는지 답해 주시면 정확히 나눠 드려요` }
      : want.some(w => hv.includes(w)) ? { k, st: 'ok', txt: `${who}에 해당한다고 답하셨어요` }
      : { k, st: 'no', txt: `${who}만 받는 혜택이에요 (내 답: ${hv.map(x => optTxt('health', x)).join(' · ')})` });
  }
  // 신생아 난청·대사이상: 태어난 뒤에는 재검·진단받은 아기만 (첫 검사는 출생 직후 병원에서 해요)
  if (/난청|보청기|대사이상|환아/.test(nm) && !unborn(S) && known(S.birth)) {
    const hv = Array.isArray(S.health) && S.health.length && !S.health.includes('?') ? S.health : [];
    push(hv.includes('screen') ? { k: '아기 상태', st: 'ok', txt: '신생아 검사에서 재검사·진단을 받았다고 답하셨어요' }
      : { k: '아기 상태', st: 'no', txt: '신생아 검사에서 재검사가 필요하거나 난청·대사이상 진단을 받은 아기가 받는 지원이에요. 첫 검사는 출생 직후 병원에서 해요. 해당하면 내 정보의 ‘아기·임신 건강 상태’에서 골라 주세요' });
  }
  // 난임 시술
  const itoks = splitV(r.조건_난임시술);
  if (itoks.length && hasSit(S, 'infert')) {
    const mine = INF_TOKEN[S.infStage], names = itoks.map(t => INF_LABEL[t] || t).join('·');
    push(!mine ? { k: '시술', st: 'unk', txt: `${names}이(가) 대상이에요. 내 시술 단계를 몰라 확인이 필요해요` }
      : itoks.includes(mine) ? { k: '시술', st: 'ok', txt: `내 시술(${INF_LABEL[mine]})이 대상이에요` }
      : { k: '시술', st: 'no', txt: `${names}만 대상이에요 (내 시술: ${INF_LABEL[mine]})` });
  }
  // 아이 나이: 대상 연령(개월·만 나이)이 적혀 있으면 내 아이 나이와 비교해요
  const ar = kidAgeRange(r);
  if (ar && birthOf(S) && birthOf(S) <= TODAY) {
    const b0 = birthOf(S), mo = (TODAY.getFullYear() - b0.getFullYear()) * 12 + TODAY.getMonth() - b0.getMonth() - (TODAY.getDate() < b0.getDate() ? 1 : 0);
    const [lo, hi] = ar, ageTxt = mo < 24 ? `약 ${mo}개월` : `만 ${Math.floor(mo / 12)}세`;
    if (hi != null && mo > hi) push({ k: '나이', st: 'no', txt: `대상 연령(${(r.조건_나이 || '').trim() || '만 ' + Math.floor(lo / 12) + '~' + Math.floor(hi / 12) + '세'})을 지났어요 (내 아이 ${ageTxt})` });
    else if (mo < lo) { const when = addMonths(b0, lo); push({ k: '나이', st: 'no', soon: true, txt: `아직 나이가 안 됐어요. ${lo % 12 ? lo + '개월' : '만 ' + lo / 12 + '세'}가 되는 ${when.getFullYear()}년 ${when.getMonth() + 1}월쯤부터 받아요 (지금 ${ageTxt})` }); }
  }
  // 나이·혼인 (참고)
  if ((r.조건_나이 || '').trim()) {
    const a = known(S.infAge) && hasSit(S, 'infert') ? ` (내 나이 만 ${S.infAge}세)` : '';
    push({ k: '나이', st: 'info', txt: r.조건_나이.trim() + a });
  }
  if (S.marriage === 'de' && /사실혼/.test([r.제외되는경우, r.대상조건, r.대상, r.메모].join(' ')))
    push({ k: '혼인', st: 'unk', txt: '사실혼은 확인서류가 필요해요' });
  if (blank.length && any) push({ k: blank.join('·'), st: 'unk', blank: true, txt: `${blank.join('·')} 조건은 아직 확인하지 못했어요` });
  if (!any) push({ k: '자격 조건', st: 'unk', blank: true, txt: '자격 조건을 아직 확인하지 못했어요. 담당 기관에서 확인해 주세요' });
  const st = checks.some(c => c.st === 'no') ? 'no' : checks.some(c => c.st === 'unk') ? 'unk' : 'ok';
  const no = checks.filter(c => c.st === 'no').map(c => c.txt);
  const unk = checks.filter(c => c.st === 'unk').map(c => c.k);
  return { st, checks, no, unk, excl: splitV(r.제외되는경우) };
}
const cmark = st => ({ ok: '✓', unk: '?', no: '✕', info: 'ⓘ' }[st]);

/* 난임 횟수 힌트 (자료 글에서 읽어요) */
function limitInfo(r, S) {
  const t = [r.금액, r.메모, r.제외되는경우, r.조건_나이, r.대상].join(' ');
  const m = t.match(/(?:최대|출산당|총|연)?\s*(\d+)\s*회/), pm = t.match(/회당\s*(?:최대\s*)?([\d,.]+\s*만?\s*원)/);
  const N = m ? +m[1] : 0, used = known(S.infCount) ? +S.infCount : null;
  let hint;
  if (!N) hint = '횟수 한도는 담당 기관에 확인해요';
  else if (used == null) hint = `최대 ${N}회 · 지원받은 횟수를 알려 주시면 남은 횟수를 알려 드려요`;
  else hint = used >= N ? `최대 ${N}회 중 약 ${used}회 받아 한도에 가까워요` : `최대 ${N}회 중 약 ${used}회 받았다면 남은 횟수는 약 ${N - used}회예요`;
  return { per: pm ? `회당 최대 ${pm[1]}` : '', hint };
}

/* 돌봄 묶음: 조건_가구에 조부모돌봄/돌봄서비스이용 표시가 있는 혜택 + 직접 키울 때 받는 부모급여·가정양육수당 */
const careKind = r => { const t = splitV(r.조건_가구); if (t.includes('돌봄서비스이용')) return 'service'; if (t.includes('조부모돌봄') || r.혜택ID === 'PARENT_PAY' || r.혜택ID === 'HOME_CARE') return 'direct'; return ''; };
/* ---------- 찾기 (프로토타입 run()과 같은 규칙 + 조건 판정) ---------- */
let CACHE = null;
/* 이미 받은 혜택(v12): 출생신고 때 한꺼번에 받은 것처럼 이미 받은 혜택은 목록·개수에서 빼서 아래에 따로 모아요 */
const GKEY = 'aihyetaek.got.v1';
let GOT = (() => { try { const v = JSON.parse(localStorage.getItem(GKEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } })();
const saveGot = () => { try { localStorage.setItem(GKEY, JSON.stringify(GOT)); } catch (e) {} };
const gk = r => r.혜택ID ? `N|${r.혜택ID}` : `L|${r.구군 || ''}|${nameOf(r).replace(/\s*\(이전 버전\)$/, '')}`;
const osOn = S => S && S.onestop === 'y' && known(S.birth) && d(S.birth) <= TODAY;
const isGot = (r, S = STATE) => { const v = GOT[gk(r)]; return v === false ? false : !!v || (osOn(S) && !!r.행복출산); };
const gotAuto = (r, S = STATE) => !GOT[gk(r)] && osOn(S) && !!r.행복출산;   // 출생신고 때 같이 신청해서 빠진 것
const OS_TXT = { law: '출생신고 때 함께 신청하는 혜택(행복출산)', doc: '출생신고 때 함께 신청할 수 있어요(구 안내 기준)', likely: '출생신고 때 함께 신청했을 수 있어요 · 지자체마다 달라요' };
const osTag = r => r.행복출산 ? `<div class="ostag ${r.행복출산}">🧾 ${OS_TXT[r.행복출산]}</div>` : '';
function compute(S) {
  const key = JSON.stringify(S);
  if (CACHE && CACHE.key === key) return CACHE;
  const bd = birthOf(S), hasBirth = !!bd;
  const birth = bd || new Date(TODAY), lifeEnd = addYears(birth, 13), ORDER = +S.order || 0;
  const sd = known(S.sido) && REG[S.sido] ? S.sido : '', gu = sd && known(S.gu) ? S.gu : '';
  const LOC = sd ? localFor(sd, gu) : [];
  const fl = r => stageOk(r, S) && !isFuture(r);
  const natBirth = hasBirth ? D.national.filter(r => /^출생일/.test(r.적용기준) && inRange(birth, r.적용출생일_시작, r.적용출생일_끝) && orderOk(r, ORDER) && fl(r)) : [];
  const locDated = hasBirth && sd ? LOC.filter(r => (r.적용출생일_시작 || r.적용출생일_끝) && inRange(birth, r.적용출생일_시작, r.적용출생일_끝) && orderOk(r, ORDER) && fl(r)) : [];
  const aroundBirth = r => /임신|출산|산모|분만|난임|미숙아|선천성/.test(r.혜택명) && !/크레딧|전기요금/.test(r.혜택명);
  const pregStart = new Date(birth); pregStart.setDate(pregStart.getDate() - 300);
  const pregEnd = new Date(birth); pregEnd.setDate(pregEnd.getDate() + 90);
  const natPeriod = D.national.filter(r => !/^출생일/.test(r.적용기준) && orderOk(r, ORDER) && fl(r) &&
    (aroundBirth(r) ? overlaps(pregStart, pregEnd, r.적용출생일_시작, r.적용출생일_끝)
                    : overlaps(birth, lifeEnd, r.적용출생일_시작, r.적용출생일_끝)));
  const groups = {};
  natPeriod.forEach(r => (groups[r.혜택ID] ||= []).push(r));
  const g2 = Object.values(groups).map(list => list.slice().sort((a, b) => (a.적용출생일_시작 || '').localeCompare(b.적용출생일_시작 || '')));
  const locOther = sd ? LOC.filter(r => !(r.적용출생일_시작 || r.적용출생일_끝) && orderOk(r, ORDER) && fl(r)) : [];
  const dls = {};
  const items = [];
  [...natBirth, ...locDated].forEach(r => { const dl = deadline(r.신청기한, birth); dls[r._id] = dl; items.push({ kind: 'dated', r, dl }); });
  g2.forEach(list => items.push({ kind: 'group', r: list[0], list }));
  locOther.forEach(r => items.push({ kind: 'local', r }));
  // 난임 묶음
  let inf = null;
  if (hasSit(S, 'infert')) {
    const rows = [...D.national, ...LOC].filter(r => (splitV(r.조건_난임시술).length || /난임/.test(r.혜택명)) &&
      inRange(TODAY, r.적용출생일_시작, r.적용출생일_끝) && !isPlan(r) && !isFuture(r));
    inf = rows.map(r => ({ r, ev: evaluate(r, S), lim: limitInfo(r, S) }));
    // 같은 혜택은 한 장만: 지금 적용되는 기준 중 내 시술에 가장 딱 맞는 것
    const mineT = INF_TOKEN[S.infStage];
    const score = x => { const tk = splitV(x.r.조건_난임시술); let sc = x.ev.st === 'no' ? 0 : 10; if (mineT && tk.includes(mineT)) sc += tk.length === 1 ? 5 : 3; else if (!tk.length) sc += 1; else if (!mineT) sc += tk.length; return sc; };
    const best = {};
    inf.forEach(x => { const k = nameOf(x.r); if (!best[k] || score(x) > score(best[k]) || (score(x) === score(best[k]) && x.r.구군 && !best[k].r.구군)) best[k] = x; });
    inf = inf.filter(x => best[nameOf(x.r)] === x);
  }
  // 난임 시술 지원 구역에 이미 나온 혜택은 아래 목록에서 빼요(같은 카드가 두 번 나오지 않게)
  if (inf) { const nm = new Set(inf.map(x => nameOf(x.r))); for (let i = items.length - 1; i >= 0; i--) if (nm.has(nameOf(items[i].r))) items.splice(i, 1); }
  items.forEach(it => { it.ev = evaluate(it.r, S); });
  const got = [];
  const gotNow = it => isGot(it.r, S) && (!gotAuto(it.r, S) || it.ev.st === 'ok');   // 출생신고 때 같이 신청한 것은 자격이 맞는 것만 옮겨요
  for (let i = items.length - 1; i >= 0; i--) if (gotNow(items[i])) got.unshift(items.splice(i, 1)[0]);
  if (inf) inf = inf.filter(x => { if (gotNow(x)) { got.push({ kind: 'local', r: x.r, ev: x.ev }); return false; } return true; });
  const rank = x => !x.dl ? 1 : x.dl.cls === 'over' ? 2 : 0;
  const KO = { dated: 0, group: 1, local: 2 };
  items.sort((a, b) => KO[a.kind] - KO[b.kind] || (a.kind === 'dated' ? rank(a) - rank(b) || (a.dl && b.dl ? a.dl.end - b.dl.end : 0) : 0));
  const by = { ok: [], unk: [], no: [] }; items.forEach(it => by[it.ev.st].push(it));
  const nonNo = items.filter(x => x.ev.st !== 'no');
  const care = { direct: [], service: [] };
  items.forEach(it => { const k = careKind(it.r); if (k) care[k].push(it); });
  const fut = futureItems(S, hasBirth ? birth : null, hasBirth && birth <= TODAY, lifeEnd, ORDER, LOC, fl0 => stageOk(fl0, S));
  CACHE = { got, fut, care, key, birth: hasBirth ? birth : null, hasBirth, gu, ORDER, items, by, dls, inf, born: hasBirth && birth <= TODAY,
    age13: hasBirth && lifeEnd <= TODAY, dated: nonNo.filter(x => x.kind === 'dated'), total: items.length + (inf ? inf.length : 0) };
  return CACHE;
}


/* ---------- 곧 바뀌는 정책 (v11): 확정 전·시작 전 정책. 받을 수 있어요 목록·금액 합계·개수에 넣지 않아요 ---------- */
const ST_ORDER = ['확정·시행 예정', '예산 통과·법 개정 중', '법안 논의 중', '정부 발표안'];
const stageBadge = r => r.정책단계 === '확정·시행 예정' ? { c: 'ok', t: '확정·시행 예정' } : { c: 'no', t: '아직 확정 아님' };
const ym = dt => `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}`;
const ageAt = (birth, t) => (t - birth) / 864e5 / 365.25;
const ORD_MATCH = { '첫째': 1, '둘째': 2, '셋째 이상': 3 };
function futureItems(S, birth, born, lifeEnd, ORDER, LOC, stOk) {
  const rows = [...D.national, ...LOC].filter(r => isFuture(r) && stOk(r) && (!ORDER || !ORD_MATCH[r.자녀순위조건] || (ORDER >= 3 ? 3 : ORDER) === ORD_MATCH[r.자녀순위조건]));
  const out = rows.map(r => ({ r, fit: futureFit(r, birth, born, lifeEnd) }));
  out.sort((a, b) => ST_ORDER.indexOf(a.r.정책단계) - ST_ORDER.indexOf(b.r.정책단계) || (a.r.구군 ? 1 : 0) - (b.r.구군 ? 1 : 0));
  return { all: out, hit: out.filter(x => x.fit.k !== 'no'), miss: out.filter(x => x.fit.k === 'no') };
}
// 우리 아이 해당 가능성: 아이 출생일/예정일 vs 적용 출생일(또는 적용 기간·나이)
function futureFit(r, birth, born, lifeEnd) {
  const conf = r.정책단계 === '확정·시행 예정', after = conf ? '시작되면 받을 수 있어요' : '확정되면 받을 수 있어요', pass = conf ? '시작되면' : '법이 통과되면';
  if (!birth) return { k: 'unk', txt: '출생일·출산 예정일을 알려 주시면 우리 아이가 해당하는지 알려 드려요.' };
  const bt = `${born ? '출생' : '출산 예정'} ${ym(birth)}`;
  const S0 = r.적용출생일_시작 || '', E0 = r.적용출생일_끝 || '', alt = r.국회안_시작 || '';
  const dated = /^출생일/.test(r.적용기준 || '') || (!r.적용기준 && S0);
  if (dated) {
    const early = alt && alt < S0 ? alt : S0;
    if (E0 && birth > d(E0)) return { k: 'no', txt: `${bt} → ${E0.replace(/-/g, '.')}까지 태어난 아이가 대상이라 해당하지 않을 수 있어요.` };
    if (early && birth < d(early)) return { k: 'no', txt: `${bt} → ${early.replace(/-/g, '.')} 이후 출생아부터 해당돼요. 우리 아이는 지금 있는 제도를 그대로 받아요.` };
    if (alt && alt < S0 && birth < d(S0)) return { k: 'maybe', txt: `${bt} → 정부안(${S0.replace(/-/g, '.')} 이후 출생)에는 빠지지만, 국회 수정안(${alt.replace(/-/g, '.')} 이후 출생아 포함)이 법으로 확정되면 받을 수 있어요.` };
    return { k: conf ? 'ok' : 'maybe', txt: `${bt} → ${r.정책단계 === '확정·시행 예정' ? `${S0.replace(/-/g, '.')} 이후 출생아라 ${after}.` : `${pass} 받을 수 있어요.`}` };
  }
  if (!S0 && !E0) return { k: 'unk', txt: '대상 기준이 아직 발표되지 않아 우리 아이가 해당하는지 알 수 없어요.' };
  const S = d(S0) || new Date('1900-01-01'), E = d(E0) || new Date('2100-01-01');
  const yr = (r.적용기준 || '').match(/대상\s*(\d{4})\s*~\s*(\d{4})년생/), ag = (r.연령구간 || '').match(/^(\d+)\s*~\s*(\d+)\s*세/);
  let hit;
  if (yr) hit = birth.getFullYear() >= +yr[1] && birth.getFullYear() <= +yr[2];
  else if (ag) hit = ageAt(birth, E) >= +ag[1] && ageAt(birth, S) < +ag[2] + 1;
  else hit = birth <= E && lifeEnd >= S;
  const when = `${S0.replace(/-/g, '.')}부터`;
  return hit ? { k: conf ? 'ok' : 'maybe', txt: `${bt} → 아이 나이가 대상에 들어가는 시기(${when})에 ${after}.` }
    : { k: 'no', txt: `${bt} → 아이 나이·출생연도가 대상(${when})에 맞지 않을 수 있어요.` };
}
const LAW_NOTE = '예산은 정부가 돈을 잡아 둔 것이고, 법은 누구에게 언제 줄지를 정하는 거예요. 예산이 통과돼도 법이 바뀌어야 주는 정책이 있어요.';
function stepper(r) {
  const st = r.법안진행; if (!Array.isArray(st) || !st.length) return '';
  const firstTodo = st.findIndex(x => x[1] !== 'done');
  return `<div class="stp" role="list" aria-label="법안 진행 단계">${st.map((x, i) => `<span class="sp ${x[1]} ${i === firstTodo ? 'nx' : ''}" role="listitem"><i>${x[1] === 'done' ? '●' : '○'}</i><b>${esc(x[0])}</b>${x[2] ? `<small>${esc(x[2])}</small>` : ''}</span>`).join('')}</div>`;
}
function stepperInline(r) {
  const st = r.법안진행; if (!Array.isArray(st) || !st.length) return '';
  return `<div class="stp-i" aria-label="법안 진행 단계">${st.slice(0, 4).map(x => `<span class="${x[1]}">${x[1] === 'done' ? '●' : '○'}${esc(x[0])}</span>`).join(' ')}</div>`;
}
const startTxt = r => { const a = r.적용출생일_시작, b = r.국회안_시작; return a ? `${a.replace(/-/g, '.')}${/^출생일/.test(r.적용기준 || '') || !r.적용기준 ? ' 이후 출생아' : ' 부터'}${b && b < a ? ` (국회 수정안은 ${b.replace(/-/g, '.')} 이후 출생아)` : ''}` : ''; };
function futCard(x) {
  const r = x.r, b = stageBadge(r), src = srcUrl(r.출처URL);
  return `<a class="card fut ${b.c}" href="#/detail/${r._id}">
    <div class="fbadge ${b.c}">${b.t}</div>
    <div class="row"><div style="min-width:0"><div class="scope">${esc(scopeOf(r))}${r.버전 ? ` · ${esc(r.버전)}` : ''} · ${esc(r.정책단계)}</div><div class="name">${esc(nameOf(r))}</div></div>${CHEV}</div>
    ${stepperInline(r)}
    ${amtBlock(r)}
    ${startTxt(r) ? `<div class="meta"><b style="color:var(--ink)">예상 적용</b> ${esc(startTxt(r))}</div>` : ''}
    <div class="fit ${x.fit.k}"><b>우리 아이 해당 가능성</b>${esc(x.fit.txt)}</div>
    ${r.바뀌는것 ? `<div class="repl"><b>바뀌는 것</b>${esc(r.바뀌는것)}</div>` : ''}
    <div class="labs">${r.신뢰도 === '보도' ? '<span class="lab press">[언론보도 근거]</span>' : ''}<span>${src ? esc(src.host) : '출처 확인'} · ${esc((r.확인일 || '').replace(/-/g, '.'))} 확인</span></div>
  </a>`;
}
function futureSection(c, flt) {
  if (flt && flt !== '전체') return '';
  const f = c.fut; if (!f || !f.all.length) return '';
  return `<div class="sec" id="s-fut"><h2>곧 바뀌는 정책<span class="cnt">${f.hit.length}</span></h2>
    <p class="lead">아직 시작 전이거나 확정되지 않은 정책이에요. <b>위의 “받을 수 있어요” 개수와 금액에는 넣지 않았어요.</b> 달라질 수 있어요.</p>
    <div class="list">${f.hit.map(futCard).join('') || '<p class="meta">우리 아이에게 해당할 수 있는 곧 바뀌는 정책은 아직 없어요.</p>'}</div>
    ${f.miss.length ? `<details class="cmore"><summary>우리 아이는 해당 안 될 수 있는 것 ${f.miss.length}개</summary><div class="list">${f.miss.map(futCard).join('')}</div></details>` : ''}
    ${watchToggle()}</div>`;
}
/* 확정 알림(앱 안에서만): 단계가 바뀌었는지 마지막으로 본 값(localStorage)과 비교해서 배너로 알려 줘요 */
const WKEY = 'aihyetaek.watch.v1';
let WATCH = (() => { try { return JSON.parse(localStorage.getItem(WKEY)); } catch (e) { return null; } })(); if (!WATCH || typeof WATCH !== 'object') WATCH = { on: false, seen: {} }; if (!WATCH.seen || typeof WATCH.seen !== 'object') WATCH.seen = {};
const saveWatch = () => { try { localStorage.setItem(WKEY, JSON.stringify(WATCH)); } catch (e) {} };
const pkey = r => r.혜택ID ? `n|${r.혜택ID}|${r.혜택명}` : `l|${r.구군}|${r.혜택명}`;
const doneN = r => Array.isArray(r.법안진행) ? r.법안진행.filter(x => x[1] === 'done').length : 0;
function watchNow() {   // 지금 자료에서 곧 바뀌는 정책들의 단계(불러온 지역 자료만)
  const m = {}; [...D.national, ...ALLLOCAL].forEach(r => { if (isFuture(r)) m[pkey(r)] = { s: r.정책단계, p: doneN(r), l: r.법안명 || '', n: nameOf(r), st: (r.법안진행 || []).map(x => x[0] + ':' + x[1]) }; });
  return m;
}
function watchChanges() {
  if (!WATCH.on || !Object.keys(WATCH.seen).length) return [];
  const now = watchNow(), msgs = [], loadedSido = new Set(Object.keys(LOADED)), seenMsg = new Set();
  const add = t => { if (!seenMsg.has(t)) { seenMsg.add(t); msgs.push(t); } };
  Object.entries(WATCH.seen).forEach(([k, o]) => {
    if (k.startsWith('l|') && ![...loadedSido].some(sd => k.startsWith('l|' + sd))) return;   // 아직 안 불러온 지역은 비교하지 않아요
    const n = now[k], nm = o.n || '정책';
    if (!n) add(o.l ? `${o.l} 법이 통과됐어요 — ${nm}이(가) 시행 단계로 넘어갔어요` : `${nm}이(가) 시행 단계로 넘어갔어요`);
    else if (n.s !== o.s) {
      if (n.s === '확정·시행 예정') add(o.l || n.l ? `${o.l || n.l} 법이 통과됐어요` : `${nm}이(가) 확정됐어요`);
      else if (o.s === '정부 발표안' || o.s === '법안 논의 중') add(`${nm}: ${n.s} 단계가 됐어요`);
      else add(`${nm}: 단계가 ${o.s} → ${n.s}로 바뀌었어요`);
    } else if (n.p > o.p) { const last = (r => r && r.split(':')[0])((n.st.filter(x => x.endsWith(':done')).pop()) || ''); add(`${n.l || nm} 법안이 한 단계 나아갔어요${last ? ` (${last} 통과)` : ''}`); }
  });
  return msgs;
}
function ackWatch() {   // 지금 단계를 '본 것'으로 저장 (아직 안 불러온 지역 기록은 그대로 둬요)
  const now = watchNow(), ld = Object.keys(LOADED);
  Object.keys(WATCH.seen).forEach(k => { if (!now[k] && (k.startsWith('n|') || ld.some(sd => k.startsWith('l|' + sd)))) delete WATCH.seen[k]; });
  Object.assign(WATCH.seen, now); saveWatch();
}
function watchBanner() {
  const m = watchChanges(); if (!m.length) return '';
  return `<div class="wbanner" role="status">${m.map(t => `<b>${esc(t)}</b>`).join('')}<button class="btn sm" data-act="watch-ok">확인했어요</button></div>`;
}
function watchToggle() {
  return `<button class="notibtn wtg" data-act="watch" aria-pressed="${WATCH.on}"><span class="sw"></span>정책이 확정되면 앱 안에서 알려 주기${WATCH.on ? ' · 켜짐' : ''}</button>
    <p class="sm" style="margin-top:6px">이 기기에만 저장돼요. 자료가 새로 바뀌어 단계가 달라지면 이 앱을 열 때 위에 알려 드려요. 문자·푸시 알림은 아니에요.</p>`;
}

/* ---------- 조각 ---------- */
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
const WM = '<span class="wm"><b>‘돈’</b>워리 <b class="bb">B</b>ㅔ이비 해피</span>';

function evNote(ev) {
  if (ev.st === 'ok') return `<div class="evn ok">✓ 내 조건에 맞아요</div>`;
  if (ev.st === 'no') return `<div class="evn no">✕ ${esc(ev.no[0])}${ev.no.length > 1 ? ` 외 ${ev.no.length - 1}가지` : ''}</div>`;
  const ks = [...new Set(ev.unk)].join(' · ');
  return `<div class="evn unk">? 확인할 것: ${esc(ks)}</div>`;
}
function incLine(r) {
  const N = incNum(r); if (N == null) return '';
  const S = STATE, n = S ? hhnOf(S) : 0, p = S ? myPct(S) : null, st = p != null ? incStatus(N, p) : null;
  const money = n ? `우리 집(${n}인) 합산 월 ${fmtMan(MEDIAN_2026[n] * N / 100)} 이하` : `4인 가구 합산 월 ${fmtMan(MEDIAN_2026[4] * N / 100)} 이하`;
  return `<div class="incl">소득 기준 <b>${money}</b>${st ? ` · <span class="ist ${st}">내 소득 ${INC_WORD[st]}</span>` : ''}</div>`;
}
function card(r, o = {}) {
  const plan = isPlan(r), dl = o.dl;
  return `<a class="card ${plan ? 'plan' : ''} ${dl && dl.cls === 'over' ? 'past' : ''}" href="#/detail/${r._id}">
    <div class="row"><div style="min-width:0">
      <div class="scope">${esc(scopeOf(r))}${r.버전 ? ` · ${esc(r.버전)}` : ''}</div>
      <div class="name">${esc(nameOf(r))}</div></div>${dl && !o.noDl ? badge(dl) : ''}${o.noChev ? '' : CHEV}</div>
    <div class="tline">${typeChip(r)}</div>${getLine(r)}
    ${amtBlock(r)}
    ${incLine(r)}
    ${o.showDeadline && r.신청기한 ? `<div class="meta"><b style="color:var(--ink)">신청기한</b> ${esc(r.신청기한)}</div>` : ''}
    ${o.ev ? evNote(o.ev) : ''}
    <div class="labs">${plan ? '<span class="lab plan">발표안 · 확정 전</span>' : ''}${trustLabel(r.신뢰도, r._auto)}</div>
  </a>`;
}
const nowRow = r => inRange(TODAY, r.적용출생일_시작, r.적용출생일_끝);
function group2(list, ev) {
  const first = list[0];
  const cur = list.filter(nowRow), shown = cur.length ? cur : list, rest = cur.length ? list.filter(r => !cur.includes(r)) : [];
  const gname = list.length > 1 ? first.혜택명.replace(/\s*(v\d+.*|\d{4}.*|\(.*\))$/, '') || first.혜택명 : first.혜택명;
  const verHtml = r => `<a class="ver ${isPlan(r) ? 'plan' : ''}" href="#/detail/${r._id}">
      <div class="vb"><div class="vp">${esc(per(r))}${r.버전 ? ` · ${esc(r.버전)}` : ''}</div>
      <div class="va">${amtBlock(r)}</div>
      ${isPlan(r) ? '<div class="labs" style="margin-top:6px"><span class="lab plan">발표안 · 확정 전</span></div>' : ''}</div>${CHEV}</a>`;
  return `<div class="grp"><div class="gh"><div class="scope">전국 공통${rest.length ? ' · 지금 적용되는 기준' : list.length > 1 ? ` · 기간별 ${list.length}개 규칙` : ''}</div><div class="name">${esc(gname)}</div><div class="tline">${typeChip(first)}</div>${getLine(shown[0])}</div>
    ${shown.map(verHtml).join('')}
    ${rest.length ? `<details class="oldv"><summary>예전·이후 기준 보기 (${rest.length})</summary>${rest.map(verHtml).join('')}</details>` : ''}
    ${ev ? evNote(ev) : ''}
    <div class="labs" style="margin:0 0 12px">${trustLabel(first.신뢰도, first._auto)}</div></div>`;
}
const itemType = it => typeOf(it.r);
const itemCore = it => it.kind === 'group' ? group2(it.list, it.ev) : card(it.r, { dl: it.dl, ev: it.ev });
const gotBtn = r => `<button class="gotbtn" type="button" data-act="got" data-k="${esc(gk(r))}">✓ 이미 받았어요 <span>목록에서 빼기</span></button>`;
const itemHtml = it => `<div class="cw">${itemCore(it)}${STATE && STATE.onestop === 'n' ? '' : osTag(it.r)}${gotBtn(it.r)}</div>`;
/* ---------- 가화만사성 필름 촬영 (우리 광고, 설문 값은 밖으로 안 보내요) ---------- */
const PHOTO = {
  kakao: 'https://pf.kakao.com/_MxoxosG/chat',   // 가화만사성 필름 카카오톡 채널 (@가화만사성필름)
  off: 50000, code: 'DONWORRY50',
  sidos: ['부산광역시', '울산광역시', '경상남도'],
};
function photoMoment(S) {
  if (!known(S.birth)) return { k: '촬영', t: '만삭·아기·가족 촬영' };
  const b = d(S.birth), left = dt => Math.round((dt - TODAY) / 864e5);
  const ms = [['만삭', addDays(b, -84), addDays(b, -28)], ['백일', addDays(b, 99)], ['돌', addDays(b, 365)]];
  for (const [k, a, z] of ms) {
    const end = z || a;
    if (left(end) < -7) continue;
    const n = left(a);
    return { k, t: n > 0 ? `${k} 촬영까지 ${n}일 남았어요` : `지금 ${k} 촬영하기 좋은 때예요` };
  }
  return { k: '가족', t: '가족 촬영으로 아이 크는 모습을 남겨요' };
}
function photoCard(S) {
  if (known(S.sido) && !PHOTO.sidos.includes(S.sido)) return '';
  const m = photoMoment(S), man = PHOTO.off / 10000;
  const kakao = PHOTO.kakao ? `<a class="btn" href="${esc(PHOTO.kakao)}" target="_blank" rel="noopener">카카오톡으로 예약 문의</a>` : `<button class="btn" type="button" disabled>카카오톡 예약 문의 (준비 중)</button>`;
  return `<div class="sec" id="s-photo"><div class="photoad">
    <div class="adtag">광고 · 가화만사성 필름</div>
    <b class="pt">${esc(m.t)}</b>
    <p>만삭·백일·돌·가족 촬영 모두, 돈워리 베이비해피 쓰시는 분은 <b>${man}만원 할인</b>해 드려요.</p>
    <details class="coupon"><summary>할인 쿠폰 보기</summary>
      <div class="cbox"><small>GAHWAMANSASUNG FILM</small><strong>${man}만원 할인</strong><code>${PHOTO.code}</code><small>예약 문의 때 이 화면을 보여 주세요 · 모든 촬영 적용</small></div>
    </details>
    ${kakao}
  </div></div>`;
}
function gotSection(c) {
  if (!c.got || !c.got.length) return '';
  return `<div class="sec" id="s-got"><details class="fold"><summary><h2>이미 받은 혜택<span class="cnt">${c.got.length}</span></h2></summary>
    <p class="lead">“이미 받았어요”를 눌렀거나 출생신고 때 같이 신청했다고 답한 혜택이에요. 위의 개수와 금액에는 넣지 않았어요. 아직 안 받은 게 있으면 다시 넣을 수 있어요.</p>
    <div class="list">${c.got.map(it => `<div class="cw got">${itemCore(it)}${gotAuto(it.r) ? `<div class="ostag ${it.r.행복출산}">🧾 ${it.r.행복출산 === 'likely' ? '출생신고 때 같이 신청했다고 답해서 뺐어요 · 지자체마다 달라 구청에 확인해 보세요' : '출생신고 때 같이 신청했다고 답해서 뺐어요'}</div>` : ''}<button class="gotbtn back" type="button" data-act="ungot" data-k="${esc(gk(it.r))}">↺ 목록에 다시 넣기</button></div>`).join('')}</div></details></div>`;
}
function topBar(title, backFn = true) {
  return `<header class="bar">${backFn ? `<button class="back-btn" data-act="back" aria-label="뒤로 가기">${BACK}</button>` : ''}<div class="t">${esc(title)}</div></header>`;
}
const empty = (t, s, btn) => `<div class="empty"><b>${t}</b>${s}${btn || ''}</div>`;
const sitTxt = S => Array.isArray(S.sit) && S.sit.length && !S.sit.includes('?') ? S.sit.map(v => optTxt('sit', v)).join(' · ') : '상황 모름';
function summaryLine(S, c) {
  const parts = [];
  if (c.hasBirth) parts.push(`${fmt(c.birth)} ${c.born ? '출생' : '출산 예정'}`);
  parts.push(known(S.sido) && known(S.gu) ? S.gu : known(S.sido) ? sidoShort(S.sido) : '사는 곳 모름');
  if (c.hasBirth && c.ORDER) parts.push(ORD_TXT[c.ORDER]);
  if (!c.hasBirth) parts.push(sitTxt(S));
  return parts.join(' · ');
}

/* ---------- 설문 ---------- */
function steps(S) {
  const s = ['sido']; if (known(S.sido) && hasGu(S.sido)) s.push('gu');
  s.push('sit');
  if (hasSit(S, 'infert')) s.push('infStage', 'infAge', 'infCount', 'marriage');
  if (!sitKnown(S) || ['preg', 'born', 'raising'].some(k => hasSit(S, k))) s.push('birth', 'order', 'twin');
  if (known(S.birth) && d(S.birth) <= TODAY) s.push('onestop');   // 이미 태어났으면: 출생신고 때 한꺼번에 신청했는지
  s.push('hhN', 'income', 'dual', 'care', 'role', 'empMe', 'empSp', 'sal', 'hh');
  if (!sitKnown(S) || ['preg', 'born', 'raising'].some(k => hasSit(S, k))) s.push('health');
  s.push('months');
  return s;
}
const salOk = v => v !== '' && v != null && v !== '?' && !isNaN(+v) && +v > 0;
const answered = k => { if (k === 'sal') return DRAFT.salM !== '' && DRAFT.salM != null || DRAFT.salD !== '' && DRAFT.salD != null; const v = DRAFT[k]; return Array.isArray(v) ? v.length > 0 : v !== '' && v != null; };
const SKIPTXT = '<button class="opt unk" data-k="__K__" data-v="?">잘 모르겠어요</button>';
const unkBtn = k => `<div class="stack" style="margin-top:12px">${SKIPTXT.replace('__K__', k)}</div>`;
const pressed = (k, v) => String(DRAFT[k]) === String(v);
function singles(k, big) {
  return `<div class="stack">${OPT[k].map(([v, t]) => `<button class="opt ${big ? 'big' : ''}" data-k="${k}" data-v="${v}" ${typeof v === 'number' ? 'data-num="1"' : ''} aria-pressed="${pressed(k, v)}"><span>${t}</span><span class="chk"></span></button>`).join('')}</div>${unkBtn(k)}`;
}
function multis(k) {
  const cur = DRAFT[k] || [];
  const opts = k === 'health' && unborn(DRAFT) ? OPT[k].filter(o => !['premie', 'congen', 'screen'].includes(o[0])) : OPT[k];
  return `<div class="stack">${opts.map(([v, t]) => `<button class="opt" data-mk="${k}" data-v="${v}" aria-pressed="${cur.includes(v)}"><span>${t}</span><span class="chk"></span></button>`).join('')}</div>
    <div class="stack" style="margin-top:12px"><button class="opt unk" data-mk="${k}" data-v="?" aria-pressed="${cur.includes('?')}"><span>${k === 'care' ? '아직 몰라요' : '잘 모르겠어요'}</span><span class="chk"></span></button></div>`;
}
function incomeBody() {
  const n = hhnOf(DRAFT), ref = n || 4;
  const opts = [...BANDS, 999].map(b => {
    const sub = b === 999 ? '' : `<small>우리 집(${ref}인 가구) 소득 합계 월 ${fmtMan(MEDIAN_2026[ref] * b / 100)} 이하${n ? '' : ' (가구원 수를 몰라 4인 기준)'}</small>`;
    return `<button class="opt big" data-k="income" data-v="${b}" data-num="1" aria-pressed="${pressed('income', b)}"><span>${b === 999 ? '그 이상 (200% 초과)' : `중위 ${b}% 이하`}${sub}</span><span class="chk"></span></button>`;
  }).join('');
  const hn = n || 4, isY = DRAFT.incU === 'y';
  return `<div class="stack">${opts}</div>${unkBtn('income')}
    <details class="helper" ${incKnown(DRAFT) ? 'open' : ''}><summary>월 소득·연소득을 직접 넣을게요</summary>
      <label for="hhn">가구원 수 (나 포함)</label>
      <select id="hhn">${[1, 2, 3, 4, 5, 6, 7].map(k => `<option value="${k}" ${+hn === k ? 'selected' : ''}>${k === 7 ? '7명 이상' : k + '명'}</option>`).join('')}</select>
      <label for="incu">어떤 소득을 넣을까요?</label>
      <select id="incu"><option value="m" ${isY ? '' : 'selected'}>한 달 소득 합계 (세전)</option><option value="y" ${isY ? 'selected' : ''}>1년 소득 합계 (세전, 연소득)</option></select>
      <label for="incm">금액 (만원)</label>
      <input id="incm" type="number" inputmode="numeric" min="0" max="999999" placeholder="예: 450" value="${esc(String(DRAFT.incRaw || DRAFT.incM || ''))}">
      <div class="msg" id="incmsg" role="status">가구원 모두의 세전 소득을 더해 주세요.</div>
      <button class="btn sm" id="incok" disabled style="width:100%">이 소득으로 비교하기</button>
      <p class="tip"><b>세전</b>은 세금·4대보험을 떼기 전 금액(월급 명세서의 총 지급액)이에요. 가구원 모두의 근로·사업 소득을 더해요. 연소득은 12로 나눠 한 달 금액으로 바꿔요.</p>
      <p class="tip"><b>대략 계산이에요.</b> 실제 심사는 혜택마다 소득인정액(재산 포함)이나 건강보험료로 해요. 건강보험료는 건강보험 고지서나 The건강보험 앱에서 볼 수 있어요.</p>
      <p class="tip">기준: 2026년 기준 중위소득(4인 ${MEDIAN_2026[4].toLocaleString()}원) · <a href="${MEDIAN_SRC}" target="_blank" rel="noopener">보건복지부 고시</a></p>
    </details>`;
}
function medianPct(n, manwon) { return manwon * 10000 / MEDIAN_2026[Math.min(7, Math.max(1, n))] * 100; }
function bandOf(p) { return BANDS.find(b => p <= b) || 999; }

function questionOf(id) {
  switch (id) {
    case 'sido': return { t: '어느 지역에 사세요?', s: '부산·서울은 직접 확인한 자료가 많아요. 그 밖의 지역은 복지로 자료를 자동으로 모은 거라 구청 안내로 한 번 더 확인해 주세요.', b: `<div class="grid2">${SIDOS.map(x => `<button class="opt" data-k="sido" data-v="${x}" aria-pressed="${pressed('sido', x)}">${x === READY_SIDO ? x.replace('광역시', '') : x}<span class="chk"></span></button>`).join('')}</div>${unkBtn('sido')}` };
    case 'dong': { const ds = dongsOf(DRAFT); return { t: '어느 동에 사세요?', s: '이 구에는 특정 동 주민만 받는 혜택이 있어요(축하 선물·통장 등). 목록에 없으면 “그 밖의 동”을 골라 주세요.', b: `<div class="grid2">${ds.map(g => `<button class="opt" data-k="dong" data-v="${esc(g)}" aria-pressed="${pressed('dong', g)}">${esc(g)}<span class="chk"></span></button>`).join('')}<button class="opt" data-k="dong" data-v="other" aria-pressed="${pressed('dong', 'other')}">그 밖의 동<span class="chk"></span></button></div>${unkBtn('dong')}` }; }
    case 'gu': return { t: '어느 시·군·구에 사세요?', s: '구마다 받는 지원이 달라요.', b: `<div class="grid2">${gusOf(DRAFT.sido).map(g => `<button class="opt" data-k="gu" data-v="${esc(g)}" aria-pressed="${pressed('gu', g)}">${esc(g)}<span class="chk"></span></button>`).join('')}</div>${unkBtn('gu')}` };
    case 'sit': return { t: '지금 어떤 상황이세요?', s: '해당하는 걸 모두 골라 주세요.', b: multis('sit'), multi: 'sit' };
    case 'infStage': return { t: '지금 어떤 난임 시술을 하세요?', s: '시술마다 지원 금액과 횟수가 달라요.', b: singles('infStage', true) };
    case 'infAge': return { t: '여성 나이(만)를 알려 주세요', s: '난임 지원은 나이에 따라 달라져요.', b: `<div class="datebox"><label for="agei">만 나이</label><input id="agei" type="number" inputmode="numeric" min="18" max="60" value="${esc(String(known(DRAFT.infAge) ? DRAFT.infAge : ''))}" placeholder="예: 38"><div class="msg" id="agemsg" role="status">18~60세 사이로 넣어 주세요.</div></div>${unkBtn('infAge')}`, cta: '다음', ctaId: 'agenext' };
    case 'infCount': return { t: '이번 출산까지 지원받은 시술은 대략 몇 회예요?', s: '남은 지원 횟수를 계산하는 데 써요. 대략이면 돼요.', b: `<div class="grid2">${[0, 1, 2, 3, 4, 5, 6].map(n => `<button class="opt" data-k="infCount" data-v="${n}" aria-pressed="${pressed('infCount', n)}">${n === 0 ? '아직 없어요' : n === 6 ? '6회 이상' : n + '회'}<span class="chk"></span></button>`).join('')}</div>${unkBtn('infCount')}` };
    case 'marriage': return { t: '법적 혼인 상태인가요?', s: '사실혼은 확인서류가 더 필요한 지원이 있어요.', b: singles('marriage', true) };
    case 'birth': return { t: sitKnown(DRAFT) && !['born', 'raising'].some(k => hasSit(DRAFT, k)) ? '출산 예정일을 알려 주세요' : '아이 출생일(또는 출산 예정일)을 알려 주세요', s: '아직 태어나기 전이면 출산 예정일을 넣어 주세요.', cta: '다음', ctaId: 'next', b: qDateBody() + unkBtn('birth') };
    case 'order': return { t: '몇째 아이예요?', s: '몇째인지에 따라 지원 금액이 달라지는 혜택이 있어요.', b: singles('order', true) };
    case 'twin': return { t: '쌍둥이인가요?', s: '쌍둥이는 아이마다 따로 받는 혜택이 있어요.', b: singles('twin', true) };
    case 'onestop': return { t: '출생신고할 때 혜택도 같이 신청했나요?', s: '주민센터나 정부24에서 출생신고하면서 첫만남이용권·부모급여·아동수당·지역 출산지원금 등을 한 번에 신청하는 걸 ‘행복출산 원스톱 서비스’라고 해요. 했다면 이미 신청한 것으로 따로 모아 드릴게요.', b: singles('onestop', true) };
    case 'hhN': return { t: '우리 집은 모두 몇 명이에요?', s: '나를 포함해 같이 사는 가구원 수예요. 아직 태어나지 않은 아이(태아)도 세어요. 소득 기준 금액이 가구원 수마다 달라서 물어봐요.', b: `<div class="grid2">${OPT.hhN.map(([v, t]) => `<button class="opt" data-k="hhN" data-v="${v}" data-num="1" aria-pressed="${pressed('hhN', v)}">${t}<span class="chk"></span></button>`).join('')}</div>${unkBtn('hhN')}` };
    case 'income': return { t: '가구 소득은 어느 정도예요?', s: '아래에서 구간을 고르거나, 맨 아래에 월 소득(또는 연소득)을 직접 넣으면 더 정확하게 비교해요.', b: incomeBody() };
    case 'dual': return { t: '맞벌이세요?', s: '맞벌이 가구를 위한 지원이 따로 있어요.', b: singles('dual', true) };
    case 'care': return { t: '아이 돌봄은 누가 하나요(할 예정인가요)?', s: '해당하는 걸 모두 골라 주세요. 조부모·친척이 돌볼 때 받는 지원금, 돌봄 서비스를 쓸 때 받는 지원이 달라요.', b: multis('care'), multi: 'care' };
    case 'role': return { t: '아이의 엄마·아빠 중 어느 쪽이세요?', s: '본인·배우자의 고용보험 답을 엄마·아빠로 나눠 휴직·휴가 급여를 계산하는 데 써요.', b: singles('role', true) + unkBtn('role') };
    case 'sal': return { t: '월급(세전)을 알려 주세요', s: '선택이에요. 육아휴직·출산휴가 급여를 내 월급으로 계산해 드려요. 이 기기에만 저장돼요.', cta: '다음', ctaId: 'salnext',
      b: `<div class="datebox"><label for="salm">엄마 월급 (세전, 만원)</label><input id="salm" type="number" inputmode="numeric" min="0" max="9999" placeholder="예: 300" value="${esc(String(known(DRAFT.salM) ? DRAFT.salM : ''))}">
      <label for="sald" style="margin-top:14px;display:block">아빠 월급 (세전, 만원)</label><input id="sald" type="number" inputmode="numeric" min="0" max="9999" placeholder="예: 400" value="${esc(String(known(DRAFT.salD) ? DRAFT.salD : ''))}">
      <div class="msg" id="salmsg" role="status">한쪽만 넣어도 돼요. 세전은 세금·4대보험을 떼기 전 금액(월급 명세서 총 지급액)이에요.</div></div><div class="stack" style="margin-top:12px"><button class="opt unk" id="salskip">잘 모르겠어요 · 건너뛰기</button></div>` };
    case 'empMe': return { t: '본인은 고용보험에 가입돼 있나요?', s: '출산·육아 휴직급여 같은 혜택을 가려요. 직장가입자면 보통 가입돼 있어요.', b: singles('empMe', true) };
    case 'empSp': return { t: '배우자는 고용보험에 가입돼 있나요?', s: '', b: singles('empSp', true) };
    case 'health': return { t: unborn(DRAFT) ? '임신 중에 해당하는 것이 있나요?' : '아기나 임신 중에 해당하는 것이 있나요?', s: `해당하는 걸 모두 골라 주세요. ${unborn(DRAFT) ? '고위험 임산부 의료비처럼' : '미숙아·선천성이상아 의료비, 고위험 임산부 의료비처럼'} 해당하는 분만 받는 혜택을 나눠 드려요. 답은 이 휴대폰에만 저장돼요.`, b: multis('health'), multi: 'health' };
    case 'hh': return { t: '우리 집에 해당하는 것이 있나요?', s: '해당하는 걸 모두 골라 주세요. 한부모·장애·다문화처럼 특정 가구만 받는 혜택은, 해당하지 않으면 “해당 안 될 수 있어요”로 보내 드려요.', b: multis('hh'), multi: 'hh' };
    case 'months': return { t: '지금 주소에 산 지 얼마나 됐어요?', s: '“OO시에 6개월 이상 거주” 같은 조건을 확인해요.', b: singles('months', true) };
  }
  return { t: '', s: '', b: '' };
}
function qDateBody() {
  const years = []; for (let y = 2018; y <= 2027; y++) years.push(y);
  const cv = /^\d/.test(DRAFT.birth || '') ? DRAFT.birth : '';
  const cy = cv ? +cv.slice(0, 4) : 0;
  return `<div class="datebox"><label for="bd">출생일 또는 출산 예정일</label>
      <input id="bd" type="date" min="${MIN_DATE}" max="${MAX_DATE}" value="${esc(cv)}" aria-describedby="bdmsg">
      <div class="chips" role="group" aria-label="태어난 해 빠르게 고르기">${years.map(y => `<button class="chip" data-year="${y}" aria-pressed="${cy === y}">${y}</button>`).join('')}</div>
      <div class="msg" id="bdmsg" role="status">2018년 1월 1일부터 2027년 12월 31일까지 고를 수 있어요.</div></div>`;
}
function screenQ(id, edit) {
  const q = questionOf(id), list = steps(DRAFT), i = Math.max(0, list.indexOf(id));
  const pct = Math.round((i + 1) / list.length * 100);
  const bar = edit ? topBar('답 바꾸기')
    : `<header class="bar">${i > 0 ? `<button class="back-btn" data-act="back" aria-label="이전 질문">${BACK}</button>` : '<span style="width:48px"></span>'}
      <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${list.length}" aria-valuenow="${i + 1}" aria-label="${list.length}개 질문 중 ${i + 1}번째"><span style="width:${pct}%"></span></div><span class="pcnt">${i + 1}/${list.length}</span></header>`;
  const hero = !edit && i === 0 ? `<div class="hero"><span class="wm big"><b>‘돈’</b>워리 <b class="bb">B</b>ㅔ이비 해피</span><span class="tag">민간 서비스 · 정부와 무관</span></div>` : '';
  const cta = q.multi ? `<div class="cta"><button class="btn" id="mnext" data-multi="${q.multi}" disabled>${edit ? '저장하기' : '다음'}</button></div>`
    : q.cta ? `<div class="cta"><button class="btn" id="${q.ctaId}" disabled>${edit ? '저장하기' : q.cta}</button></div>` : '';
  return `<section class="screen">${bar}<div class="pad">${hero}<h1 class="q" tabindex="-1">${q.t}</h1>${q.s ? `<p class="qs">${q.s}</p>` : ''}${q.b}<div class="spacer"></div></div>${cta}</section>`;
}

/* ---------- 화면 ---------- */
const QLABEL = { sido: '사는 지역(시·도)', gu: '시·군·구', dong: '사는 동', sit: '지금 상황', infStage: '난임 시술 단계', infAge: '여성 나이(만)', infCount: '지원받은 시술 횟수', marriage: '혼인 상태',
  birth: '출생일·출산 예정일', order: '몇째', twin: '쌍둥이 여부', onestop: '출생신고 때 같이 신청', hhN: '가구원 수', income: '가구 소득(기준중위소득)', dual: '맞벌이', care: '아이 돌봄', role: '나는 엄마/아빠', sal: '월급(세전)', empMe: '본인 고용보험', empSp: '배우자 고용보험', hh: '우리 집에 해당하는 것', health: '아기·임신 건강 상태', months: '지금 주소에 산 기간' };
function ansText(k) {
  if (k === 'sal') return answered('sal') ? (DRAFT.salM === '?' && DRAFT.salD === '?' ? '잘 모르겠어요' : (() => { const a = [salOk(DRAFT.salM) ? `엄마 ${(+DRAFT.salM).toLocaleString()}만원` : '', salOk(DRAFT.salD) ? `아빠 ${(+DRAFT.salD).toLocaleString()}만원` : ''].filter(Boolean); return a.length ? a.join(' · ') : '잘 모르겠어요'; })()) : '아직 답하지 않았어요';
  const v = DRAFT[k];
  if (Array.isArray(v) ? !v.length : (v === '' || v == null)) return '아직 답하지 않았어요';
  if (v === '?' || (Array.isArray(v) && v.includes('?'))) return k === 'care' ? '아직 몰라요' : '잘 모르겠어요';
  switch (k) {
    case 'sit': case 'hh': case 'care': case 'health': return v.map(x => optTxt(k, x)).join(' · ');
    case 'infAge': return `만 ${v}세`;
    case 'infCount': return +v === 0 ? '아직 없어요' : +v >= 6 ? '6회 이상' : `${v}회`;
    case 'birth': return `${fmt(d(v))}${d(v) > TODAY ? ' (출산 예정)' : ''}`;
    case 'order': return ORD_TXT[v];
    case 'income': return bandLabel(v) + (incKnown(DRAFT) ? ` · 월 ${DRAFT.incM}만원(세전)${DRAFT.incU === 'y' ? `, 연 ${DRAFT.incRaw}만원÷12` : ''}` : '');
    case 'sido': case 'gu': return v;
    case 'dong': return v === 'other' ? '그 밖의 동' : v;
    case 'sal': { const a = [known(DRAFT.salM) && DRAFT.salM !== '' ? `엄마 ${(+DRAFT.salM).toLocaleString()}만원` : '', known(DRAFT.salD) && DRAFT.salD !== '' ? `아빠 ${(+DRAFT.salD).toLocaleString()}만원` : ''].filter(Boolean); return a.length ? a.join(' · ') : '잘 모르겠어요'; }
    default: return optTxt(k, v);
  }
}

function sectionHtml(id, title, lead, list, open) {
  if (!list.length) return '';
  const first = list.slice(0, 8), more = list.slice(8);
  const body = `<div class="list">${first.map(itemHtml).join('')}</div>${more.length ? `<div id="more-${id}" hidden class="list" style="margin-top:10px">${more.map(itemHtml).join('')}</div>
    <button class="btn ghost" style="margin-top:12px" data-act="more" data-target="more-${id}">나머지 ${more.length}개 더 보기</button>` : ''}`;
  if (open === false) return `<div class="sec" id="${id}"><details class="fold"><summary><h2>${title}<span class="cnt">${list.length}</span></h2></summary><p class="lead">${lead}</p>${body}</details></div>`;
  return `<div class="sec" id="${id}"><h2>${title}<span class="cnt">${list.length}</span></h2><p class="lead">${lead}</p>${body}</div>`;
}
function infSection(c, flt) {
  if (!c.inf) return '';
  if (flt && flt !== '전체') c = Object.assign({}, c, { inf: c.inf.filter(x => typeOf(x.r) === flt) });
  if (!c.inf.length) return '';
  const types = ['진단', '인공수정', '체외수정_신선', '체외수정_동결', '난자채취'];
  const mine = INF_TOKEN[STATE.infStage];
  const one = ({ r, ev, lim }) => `<a class="card" href="#/detail/${r._id}"><div class="row"><div style="min-width:0"><div class="scope">${esc(scopeOf(r))}${r.버전 ? ` · ${esc(r.버전.replace(/^시술별-/, ''))}` : ''}</div><div class="name">${esc(nameOf(r))}</div></div>${CHEV}</div>
      <div class="tline">${typeChip(r)}</div>${getLine(r)}
      ${amtBlock(r)}${incLine(r)}
      <div class="meta">${lim.per ? `<b style="color:var(--ink)">${esc(lim.per)}</b> · ` : ''}${esc(lim.hint)}</div>${evNote(ev)}</a>`;
  const grp = (label, rows, mark) => `<div class="infg ${mark ? 'mine' : ''}"><h3>${esc(label)}${mark ? '<span class="lab g">내 시술</span>' : ''}</h3>${rows.length ? `<div class="list">${rows.map(one).join('')}</div>` : '<p class="meta">이 시술에 해당하는 지원을 아직 찾지 못했어요. 담당 기관에 확인해 주세요.</p>'}</div>`;
  const tokOf = x => { const tk = splitV(x.r.조건_난임시술); return tk.includes(mine) ? mine : types.find(t => tk.includes(t)) || ''; };
  const any = c.inf.some(x => tokOf(x));
  const body = any ? types.map(t => [t, c.inf.filter(x => tokOf(x) === t)]).filter(([t, rows]) => rows.length || mine === t)
      .sort((a, b) => (mine === b[0]) - (mine === a[0])).map(([t, rows]) => grp(INF_LABEL[t], rows, mine === t)).join('')
      + (c.inf.some(x => !tokOf(x)) ? grp('시술 종류가 정해져 있지 않은 지원', c.inf.filter(x => !tokOf(x)), false) : '')
    : grp('난임 지원 (시술별 기준은 확인 중이에요)', c.inf, false);
  return `<div class="sec" id="s-inf"><h2>난임 시술 지원<span class="cnt">${c.inf.length}</span></h2>
    <p class="lead">시술 종류별로 모았어요. 횟수는 자료에 적힌 한도로 계산한 대략의 값이라 꼭 확인해 주세요.</p>${body}</div>`;
}

const careNoOnly = ev => ev.st === 'no' && ev.checks.filter(x => x.st === 'no').every(x => x.k === '돌봄');
function careSection(c, pass) {
  const all = c.care.service.filter(it => pass(it));
  if (!all.length) return '';
  const ord = it => it.ev.st === 'ok' ? 0 : it.ev.st === 'unk' ? 1 : 2;
  const main = all.filter(it => it.ev.st !== 'no').sort((a, b) => ord(a) - ord(b)), rest = all.filter(it => it.ev.st === 'no');
  return `<div class="sec" id="s-care"><h2>돌봄 서비스<span class="cnt">${main.length}</span></h2>
    <p class="lead">아이돌보미·시간제 보육처럼 아이를 맡기는 서비스를 쓸 때 이용료를 지원받는 것이에요. 쓰는 사람만 받는 거라 위 ‘받을 수 있어요’ 개수에는 넣지 않았어요.</p>
    ${main.length ? `<div class="list">${main.map(itemHtml).join('')}</div>` : '<p class="meta">지금 조건으로 쓸 수 있는 돌봄 서비스를 찾지 못했어요.</p>'}
    ${rest.length ? `<details class="cmore"><summary>내 조건으로는 해당 안 될 수 있는 것 ${rest.length}개</summary><div class="list">${rest.map(itemHtml).join('')}</div></details>` : ''}</div>`;
}
function screenResults() {
  const S = STATE, c = compute(S);
  const open = c.dated.filter(x => x.dl && x.dl.cls !== 'over').sort((a, b) => a.dl.end - b.dl.end);
  const nx = open[0];
  const nextHtml = nx ? `<a class="next ${nx.dl.cls === 'red' ? 'red' : ''}" href="#/deadline"><span class="tx"><b>${c.born ? '가장 가까운 마감' : '태어나면 가장 먼저 챙길 것'}</b>${esc(nameOf(nx.r))} · ${nx.dl.date}까지</span>${c.born ? badge(nx.dl) : ''}${CHEV}</a>` : '';
  const notices = [];
  if (c.hasBirth && !c.born) notices.push('아직 태어나기 전이라 <b>출산 예정일</b> 기준으로 계산했어요. 실제 출생일이 정해지면 날짜를 바꿔 주세요.');
  if (c.age13) notices.push('아이가 12세를 넘었어요. 이 서비스는 0~12세 혜택을 기준으로 해서 받을 수 있는 혜택이 많지 않아요.');
  if (S.twin === 'y') notices.push('쌍둥이는 아이 수만큼 받는 혜택이 있어요. 금액은 아이 한 명 기준으로 적혀 있을 수 있어요.');
  if (!known(S.sido) || !REG[S.sido]) notices.push('사는 곳을 알 수 없어서 <b>전국 공통 혜택</b>만 보여 드려요. 내 정보에서 사는 곳을 알려 주세요.');
  else if (hasGu(S.sido) && !known(S.gu)) notices.push('시·군·구를 알 수 없어서 <b>전국 공통 혜택</b>과 ' + sidoShort(S.sido) + ' 전체 혜택만 보여 드려요. 내 정보에서 사는 곳을 알려 주세요.');
  if (known(S.sido) && LOADED[S.sido] && LOADED[S.sido].failed) notices.push('지역 자료를 불러오지 못했어요. 인터넷을 확인하고 다시 열어 주세요.');
  if (autoMost(S)) notices.push('이 지역은 <b>복지로 자동수집</b> 자료예요. 사람이 확인하기 전이라 시·군·구청 안내로 한 번 더 확인해 주세요.');
  const osN = c.born && !['y', 'n'].includes(S.onestop) ? c.items.filter(it => it.r.행복출산 && it.ev.st === 'ok').length : 0;
  const osHtml = osN ? `<div class="notice os"><b>출생신고할 때 혜택도 같이 신청했나요?</b>‘행복출산 원스톱’으로 신청했다면 받을 수 있는 혜택 중 ${osN}개는 이미 신청됐을 수 있어요. 지자체 지원금은 지역마다 달라요.<div class="osbtns"><button class="btn sm" data-act="os-y">네, 같이 했어요</button><button class="btn sm ghost" data-act="os-n">아니요</button></div></div>` : '';
  const miss = steps(DRAFT).filter(k => !answered(k));
  const missHtml = miss.length ? `<a class="notice act" href="#/edit/${miss[0]}">아직 답하지 않은 질문이 ${miss.length}개 있어요. 답하면 더 정확해져요 ›</a>` : '';
  const flt = TFILTER, inF = t => flt === '전체' || (flt === '물건·서비스' ? INKIND.includes(t) : t === flt), pass = it => inF(itemType(it));
  const infOk = st => c.inf ? c.inf.filter(x => x.ev.st === st && inF(typeOf(x.r))).length : 0;
  const allIt = c.items.filter(it => it.ev.st !== 'no');
  const cntT = t => allIt.filter(it => itemType(it) === t).length + (c.inf ? c.inf.filter(x => x.ev.st !== 'no' && typeOf(x.r) === t).length : 0);
  const careAll = [...c.care.direct, ...c.care.service], careSet = new Set(c.care.service);   // 돌봄 서비스(맡기고 지원받는 것)는 따로 칸에. 돌봄 수당(돈)은 위 세 칸에
  const kindList = false ? allIt.filter(it => INKIND.includes(itemType(it)) && !careSet.has(it)).sort((a, b) => (a.ev.st === 'ok' ? 0 : 1) - (b.ev.st === 'ok' ? 0 : 1)) : [];
  const kindSet = new Set(kindList);
  const ok = c.by.ok.filter(it => pass(it) && !kindSet.has(it) && !careSet.has(it)), unk = c.by.unk.filter(it => pass(it) && !kindSet.has(it) && !careSet.has(it)), no = c.by.no.filter(it => pass(it) && !careSet.has(it));
  const chipsHtml = `<div class="chips" role="group" aria-label="혜택 종류로 거르기">${CHIPS.map(t => { const n = t === '전체' ? allIt.length + (c.inf ? c.inf.filter(x => x.ev.st !== 'no').length : 0) : cntT(t); return `<button class="chip" data-tf="${esc(t)}" aria-pressed="${flt === t}">${esc(t === '전체' ? '전체' : TINFO[t].chip)}<b>${n}</b></button>`; }).join('')}</div>`;
  const kindBody = (() => { const first = kindList.slice(0, 8), more = kindList.slice(8); return `<div class="list">${first.map(itemHtml).join('')}</div>${more.length ? `<div id="more-kind" hidden class="list" style="margin-top:10px">${more.map(itemHtml).join('')}</div><button class="btn ghost" style="margin-top:12px" data-act="more" data-target="more-kind">나머지 ${more.length}개 더 보기</button>` : ''}`; })();
  const kindSec = kindList.length ? `<div class="sec" id="s-kind"><h2>물건·서비스로 받는 혜택<span class="cnt">${kindList.length}</span></h2><p class="lead">돈이 아니라 물건이나 서비스로 받는 혜택이에요. 받을 수 있는 것과 확인이 필요한 것을 함께 모았어요.</p>${kindBody}</div>` : '';
  const nOk = ok.length + infOk('ok'), nUnk = unk.length + infOk('unk'), nNo = no.length + infOk('no');
  const svc = c.care.service.filter(pass), svcN = svc.filter(it => it.ev.st !== 'no').length;
  const okT = g => c.by.ok.filter(it => g.includes(itemType(it)) && !careSet.has(it)).length + (c.inf ? c.inf.filter(x => x.ev.st === 'ok' && g.includes(typeOf(x.r))).length : 0);
  const TOPK = [['전체', '전체', null], ['현금', '돈으로 받아요', ['현금']], ['바우처·포인트', '바우처·포인트', ['바우처·포인트']], ['물건·서비스', '물건·서비스', INKIND]];
  const topKind = c.total ? `<div class="topkind" role="group" aria-label="받는 방식 고르기">${TOPK.map(([v, l, g]) => `<button type="button" data-tf="${esc(v)}" aria-pressed="${flt === v}">${l}${g ? `<b>${okT(g)}</b>` : ''}</button>`).join('')}</div>` : '';
  const fltWord = { 현금: '돈으로', '바우처·포인트': '바우처·포인트로', '물건·서비스': '물건·서비스로' }[flt] || (flt !== '전체' && TINFO[flt] ? `‘${TINFO[flt].chip}’` : '');
  const cntOk = t => allIt.filter(it => (Array.isArray(t) ? t.includes(itemType(it)) : itemType(it) === t)).length;
  const splitHtml = c.total && c.items.some(it => itemType(it)) ? `<div class="splitline"><span>금액을 더할 때는 돈(현금)만 더해요. 바우처는 따로, 물건·서비스는 돈으로 계산하지 않아요.</span></div>` : '';
  return `<section class="screen"><div class="brand"><i></i>${WM}<span class="priv">민간 서비스 · 정부와 무관</span></div>
    <div class="summary">
      <div class="who"><span>${esc(summaryLine(S, c))}</span><span class="whol"><a href="#/me" aria-label="내 정보 바꾸기">바꾸기</a><button class="redo" data-act="reset" type="button">↻ 설문 다시 하기</button></span></div>
      ${topKind}
      ${c.total ? (nOk ? `<div class="big">${fltWord ? fltWord + ' ' : ''}바로 받을 수 있는<br>혜택 <b>${nOk}</b>가지</div>` : nUnk ? `<div class="big">${fltWord ? fltWord + ' 받는 것 중<br>' : ''}확인해 볼 혜택 <b>${nUnk}</b>가지</div>` : `<div class="big">${fltWord ? fltWord + ' 받는 혜택은<br>아직 없어요' : '바로 받을 수 있는<br>혜택이 아직 없어요'}</div>`) : '<div class="big">찾은 혜택이 없어요</div>'}
      <div class="pills">
        <button class="pill g" data-scroll="s-ok">받을 수 있어요 <b>${nOk}</b></button>
        <button class="pill u" data-scroll="s-unk">확인이 필요해요 <b>${nUnk}</b></button>
        <button class="pill n" data-scroll="s-no">해당 안 될 수 있어요 <b>${nNo}</b></button>
      </div>
      ${splitHtml}${svcN ? `<button class="svclink" data-scroll="s-care">아이를 맡길 때 쓰는 돌봄 서비스 ${svcN}개는 따로 모았어요 ›</button>` : ''}${c.got && c.got.length ? `<button class="gotlink" data-scroll="s-got">이미 받은 혜택 ${c.got.length}개는 빼고 셌어요 ›</button>` : ''}${nextAppSummary()}${nextHtml}
    </div>
    ${watchBanner()}${osHtml}${missHtml}${notices.map(n => `<div class="notice">${n}</div>`).join('')}
    ${c.fut && c.fut.hit.length ? `<button class="futlink" data-scroll="s-fut"><b>곧 바뀌는 정책 ${c.fut.hit.length}건</b><span>아직 확정 전이라 위 개수·금액에는 넣지 않았어요 ›</span></button>` : ''}
    ${photoCard(S)}
    ${chipsHtml}
    ${kindSec}
    ${flt === '전체' || flt === '의료비 지원' ? infSection(c, flt) : ''}
    ${flt !== '전체' && !ok.length && !unk.length && !no.length && !careAll.some(it => pass(it) && careSet.has(it)) && !(flt === '의료비 지원' && c.inf && c.inf.some(x => typeOf(x.r) === flt)) ? `<div class="sec">${empty('이 종류의 혜택은 아직 없어요', '다른 종류를 눌러 보세요.', '<button class="btn ghost sm" data-tf="전체">전체 보기</button>')}</div>` : ''}
    ${flt !== '전체' ? `<div class="notice fltnote">지금 <b>${esc(fltWord ? fltWord + ' 받는' : flt)} 혜택</b>만 보고 있어요. <button class="btn sm ghost" data-tf="전체">전체 보기</button></div>` : ''}
    ${sectionHtml('s-ok', '받을 수 있어요', '내가 답한 조건으로 볼 때 모두 맞아요. 신청 전에 담당 기관에서 한 번 더 확인해 주세요.', ok)}
    ${sectionHtml('s-unk', '확인이 필요해요', '일부 조건은 아직 몰라서 확실하지 않아요. 카드에 확인할 것을 적었어요.', unk)}
    ${careSection(c, pass)}
    ${futureSection(c, flt)}
    ${sectionHtml('s-no', '해당 안 될 수 있어요', '내 조건으로는 받기 어려울 수 있어요. 이유를 적었어요. 열어서 확인해 보세요.', no, false)}
    ${gotSection(c)}
    ${c.total ? '' : `<div class="sec">${empty('해당하는 혜택이 없어요', '답을 바꾸면 달라질 수 있어요.', '<a class="btn ghost sm" href="#/me">내 정보 바꾸기</a>')}</div>`}
    <div class="sec"><p class="about" style="margin:26px 0 24px">돈워리 베이비해피는 민간 서비스이며 정부·지자체와 관련이 없어요. 신청 전에 꼭 담당 기관에서 한 번 더 확인해 주세요.</p></div>
  </section>`;
}

function screenDeadline() {
  const S = STATE, c = compute(S);
  const all = c.dated.filter(x => x.dl && x.dl.cls !== 'over').sort((a, b) => a.dl.end - b.dl.end);
  const open = all.filter(x => !appOf(x.r)), doneN = all.length - open.length;
  const nodl = c.dated.filter(x => !x.dl).length, over = c.dated.filter(x => x.dl && x.dl.cls === 'over').length;
  const emph = dl => dl.unborn ? '' : dl.left <= 1 ? 'dd1' : dl.left <= 3 ? 'dd3' : dl.left <= 7 ? 'dd7' : '';
  return `<section class="screen"><div class="brand"><i></i>마감</div>
    <div class="pad"><h1 class="q" tabindex="-1" style="font-size:24px">${c.born ? '놓치면 안 되는 신청 마감' : '태어나면 챙길 신청 마감'}</h1>
    <p class="qs">${esc(summaryLine(S, c))}${c.born || !c.hasBirth ? '' : ' · 출산 예정일 기준'}</p>
    ${doneN ? `<a class="notice act" href="#/apps" style="margin:0 0 12px">이미 신청한 ${doneN}건은 목록에서 뺐어요. 내 신청에서 결과·지급 일정을 볼 수 있어요 ›</a>` : ''}
    ${open.length ? `<p class="about" style="margin:0 0 12px">알림은 준비 중, 지금은 앱 안에서만 보여요. 아래 “알림 받기”를 켜 두면 이 목록에서 표시돼요.</p>
    <div class="list">${open.map(({ r, dl, ev }) => { const k = aid(r), on = !!NOTI[k]; return `<div class="card dlc ${emph(dl)} ${on ? 'noti' : ''}">
        <a class="dlc-l" href="#/detail/${r._id}">
        <div class="row"><div class="scope">${esc(scopeOf(r))}</div>${badge(dl)}</div>
        <div class="name">${esc(nameOf(r))}</div>
        ${!dl.unborn && dl.left <= 7 ? `<div class="dl-warn">${dl.left === 0 ? '오늘이 마지막 날이에요' : dl.left === 1 ? '내일이 마지막 날이에요' : `${dl.left}일 남았어요`}</div>` : ''}
        <div class="amt" style="font-size:22px;-webkit-line-clamp:2">${esc(dl.date)}<span style="font-size:15px;font-weight:600;color:var(--sub)"> 까지 ${dl.verb}</span></div>
        <div class="meta">${esc(r.금액_헤드라인 || amountOf(r))}</div>${evNote(ev)}</a>
        <button class="notibtn" data-act="notify" data-id="${esc(k)}" aria-pressed="${on}"><span class="sw"></span>알림 받기${on ? ' · 켜짐(앱 안에서만)' : ''}</button></div>`; }).join('')}</div>`
      : empty('지금 열려 있는 마감이 없어요', doneN ? '열려 있는 마감을 모두 신청했어요.' : c.hasBirth ? (c.dated.length ? '출생일 기준 혜택의 신청기한이 모두 지났거나 날짜를 계산할 수 없어요.' : '이 출생일에 해당하는 출생일 기준 혜택이 없어요.') : '출생일·출산 예정일을 알려 주시면 신청 마감을 계산해 드려요.', '<a class="btn ghost sm" href="#/">결과 보기</a>')}
    ${(nodl || over) ? `<p class="about" style="margin-top:18px">${over ? `기한이 지났을 수 있는 혜택 ${over}개` : ''}${over && nodl ? ', ' : ''}${nodl ? `기한을 날짜로 계산할 수 없는 혜택 ${nodl}개` : ''}는 이 목록에서 뺐어요. 결과 화면의 카드에서 확인해 주세요.</p>` : ''}
    <p class="about" style="margin-top:12px">기한은 ${c.born ? '출생일' : '출산 예정일'}을 기준으로 계산한 날짜예요. 해당 안 될 수 있는 혜택은 뺐어요. 정확한 날짜는 신청 전에 담당 기관에서 확인해 주세요.</p></div></section>`;
}

function screenMe() {
  const rows = steps(DRAFT).map(k => {
    const t = ansText(k), un = t.startsWith('아직'), dk = t === '잘 모르겠어요';
    return `<a class="setrow" href="#/edit/${k}"><span class="vb"><span class="k">${QLABEL[k]}</span><br><span class="v ${un || dk ? 'dim' : ''}">${esc(t)}</span></span><span class="ed">${un ? '답하기' : '바꾸기'}</span></a>`;
  }).join('');
  return `<section class="screen"><div class="brand"><i></i>내 정보</div>
    <div class="pad"><h1 class="q" tabindex="-1" style="font-size:24px">내가 답한 조건</h1>
    <p class="qs">하나씩 바꿀 수 있어요. 바꾸면 결과가 바로 다시 계산돼요. 이 기기에만 저장돼요.</p>
    ${watchBanner()}
    ${rows}
    <div class="setrow dis" aria-disabled="true"><span class="vb"><span class="k">아이 추가</span><br><span class="v">다른 아이도 함께 보기</span></span><span class="ed">준비 중</span></div>
    <h2 style="font-size:18px;margin:26px 4px 10px">정책 알림</h2>${watchToggle()}
    <h2 style="font-size:18px;margin:26px 4px 10px">데이터 안내</h2>
    <div class="priv-box"><b>민간 서비스예요.</b> 돈워리 베이비해피는 정부·지자체와 관련이 없어요.</div>
    <div class="about">
      <p><b>출처·확인일</b> 금액·조건은 각 기관 공식 페이지와 조례를 바탕으로 정리했고, 모든 카드에 확인일과 출처 링크를 붙였어요.</p>
      <p><b>조건 비교</b> 내가 답한 조건과 혜택의 자격 조건을 비교해 “받을 수 있어요 / 확인이 필요해요 / 해당 안 될 수 있어요”로 나눠요. 자격 조건을 아직 정리하지 못한 혜택은 “확인이 필요해요”에 둬요.</p>
      <p><b>소득 기준 금액</b> 2026년 기준 중위소득(<a href="${MEDIAN_SRC}" target="_blank" rel="noopener">보건복지부 고시</a>)으로 우리 집 가구원 수에 맞춰 계산한 <b>대략</b>의 금액이에요. 실제 심사는 소득인정액이나 건강보험료로 해요.</p>
      <p><b>신청 전 확인</b> 소득·거주·신청기한은 바뀔 수 있어요. 신청하기 전에 꼭 담당 기관에서 한 번 더 확인해 주세요.</p>
      <p><b>기준일</b> 2026-12-03 기준. 전국 공통 ${D.national.length}개 규칙을 담았고, 지역 혜택은 고른 시·도 자료를 불러와요. 부산은 직접 확인한 자료, 서울은 대부분 직접 확인했고, 나머지는 복지로 자동수집 자료예요. 카드마다 확인 정도를 따로 표시해요.</p>
      <p><b>곧 바뀌는 정책</b> 아직 확정되지 않았거나 시작 전인 정책은 결과 화면의 “곧 바뀌는 정책”에 따로 모았어요. 확정되기 전이라 달라질 수 있고, “받을 수 있어요” 개수·금액에는 넣지 않아요.</p>
    </div>
    <button class="linkbtn" style="margin-top:12px" data-act="reset">설문 다시 하기 (내 신청 기록은 남아요)</button></div></section>`;
}

function applyRow(r) {
  const ap = appOf(r), id = esc(aid(r));
  if (ap) return `<a class="applied-note" href="#/apps"><b>✓ ${fmt(d(ap.appliedAt))} 신청함</b> · ${esc(astatTxt(ap.status))} <span>내 신청에서 일정 보기 ›</span></a>`;
  const inGot = GOT[gk(r)] ? true : gotAuto(r) && STATE ? (compute(STATE).got || []).some(it => gk(it.r) === gk(r)) : false;
  if (inGot) return `<div class="apply-row"><button class="btn sm ghost" data-act="ungot" data-k="${esc(gk(r))}">✓ 이미 받은 혜택이에요 · 목록에 다시 넣기</button></div>`;
  return `<div class="apply-row"><button class="btn sm" data-act="apply" data-id="${id}">신청했어요</button><button class="btn sm ghost" data-act="got" data-k="${esc(gk(r))}">이미 받았어요</button></div>`;
}
const phoneOf = r => [...new Set(((r.신청처 || '') + ' ' + (r.메모 || '')).match(/\b0\d{1,2}[-)]\s?\d{3,4}-\d{4}\b|\b1\d{3}-\d{4}\b/g) || [])].slice(0, 3);
const basisOf = r => { const t = [r.대상, r.대상조건, r.메모, r.제외되는경우].join(' '); return /소득인정액/.test(t) ? '소득인정액(소득+재산)' : /건강보험료|건보료/.test(t) ? '건강보험료' : '기관이 정한 가구 소득'; };
const kboRow = r => /건강보험료|건보료/.test([r.대상, r.대상조건, r.메모, r.제외되는경우].join(' '));
function incSection(r) {
  const N = incNum(r), iv = (r.조건_소득상한 || '').trim(), S = STATE, n = S ? hhnOf(S) : 0, p = S ? myPct(S) : null;
  const foot = `<p class="foot">출처: ${esc(MEDIAN_NOTE)} <a href="${MEDIAN_SRC}" target="_blank" rel="noopener">고시 보기</a></p>`;
  if (N == null) {
    if (iv === '기타' || kboRow(r)) return `<div class="dsec inc"><h3>소득 기준</h3><p><b>건강보험료로 판단해요.</b> 월 소득이 아니라 건강보험료 고지서 금액(또는 재산을 더한 소득인정액)으로 정하는 혜택이라, 월 소득 금액표로는 맞는지 알 수 없어요. 건강보험 고지서·The건강보험 앱의 보험료를 들고 담당 기관에서 확인해 주세요.</p></div>`;
    return '';
  }
  const row = k => { const a = MEDIAN_2026[k] * N / 100, b = MEDIAN_2025[k] * N / 100; return `<tr class="${n === k ? 'me' : ''}"><th>${k === 7 ? '7인 이상(7인 기준)' : k + '인'}</th><td>${manFloor(a).toLocaleString()}만원</td><td class="o">${manFloor(b).toLocaleString()}만원</td></tr>`; };
  const money = n ? `우리 집(${n}인 가구) 소득을 <b>모두 합쳐</b> 월 <b>${fmtMan(MEDIAN_2026[n] * N / 100)}</b> 이하` : `기준중위소득 ${N}% 이하 · 가구원 수를 알려 주시면 월 금액으로 보여 드려요 (<a href="#/edit/hhN">가구원 수 답하기</a>)`;
  const st = p != null ? incStatus(N, p) : null;
  const mine = st ? `<p class="inc-me ${st}">내 소득은 기준중위소득의 약 <b>${Math.round(p)}%</b> (가구원 모두 합친 월 ${(+S.incM).toLocaleString()}만원, 세전) → <b>${INC_WORD[st]}</b>${st === 'unk' ? ' · 기준 근처(±5%p)라 정확한 심사로 확인해요' : ''}</p>` : (S && n ? `<p class="sm">내 월 소득을 넣으면 통과·초과를 알려 드려요. <a href="#/edit/income">소득 넣기</a></p>` : '');
  const kbo = kboRow(r) ? `<p class="sm"><b>건강보험료로 판단하는 부분이 있어요.</b> 이 경우 아래 금액표는 참고용이고, 실제로는 건강보험료 고지서 금액으로 보아요.</p>` : '';
  return `<div class="dsec inc"><h3>소득 기준 · 내 집 기준 금액</h3><p class="inc-big">${money}</p><p class="sm inc-who"><b>여기서 소득은 우리 집 전체 소득이에요.</b> 한 사람 월급이 아니라, 주민등록상 함께 사는 가구원(보통 엄마·아빠, 같이 사는 가족)의 소득을 모두 더한 금액이에요. 맞벌이면 두 사람 월급(세전)을 더하고, 사업·이자·임대 소득이 있으면 그것도 더해요. 사업마다 가구원으로 치는 범위나 재산을 소득으로 바꿔 더하는지가 달라서, 정확한 건 담당 기관에서 확인해요.</p>${mine}
    <details class="inctab"><summary>가구원 수별 소득 기준 보기 (월, 세전, 가구 합산)</summary>
      <table><thead><tr><th>가구원</th><th>2026년</th><th class="o">2025년</th></tr></thead><tbody>${[1, 2, 3, 4, 5, 6, 7].map(row).join('')}</tbody></table>
      <p class="sm">기준중위소득 ${N}% 를 월 금액으로 바꾼 값이에요(만원 아래는 버림). 2025년 칸은 지난 해 기준이라 참고만 해요.</p></details>
    <p class="sm"><b>대략 계산이에요.</b> 실제 심사는 <b>${esc(basisOf(r))}</b> 기준으로 해요. 가족 소득 합산·재산·공제 방식에 따라 달라질 수 있어요.</p>${kbo}${foot}</div>`;
}
/* 공공 앱 바로가기(v13): 신청처에 정부24·복지로 등이 적혀 있으면 공식 앱 스토어 페이지(설치돼 있으면 '열기')와 웹 주소를 함께 보여 줘요.
   앱 주소는 2026-12-04 구글 플레이·앱스토어에서 앱 이름과 만든 기관(행정안전부·보건복지부 등)을 확인했어요. */
const GOV_APPS = [
  { k: '정부24', re: /정부24|gov\.kr|행복출산/, and: 'kr.go.minwon.m', ios: 586454505, web: 'https://www.gov.kr' },
  { k: '복지로', re: /복지로|bokjiro/, and: 'app.kr.go.bokjiro', ios: 490534512, web: 'https://www.bokjiro.go.kr' },
  { k: '고용24', re: /고용24|work24|ei\.go\.kr/, and: 'kr.or.keis.mo', ios: 6478366140, web: 'https://www.work24.go.kr' },
  { k: '건강보험25시', re: /건강보험공단|건보공단|nhis|건강보험25시/, and: 'kr.or.nhic', ios: 375279377, web: 'https://www.nhis.or.kr' },
  { k: '아이사랑', re: /아이사랑|childcare\.go\.kr/, and: 'com.mw.Android_KidsLove2', ios: 490070696, web: 'https://www.childcare.go.kr' },
  { k: '손택스(홈택스)', re: /홈택스|손택스|hometax/, and: 'kr.go.nts.android', ios: 495157796, web: 'https://www.hometax.go.kr' },
];
const OS = /android/i.test(navigator.userAgent) ? 'and' : /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : '';
const appsOf = r => GOV_APPS.filter(a => a.re.test(r.신청처 || ''));
function appsHtml(r) {
  const list = appsOf(r); if (!list.length) return '';
  const storeUrl = a => OS === 'and' ? `https://play.google.com/store/apps/details?id=${a.and}` : `https://apps.apple.com/kr/app/id${a.ios}`;
  return `<div class="govapps">${list.map(a => `<div class="ga"><a class="btn sm" href="${OS ? storeUrl(a) : a.web}" target="_blank" rel="noopener">${esc(a.k)} ${OS ? '앱 열기' : '바로가기'}</a>${OS ? `<a class="gaweb" href="${a.web}" target="_blank" rel="noopener">웹으로</a>` : ''}</div>`).join('')}
    <p class="sm">${OS ? '앱 스토어가 열려요. 이미 깔려 있으면 ‘열기’를, 없으면 ‘설치’를 누르세요. 앱에서 혜택 이름으로 찾아 신청해요.' : '누리집 첫 화면이 열려요. 혜택 이름으로 찾아 신청해요.'}</p></div>`;
}
function applyHow(r) {
  const ph = phoneOf(r), memo = (r.메모 || '').trim();
  const prep = memo.split(/(?<=[.。])\s+/).filter(x => /(준비물|구비서류|구비\s*[:：]\s*\S|지참|신분증|통장 ?사본)/.test(x)).join(' ');
  return `<div class="dsec how"><h3>신청 방법</h3>
    <p><b>어디서</b> ${esc(r.신청처 || '시·군·구청 또는 주민센터')}${/방문|센터|보건소|구청|시청|군청|동/.test(r.신청처 || '') ? '' : ' · 담당 기관에 문의해 주세요'}</p>
    ${ph.length ? `<p><b>전화</b> ${ph.map(x => `<a href="tel:${x.replace(/[^0-9]/g, '')}">${esc(x)}</a>`).join(' · ')}</p>` : ''}
    <p><b>신청기한</b> ${esc(r.신청기한 || '정해진 기한이 따로 적혀 있지 않아요')}</p>
    ${prep ? `<p><b>준비물</b> ${esc(prep)}</p>` : '<p><b>준비물</b> 신분증과 통장 사본을 기본으로 챙기고, 나머지는 신청처에서 안내받아요</p>'}
    ${appsOf(r).length ? appsHtml(r) : '<p class="sm">확인된 신청 페이지 주소가 아직 없어서 바로가기 버튼은 두지 않았어요.</p>'}</div>`;
}
const lkHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const linkOf = r => (window.DWB_LINKS || {})[(r.구군 || '전국') + '|' + r.혜택명] || null;

function futureDetail(r, c) {
  const birth = c && c.birth, fit = futureFit(r, birth, c && c.born, birth ? addYears(birth, 13) : null), conf = r.정책단계 === '확정·시행 예정';
  const left = Array.isArray(r.법안진행) && r.법안진행.length ? r.법안진행.filter(x => x[1] !== 'done').map(x => x[0]) : [];
  const leftTxt = left.length ? `국회에서 <b>${left.map(esc).join(' → ')}</b> 단계가 남았어요. 다 거치면 법이 확정돼요.`
    : conf ? `정해진 시작 날짜(${esc((r.적용출생일_시작 || '').replace(/-/g, '.'))})가 오면 시작돼요.`
    : r.정책단계 === '정부 발표안' ? '세부 기준(대상·금액·시작일)이 아직 발표되지 않았어요.'
    : r.정책단계 === '법안 논의 중' ? '법안이 국회를 통과해야 해요.' : '단가·세부 기준이 고시되면 정해져요.';
  const lawDep = Array.isArray(r.법안진행) && r.법안진행.length;
  return `<div class="dsec fdet"><h3>이 정책은 지금 어디쯤인가요?</h3>
    <div class="fstage ${stageBadge(r).c}"><b>${esc(r.정책단계)}</b>${esc(r.정책단계_설명 || '')}</div>
    ${stepper(r)}${lawDep ? `<p class="sm">${esc(r.법안진행_출처 || '')}</p>` : ''}
    <p><b>남은 것</b> ${leftTxt}</p>
    ${startTxt(r) ? `<p><b>예상 적용</b> ${esc(startTxt(r))}${conf ? '' : ' · 확정 전이라 달라질 수 있어요'}</p>` : ''}
    <div class="fit ${fit.k}"><b>우리 아이 해당 가능성</b>${esc(fit.txt)}</div>
    ${r.바뀌는것 ? `<div class="repl"><b>바뀌는 것</b>${esc(r.바뀌는것)}</div>` : ''}
    <div class="lawnote"><b>예산과 법은 달라요</b>${esc(LAW_NOTE)}</div>
    ${r.신뢰도 === '보도' ? '<p class="sm"><span class="lab press">[언론보도 근거]</span> 공식 자료를 찾지 못해 언론 보도를 바탕으로 정리했어요.</p>' : ''}</div>`;
}

/* AI에게 물어보기(v14, 무료 방식): 공식 기준 + 내 상황 + 질문을 묶어 ChatGPT·Claude 새 대화로 보내요. 우리 서버는 거치지 않아요. */
const cut = (t, n) => { t = plain(String(t || '')).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function askPrompt(r, q) {
  const S = STATE || {}, c = STATE ? compute(STATE) : null, s0 = (r.출처URL || '').trim().split(/\s*[|;]\s*|\s+(?=https?:)/)[0], src = /^https?:/.test(s0) ? { url: s0.replace(/ /g, '%20') } : null;
  const me = [c && c.hasBirth ? `${fmt(c.birth)} ${c.born ? '출생' : '출산 예정'}` : '', c && c.ORDER ? ORD_TXT[c.ORDER] : '', known(S.gu) ? S.gu : known(S.sido) ? S.sido : '', S.twin === 'y' ? '쌍둥이' : ''].filter(Boolean).join(', ');
  return [`한국의 출산·육아 지원 제도 "${nameOf(r)}"(${scopeOf(r)})에 대해 물어볼게요.`,
    `아래는 '돈워리 베이비해피' 앱이 공식 자료로 정리한 기준이에요. 이 기준과 최신 공식 안내(보건복지부·지자체·정부24·복지로)를 함께 확인해서 답해 주세요. 확실하지 않은 내용은 추측하지 말고, 어디에 확인하면 되는지 알려 주세요.`,
    '', '[제도 기준]',
    `- 대상: ${cut(r.대상 || r.대상조건, 300)}`,
    r.금액 ? `- 금액: ${cut(r.금액, 200)}` : '',
    r.신청기한 ? `- 신청기한: ${cut(r.신청기한, 120)}` : '',
    r.신청처 ? `- 신청처: ${cut(r.신청처, 120)}` : '',
    r.제외되는경우 ? `- 제외되는 경우: ${cut(r.제외되는경우, 200)}` : '',
    r.메모 ? `- 참고: ${cut(r.메모, 300)}` : '',
    src ? `- 출처: ${src.url}${r.확인일 ? ` (${r.확인일} 확인)` : ''}` : '',
    '', me ? `[우리 집] ${me}` : '',
    '', `[궁금한 점] ${q || '(여기에 적어 주세요)'}`].filter((x, i, a) => x !== '' || (a[i - 1] !== '' && i > 0)).join('\n');
}
const askHtml = r => `<div class="dsec ask" id="s-ask"><h3>AI에게 물어보기 <span class="free">무료</span></h3>
    <p class="sm">안내에 없는 세세한 경우(예: 36주에 태어나 NICU에 입원했는데 해당될까?)를 ChatGPT나 Claude에 바로 물어볼 수 있어요. 이 혜택의 공식 기준이 질문에 같이 들어가요.</p>
    <textarea id="askq" rows="3" placeholder="궁금한 점을 적어 주세요"></textarea>
    <div class="askbtns"><button class="btn sm" data-act="ask" data-to="gpt" data-id="${esc(r._id)}">ChatGPT에 묻기</button><button class="btn sm" data-act="ask" data-to="claude" data-id="${esc(r._id)}">Claude에 묻기</button></div>
    <p class="sm">질문과 위 기준이 그 서비스로 보내져요(우리 앱 서버는 거치지 않아요). 아기 이름·주민번호 같은 개인정보는 적지 마세요. AI 답은 참고만 하고, 신청 전에는 담당 기관에서 확인해 주세요. 질문이 입력창에 안 들어가 있으면 붙여넣기 하세요(복사해 뒀어요).</p></div>`;
function screenDetail(id) {
  const r = BY[id];
  if (!r) return `<section class="screen">${topBar('혜택 상세')}<div class="pad">${empty('혜택을 찾을 수 없어요', '목록으로 돌아가 다시 골라 주세요.', '<a class="btn ghost sm" href="#/">결과 보기</a>')}</div></section>`;
  const c = STATE ? compute(STATE) : null;
  const dl = c ? c.dls[id] : null;
  const ev = STATE ? evaluate(r, STATE) : null;
  const plan = isPlan(r);
  const src = srcUrl(r.출처URL);
  const ti = trustInfo(r.신뢰도, r._auto);
  const amt = amountOf(r);
  const who = [r.대상 || r.대상조건, r.자녀순위조건 && `몇째: ${r.자녀순위조건}`, r.연령구간 && `나이: ${r.연령구간}`, r.지급방식 && `지급: ${r.지급방식}`].filter(Boolean);
  const memo = (r.메모 || '').trim(), lk = linkOf(r);
  const prep = memo.split(/(?<=[.。])\s+/).filter(x => /(준비물|구비서류|구비\s*[:：]\s*\S|지참|신분증|통장 ?사본)/.test(x)).join(' ');
  let dlHtml = '';
  if (dl && c.hasBirth) {
    const pre = dl.unborn ? '태어나면 ' : '';
    dlHtml = `<div class="dlbox">${badge(dl)}<span>${dl.cls === 'over' ? `${dl.date}까지였어요 · ${esc(dl.txt)}` : `${pre}${dl.date}까지 ${dl.verb}`}</span></div>
      <p class="sm" style="margin-top:6px">${dl.unborn ? '출산 예정일' : '출생일'} ${esc(fmt(c.birth))} 기준으로 계산했어요.</p>`;
  }
  const cmp = ev ? `<div class="dsec cmp ${ev.st}"><h3>내 조건과 비교</h3>
      <div class="cmp-head ${ev.st}">${ev.st === 'ok' ? '✓' : ev.st === 'no' ? '✕' : '?'} ${STATUS[ev.st]}</div>
      <ul class="cmp-l">${ev.checks.map(k => `<li class="${k.st}"><span class="m">${cmark(k.st)}</span><span><b>${esc(k.k)}</b> ${esc(k.txt)}</span></li>`).join('')}</ul>
      ${ev.excl.length ? `<h3 style="margin-top:12px">이런 경우는 받지 못하거나 덜 받아요</h3><ul class="excl">${ev.excl.map(x => `<li>${esc(plain(x))}</li>`).join('')}</ul>` : ''}
      <p class="sm" style="margin-top:8px">내 답: <a href="#/me">내 정보</a>에서 바꿀 수 있어요.</p></div>` : '';
  const sib = [...D.national, ...ALLLOCAL].filter(x => x !== r && x.혜택명 === r.혜택명 && (x.구군 || '') === (r.구군 || ''));
  const oldHtml = sib.length ? `<details class="oldv"><summary>예전 기준 보기 (${sib.length})</summary>${sib.map(x => `<a href="#/detail/${x._id}"><b>${nowRow(x) ? '지금도 적용돼요' : (x.적용출생일_끝 && d(x.적용출생일_끝) < TODAY ? '지난 기준' : '앞으로 적용될 기준')}</b>${esc(x.버전 || '기본')} · ${esc(x.금액_헤드라인 || amountOf(x))}</a>`).join('')}</details>` : '';
  const fut = isFuture(r) ? futureDetail(r, c) : '';
  const oldNote = !nowRow(r) && r.적용출생일_끝 && d(r.적용출생일_끝) < TODAY ? '<div class="notice" style="margin:10px 16px 0">이 기준은 지금은 쓰지 않는 <b>예전 기준</b>이에요.</div>' : '';
  return `<section class="screen">${topBar(nameOf(r))}
    ${oldNote}<div class="d-head"><div class="d-scope"><span class="sc">${esc(scopeOf(r))}</span>${r.버전 ? `<span>${esc(r.버전)}</span>` : ''}${fut ? `<span class="fbadge ${stageBadge(r).c}">${stageBadge(r).t}</span>` : plan ? '<span class="lab plan">발표안 · 확정 전</span>' : ''}</div>
      <h1 class="d-name" tabindex="-1">${esc(nameOf(r))}</h1></div>
    <div class="d-amt ${plan ? 'plan' : ''}"><div class="k">${typeOf(r) ? typeChip(r) + ' ' : ''}${typeOf(r) && !['현금', '바우처·포인트'].includes(typeOf(r)) ? '받는 것' : '받을 수 있는 금액'}</div>${r.금액_헤드라인 || wageRule(r) ? amtBlock(r).replace('class="amt-h"', 'class="amt-h big"') : `<div class="v ${amt.length > 40 ? 'long' : ''}">${esc(plain(amt))}</div>`}
      ${r.금액 && (r.금액_헤드라인 || wageRule(r)) ? `<details class="amt-more"><summary>자세히 보기 (원문)</summary><p>${esc(plain(r.금액))}</p></details>` : ''}
      ${plan ? '<p class="sm" style="margin-top:8px;font-size:14px;color:var(--sub)">발표된 안이에요. 확정되기 전이라 달라질 수 있어요.</p>' : ''}</div>
    ${fut}
    <button class="askjump" type="button" data-scroll="s-ask"><span class="ic">💬</span><span><b>궁금한 게 있나요? AI에게 물어보기</b><small>무료 · 우리 아이 상황을 적으면 ChatGPT·Claude가 답해요</small></span><span class="go">›</span></button>
    ${fut ? cmp.replace(/(<div class="cmp-head[^>]*>)([^<]*)(<\/div>)/, (m, a, t, z) => a + t + ' (확정되면)' + z) : cmp}
    ${askHtml(r)}
    ${wageSection(r)}
    ${incSection(r)}
    <div class="dsec"><h3>누가 받나요?</h3>${who.length ? who.map(x => `<p>${esc(plain(x))}</p>`).join('') : '<p>대상은 담당 기관에 확인해 주세요.</p>'}</div>
    <div class="dsec"><h3>신청기한</h3><p>${esc(r.신청기한 || '정해진 기한이 따로 적혀 있지 않아요. 담당 기관에 확인해 주세요.')}</p>${dlHtml}</div>
    <div class="dsec"><h3>어떻게·어디서 받나요?</h3>${typeOf(r) ? `${r.받는것 ? `<p><b>받는 것</b> ${esc(r.받는것)}</p>` : ''}<p class="sm">${esc(TINFO[typeOf(r)].how)}</p>` : ''}${[r.지급방식, r.일정_지급방식].filter((x, i, a) => x && a.indexOf(x) === i).map(x => `<p><b>받는 방식</b> ${esc(x)}</p>`).join('')}<p><b>신청처</b> ${esc(r.신청처 || '담당 기관')}</p></div>
    ${prep && lk ? `<div class="dsec"><h3>준비물</h3><p>${esc(prep)}</p></div>` : ''}
    ${memo ? `<div class="dsec memo"><h3>참고</h3><p>${esc(plain(memo))}</p>${hasPlain(memo) ? '<p class="sm">‘소득이 높은 쪽 N%’는 전체 가구를 소득 순으로 줄 세웠을 때 소득이 많은 쪽 N%라는 뜻이에요.</p>' : ''}</div>` : ''}${lk ? '' : applyHow(r)}
    ${oldHtml}
    <div class="trustbox"><div>${trustLabel(r.신뢰도, r._auto)} <span>${esc((r.확인일 || '').replace(/-/g, '.'))} 확인</span></div>
      <div style="margin-top:6px">${esc(ti.why)}</div>
      ${src ? `<a class="src" href="${esc(src.url)}" target="_blank" rel="noopener">출처 보기 · ${esc(src.host)} ›</a>` : ''}
      <div style="margin-top:4px">돈워리 베이비해피는 민간 서비스예요. 신청 전에 꼭 담당 기관에서 확인해 주세요.</div></div>
    <div class="spacer"></div>
    <div class="dcta">${fut ? '' : applyRow(r)}${lk && !fut ? `<a class="btn" href="${esc(lk.u)}" target="_blank" rel="noopener">신청하러 가기</a>
      <div class="btn-note">${esc(lkHost(lk.u))}에서 새 탭으로 열려요 · ${esc(lk.k)} · ${esc((lk.d || '').replace(/-/g, '.'))} 확인</div>${OS ? appsHtml(r) : ''}` : ''}</div>
  </section>`;
}

/* ---------- 내 신청 (신청 기록 · 일정 계산) ---------- */
const AKEY = 'aihyetaek.apps.v1', NKEY = 'aihyetaek.notify.v1';
const aid = r => [r.혜택ID || '', r.구군 || '', r.혜택명, r.버전 || '', r.적용출생일_시작 || ''].join('|');
const RID = {}; const indexRid = () => [...D.national, ...ALLLOCAL].forEach(r => RID[aid(r)] = r); indexRid();
const jload = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } };
let APPS = jload(AKEY, []); if (!Array.isArray(APPS)) APPS = [];
// v5: 새 칸(청구일·첫 입금일·customPeriod)을 옛 기록에도 안전하게 채워요
APPS = APPS.filter(x => x && typeof x === 'object' && x.id && /^\d{4}-\d{2}-\d{2}$/.test(x.appliedAt || '')).map(x => {
  const cp = {}; if (x.customPeriod && typeof x.customPeriod === 'object') ['result', 'first', 'cycle', 'end'].forEach(k => { const c = x.customPeriod[k]; if (c && +c.n > 0 && ['일', '주', '개월', '영업일'].includes(c.unit)) cp[k] = { n: Math.min(999, Math.floor(+c.n)), unit: c.unit }; });
  const ok = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T00:00:00')) ? v : '';
  return Object.assign(x, { claimDate: ok(x.claimDate), resultDate: ok(x.resultDate), firstPayDate: ok(x.firstPayDate), customPeriod: cp, payments: Array.isArray(x.payments) ? x.payments : [] });
});
let NOTI = jload(NKEY, {}); if (!NOTI || typeof NOTI !== 'object') NOTI = {};
const saveApps = () => { try { localStorage.setItem(AKEY, JSON.stringify(APPS)); } catch (e) {} };
const saveNoti = () => { try { localStorage.setItem(NKEY, JSON.stringify(NOTI)); } catch (e) {} };
const appOf = r => APPS.find(a => a.id === aid(r));
const ASTAT = [['applied', '신청함'], ['waiting', '결과 기다리는 중'], ['selected', '선정됐어요'], ['paying', '지급 중'], ['done', '끝났어요'], ['rejected', '안 됐어요']];
const astatTxt = k => (ASTAT.find(x => x[0] === k) || [0, '신청함'])[1];
const ASK = '기관 안내를 확인해요';
const fld = (r, k) => (r[k] || '').replace(/\s*\[확인[^\]]*\]/g, '').trim();
const flag = (r, k) => /\[확인/.test(r[k] || '') ? ' <span class="lab n">확인 필요</span>' : '';

function addDays(dt, n) { const x = new Date(dt); x.setDate(x.getDate() + n); return x; }
function addMonths(dt, n, day) { // 달만 옮기고 날짜는 그 달 말일을 넘지 않게
  const y = dt.getFullYear(), m = dt.getMonth() + n, dd = day || dt.getDate();
  const last = new Date(y, m + 1, 0).getDate(); return new Date(y, m, Math.min(dd, last));
}
const midx = dt => dt.getFullYear() * 12 + dt.getMonth();
const fromIdx = (i, day) => new Date(Math.floor(i / 12), i % 12, day || 1);
const ymTxt = i => `${Math.floor(i / 12)}.${p2(i % 12 + 1)}월`;

/* ---------- 날짜 직접 넣기 · 규칙 읽기 (v5) ---------- */
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const fmtW = dt => `${fmt(dt)}(${WD[dt.getDay()]})`;
// 영업일 계산용 공휴일 표 2026~2028 (참고용 · 임시공휴일은 빠져 있어요)
const HOLI = new Set(('2026-01-01 2026-02-16 2026-02-17 2026-02-18 2026-03-01 2026-03-02 2026-05-05 2026-05-24 2026-05-25 2026-06-03 2026-08-15 2026-08-17 2026-09-24 2026-09-25 2026-09-26 2026-10-03 2026-10-05 2026-10-09 2026-12-25 ' +
  '2027-01-01 2027-02-06 2027-02-07 2027-02-08 2027-02-09 2027-03-01 2027-05-05 2027-05-13 2027-08-15 2027-08-16 2027-09-14 2027-09-15 2027-09-16 2027-10-03 2027-10-04 2027-10-09 2027-10-11 2027-12-25 2027-12-27 ' +
  '2028-01-01 2028-01-25 2028-01-26 2028-01-27 2028-03-01 2028-04-12 2028-05-02 2028-05-05 2028-06-06 2028-08-15 2028-10-02 2028-10-03 2028-10-04 2028-10-05 2028-10-09 2028-12-25').split(' '));
const offDay = dt => dt.getDay() === 0 || dt.getDay() === 6 || HOLI.has(iso(dt));
function addBiz(dt, n) { let x = new Date(dt), k = 0; while (k < n) { x = addDays(x, 1); if (!offDay(x)) k++; } return x; }
function addUnit(dt, n, unit) { return unit === '영업일' ? addBiz(dt, n) : unit === '주' ? addDays(dt, 7 * n) : unit === '개월' ? addMonths(dt, n) : addDays(dt, n); }
// "청구 후 N일", "결정 후 N영업일", "신청 후 N주" 같은 문장 읽기
const ANCH = /(청구|결정|선정|승인|통보|통지|신청|접수|증빙\s*제출|서류\s*제출|제출)\s*(?:일)?\s*(?:한)?\s*(?:후|뒤|부터|로부터)?\s*(\d+)(?:\s*[~\-]\s*(\d+))?\s*(영업일|일|주|개월)/;
function anchorRule(t) {
  const m = (t || '').match(ANCH); if (!m) return null;
  const w = m[1].replace(/\s/g, '');
  return { kind: /청구|제출/.test(w) ? 'claim' : /결정|선정|승인|통보|통지/.test(w) ? 'decision' : 'apply', lo: +m[2], hi: m[3] ? +m[3] : null, unit: m[4] };
}
const UNITS = ['일', '주', '개월', '영업일'];
const cpOf = (a, step) => { const c = a.customPeriod && a.customPeriod[step]; return c && c.n > 0 && UNITS.includes(c.unit) ? c : null; };
const noNum = t => !/\d/.test(t || '');
const CP_EXEMPT = /소급|별도 신청|사용$/;
const BASIS = { rule: '<span class="lab b">규칙으로 계산</span>', mine: '<span class="lab g">내가 넣은 날짜로 계산</span>', ask: `<span class="lab n">기관 안내를 확인해요</span>` };
const basisTag = b => BASIS[b] || '';
const validIso = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2018-01-01' && v <= '2035-12-31' && !isNaN(new Date(v + 'T00:00:00'));

// 결과 예상일 (일정_처리기간)
function resultCalc(a, r) {
  const t = fld(r, '일정_처리기간'), ap = d(a.appliedAt), claim = a.claimDate ? d(a.claimDate) : null;
  const mk = (date, lo, basis, extra) => Object.assign({ date, lo, basis, raw: t, txt: date ? (lo ? `예상 ${fmtW(lo)} ~ ${fmtW(date)} 사이` : `예상 ${fmtW(date)}까지`) : null }, extra);
  const cp0 = cpOf(a, 'result');
  if (cp0) return mk(addUnit(claim || ap, cp0.n, cp0.unit), null, 'mine', { cp: cp0, cpOk: true, baseTxt: claim ? '청구일' : '신청일' });
  if (/즉시/.test(t)) return mk(ap, null, 'rule', { txt: `신청한 날 바로(${fmtW(ap)})` });
  const ru = anchorRule(t);
  if (ru) {
    const base = ru.kind === 'claim' ? claim : ap;
    if (!base) return mk(null, null, 'ask', { need: '청구일(서류 낸 날)' });
    return mk(addUnit(base, ru.hi || ru.lo, ru.unit), ru.hi ? addUnit(base, ru.lo, ru.unit) : null, ru.kind === 'claim' ? 'mine' : 'rule');
  }
  const u = { 일: n => addDays(ap, n), 주: n => addDays(ap, 7 * n), 개월: n => addMonths(ap, n) };
  let m = t.match(/(\d+)\s*[~\-]\s*(\d+)\s*(개월|일|주)/);
  if (m) return mk(u[m[3]](+m[2]), u[m[3]](+m[1]), 'rule');
  m = t.match(/(\d+)\s*(개월|일|주)/);
  if (m) return mk(u[m[2]](+m[1]), null, 'rule');
  if (/다음\s*달/.test(t)) { const n = addMonths(ap, 1, 1); return { date: null, txt: `신청 다음 달(${n.getFullYear()}.${p2(n.getMonth() + 1)}월) 중`, raw: t, basis: 'rule' }; }
  const cp = cpOf(a, 'result'), cpOk = !t || noNum(t);
  if (cp && cpOk) return mk(addUnit(claim || ap, cp.n, cp.unit), null, 'mine', { cp, cpOk, baseTxt: claim ? '청구일' : '신청일' });
  return { date: null, txt: null, raw: t, basis: 'ask', cpOk };
}
// 첫 지급 예상일 (일정_첫지급)
function firstRule(a, t, ap, claim, resDate, resMine) {
  let m;
  const dec = resMine ? 'mine' : 'rule';
  if ((m = t.match(/신청\s*월\s*(\d+)\s*일/))) return { date: new Date(ap.getFullYear(), ap.getMonth(), Math.min(+m[1], new Date(ap.getFullYear(), ap.getMonth() + 1, 0).getDate())), raw: t, basis: 'rule' };
  if ((m = t.match(/다음\s*달\s*(\d+)\s*일/))) {
    const byDecision = /(결정|선정|승인)/.test(t.split(/다음\s*달/)[0]);
    const base = byDecision ? resDate : ap;
    if (!base) return { date: null, raw: t, need: '결과 통보일', basis: 'ask' };
    return { date: addMonths(base, 1, +m[1]), raw: t, basis: byDecision ? dec : 'rule' };
  }
  const ru = anchorRule(t);
  if (ru) {
    const n = ru.hi || ru.lo;
    if (ru.kind === 'claim') return claim ? { date: addUnit(claim, n, ru.unit), raw: t, basis: 'mine', until: true } : { date: null, raw: t, need: '청구일(서류 낸 날)', basis: 'ask' };
    if (ru.kind === 'decision') return resDate ? { date: addUnit(resDate, n, ru.unit), raw: t, basis: dec, until: true } : { date: null, raw: t, need: '결과 통보일', basis: 'ask' };
    return { date: addUnit(ap, n, ru.unit), raw: t, basis: 'rule', until: true };
  }
  if ((m = t.match(/신청\s*월분?\s*부터.*매월\s*(\d+)\s*일/))) { let x = new Date(ap.getFullYear(), ap.getMonth(), +m[1]); if (x < ap) x = addMonths(x, 1, +m[1]); return { date: x, raw: t, basis: 'rule' }; }
  if ((m = t.match(/(결정|선정|승인)\s*다음\s*날/))) { if (!resDate) return { date: null, raw: t, need: '결과 통보일', basis: 'ask' }; return { date: addDays(resDate, 1), raw: t, basis: dec }; }
  return { date: null, raw: t, basis: 'ask' };
}
function firstCalc(a, r, resDate, resMine) {
  const t = fld(r, '일정_첫지급'), ap = d(a.appliedAt), claim = a.claimDate ? d(a.claimDate) : null;
  if (a.firstPayDate) return { date: d(a.firstPayDate), raw: t, basis: 'mine', user: true };
  const f = t ? firstRule(a, t, ap, claim, resDate, resMine) : null;
  if (f && (f.date || f.need)) return f;
  const cp = cpOf(a, 'first'), cpOk = (!t || noNum(t)) && !CP_EXEMPT.test(t);
  if (cp && cpOk) { const base = resDate || claim || ap; return { date: addUnit(base, cp.n, cp.unit), raw: t, basis: 'mine', cp, cpOk, baseTxt: resDate ? (resMine ? '결과 통보일' : '예상 결과일') : claim ? '청구일' : '신청일' }; }
  return Object.assign(f || { date: null, raw: '', basis: 'ask' }, { cpOk });
}
// 지급 끝 (일정_지급끝) — 아이 출생일 기준
function endCalc(r, birth, a, first) {
  const t = fld(r, '일정_지급끝'), cpOk = !t || noNum(t);
  const cp = cpOk && cpOf(a, 'end');
  if (cp) {
    if (!first || !first.date) return { date: null, raw: t, needFirst: true, cpOk };
    const e = addUnit(first.date, cp.n, cp.unit); return { date: e, txt: `예상 ${fmtW(e)}까지`, raw: t, basis: 'mine', cp, cpOk };
  }
  if (!t) return { date: null, raw: '', cpOk: true, basis: 'ask' };
  const need = { date: null, raw: t, needBirth: true };
  let m;
  const R = o => Object.assign(o, { basis: 'rule' });
  if ((m = t.match(/생후\s*(\d+)\s*개월/))) { if (!birth) return need; const i = midx(birth) + +m[1]; return R({ idx: i, txt: `${ymTxt(i)}분까지`, raw: t }); }
  if ((m = t.match(/만\s*(\d+)\s*세\s*생일\s*전\s*달/))) { if (!birth) return need; const i = midx(birth) + 12 * +m[1] - 1; return R({ idx: i, txt: `${ymTxt(i)}분까지`, raw: t }); }
  if ((m = t.match(/(\d+)\s*세\s*출생월/))) { if (!birth) return need; const i = midx(birth) + 12 * +m[1]; return R({ idx: i, txt: `${ymTxt(i)}까지`, raw: t }); }
  if ((m = t.match(/만\s*(\d+)\s*세\s*되기\s*전\s*날/))) { if (!birth) return need; const e = addDays(addYears(birth, +m[1]), -1); return R({ date: e, txt: `${fmt(e)}까지`, raw: t }); }
  if ((m = t.match(/사용기한\s*출생일\S*\s*(\d+)\s*개월/))) { if (!birth) return need; const e = addMonths(birth, +m[1]); return R({ date: e, txt: `${fmt(e)}까지 사용`, raw: t }); }
  if ((m = t.match(/출생일\S*\s*(\d+)\s*년/))) { if (!birth) return need; const e = addYears(birth, +m[1]); return R({ date: e, txt: `${fmt(e)}까지 사용`, raw: t }); }
  return { date: null, txt: null, raw: t, cpOk, basis: 'ask' };
}
// 지급 간격 읽기 (개월/주/일)
function cycleOf(mode, a) {
  if (/분기/.test(mode)) return { n: 3, unit: '개월', basis: 'rule' };
  if (/매월|월\s*1\s*회|월\s*\d|월\s*단위/.test(mode)) return { n: 1, unit: '개월', basis: 'rule' };
  const cp = cpOf(a, 'cycle'); return cp && cp.unit !== '영업일' ? Object.assign({}, cp, { basis: 'mine' }) : null;
}
// 예상 지급 목록 [{key,label,date|null}]
function paymentsCalc(a, r, first, end, birth) {
  const mode = fld(r, '일정_지급방식');
  const ap = d(a.appliedAt); let m, list = [], more = false;
  const one = () => first && first.user ? [{ key: iso(first.date), label: fmt(first.date), date: first.date }] : [];
  if (!mode) return { mode: '', list: one(), more: false, basis: first && first.user ? 'mine' : 'ask' };
  const fb = first && first.user ? 'mine' : 'rule';
  const mm = mode.match(/분할\s*(\d+)\s*회/) || mode.match(/분기별\s*(\d+)\s*회/);
  if (mm) {
    const n = +mm[1];
    if (/분할/.test(mode) && /매년/.test(mode) && /출생월/.test(mode)) {
      if (!birth) return { mode, list: [], need: '출생일' };
      for (let k = 0; k < n; k++) {
        if (k === 0 && first && first.date) list.push({ key: iso(first.date), label: fmt(first.date), date: first.date });
        else { const x = addYears(birth, k); list.push({ key: `${x.getFullYear()}-${p2(x.getMonth() + 1)}`, label: `${x.getFullYear()}.${p2(x.getMonth() + 1)}월`, date: new Date(x.getFullYear(), x.getMonth(), 1), month: true }); }
      }
      return { mode, list, n, basis: 'rule' };
    }
    const cy = cycleOf(mode, a);
    if (cy && first && first.date) {
      for (let k = 0; k < n; k++) { const x = cy.unit === '개월' ? addMonths(first.date, k * cy.n) : addUnit(first.date, k * cy.n, cy.unit); list.push({ key: iso(x), label: fmt(x), date: x }); }
      return { mode, list, n, cycle: cy, basis: cy.basis === 'mine' ? 'mine' : fb };
    }
    for (let k = 1; k <= n; k++) list.push({ key: 'seq-' + k, label: `${k}회차`, date: k === 1 && first && first.date ? first.date : null });
    return { mode, list, n, cycleAsk: !cy, cpOk: !cy, basis: first && first.date ? fb : 'ask' };
  }
  if (/매월|월\s*1\s*회/.test(mode)) {
    const dm = mode.match(/(\d+)\s*일/); let start = null;
    if (first && first.date) start = first.date;
    else if (dm) { start = new Date(ap.getFullYear(), ap.getMonth(), +dm[1]); if (start < ap) start = addMonths(start, 1, +dm[1]); }
    if (!start) return { mode, list: one(), monthly: true, basis: 'ask' };
    const day = first && first.user ? start.getDate() : dm ? +dm[1] : start.getDate();
    const byIdx = end && end.idx != null, byCp = end && end.cp && end.date;
    const cap = byIdx || byCp ? 36 : 6;
    for (let k = 0; k < cap; k++) {
      const x = addMonths(start, k, day);
      if (byIdx && midx(x) > end.idx) break;
      if (byCp && x > end.date) break;
      list.push({ key: iso(x), label: fmt(x), date: x });
      if (k === cap - 1 && !(byIdx || byCp)) more = true;
    }
    return { mode, list, more, monthly: true, day, basis: first && first.user ? 'mine' : 'rule' };
  }
  if (/일시금/.test(mode)) return { mode, list: [{ key: first && first.date ? iso(first.date) : 'seq-1', label: first && first.date ? fmt(first.date) : '1회', date: first ? first.date : null }], basis: first && first.date ? fb : 'ask' };
  return { mode, list: one(), basis: first && first.user ? 'mine' : 'ask' };
}
function schedule(a, r) {
  const birth = STATE ? birthOf(STATE) : null;
  const res = resultCalc(a, r);
  const resDate = a.resultDate ? d(a.resultDate) : res && res.date;
  const first = firstCalc(a, r, resDate, !!a.resultDate), end = endCalc(r, birth, a, first);
  const pay = paymentsCalc(a, r, first, end, birth);
  return { res, resDate, first, end, pay, birth };
}
const recv = (a, key) => (a.payments || []).some(p => p.date === key && p.received);
const dtOf = x => x && x.date ? x.date : null;
// 앞으로 올 일정 중 가장 빠른 것
function nextEvent(a) {
  const r = RID[a.id]; if (!r || ['done', 'rejected'].includes(a.status)) return null;
  const s = schedule(a, r), ev = [];
  if (!a.resultDate && s.res && s.res.date && s.res.date >= TODAY && ['applied', 'waiting'].includes(a.status)) ev.push({ date: s.res.date, txt: `${nameOf(r)} 결과 예상 ${fmt(s.res.date)}` });
  s.pay.list.forEach(p => { if (p.date && !p.month && p.date >= TODAY && !recv(a, p.key)) ev.push({ date: p.date, txt: `${nameOf(r)} 지급 예상 ${fmt(p.date)}` }); });
  ev.sort((x, y) => x.date - y.date); return ev[0] || null;
}
function nextAppSummary() {
  if (!APPS.length) return '';
  const evs = APPS.map(nextEvent).filter(Boolean).sort((x, y) => x.date - y.date);
  return `<a class="next" href="#/apps"><span class="tx"><b>내 신청 ${APPS.length}건</b>${evs.length ? `다음 일정: ${esc(evs[0].txt)}` : '다음 일정은 기관 안내를 확인해요'}</span>${CHEV}</a>`;
}

const METHODS = ['온라인', '방문'];
function tlItem(cls, title, dateHtml, sub) {
  return `<li class="at-i ${cls}"><div class="at-t">${title}</div>${dateHtml ? `<div class="at-d">${dateHtml}</div>` : ''}${sub ? `<div class="at-s">${sub}</div>` : ''}</li>`;
}
const cpTxt = c => `${c.n}${c.unit}`;
function cpForm(a, step, label, cur, noBiz, fold) {
  const id = esc(a.id), us = noBiz ? UNITS.filter(u => u !== '영업일') : UNITS;
  const o = fold ? `<details class="cpf" ${cur ? 'open' : ''}><summary>기관이 다르게 알려 줬다면 기간 직접 넣기</summary>` : '', c = fold ? '</details>' : '';
  return `${o}<div class="cp"><b>${label}</b>${cur ? ` · 지금 <b>${cpTxt(cur)}</b> 넣음` : ''}<div class="cp-row"><input type="number" inputmode="numeric" min="1" max="999" data-cpn aria-label="${label} 숫자" value="${cur ? cur.n : ''}"><select data-cpu aria-label="단위">${us.map(u => `<option ${cur && cur.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select><span>후</span><button class="btn sm" data-act="cpsave" data-id="${id}" data-step="${step}">계산</button>${cur ? `<button class="linkbtn" data-act="cpclear" data-id="${id}" data-step="${step}">지우기</button>` : ''}</div></div>${c}`;
}
function appCard(a) {
  const r = RID[a.id];
  const nm = r ? nameOf(r) : a.혜택명, sc = r ? scopeOf(r) : (a.구군 || '전국 공통');
  if (!r) return `<div class="card ap"><div class="scope">${esc(sc)}</div><div class="name">${esc(nm)}</div><p class="meta">신청일 ${esc(fmt(d(a.appliedAt)))} · 이 혜택 정보를 지금 자료에서 찾지 못했어요.</p>${appDel(a)}</div>`;
  const s = schedule(a, r), q = x => esc(x), st = a.status;
  const doneRes = ['selected', 'paying', 'done'].includes(st) || !!a.resultDate, rej = st === 'rejected';
  const anyRecv = (a.payments || []).some(p => p.received);
  // 1 신청함
  let h = '';
  h += tlItem('done', '신청함', `<b>${fmtW(d(a.appliedAt))}</b>`, `${q(a.method || '신청 방법 미입력')}${a.memo ? ` · ${q(a.memo)}` : ''}${a.claimDate ? `<br>청구일(서류 낸 날) <b>${fmtW(d(a.claimDate))}</b>` : ''}`);
  // 2 결과
  let rd, rs;
  const resHow = fld(r, '일정_결과안내');
  if (a.resultDate) { rd = `<b>${fmtW(d(a.resultDate))}</b> 결과 나옴 ${basisTag('mine')}`; rs = rej ? '선정되지 않았어요' : ''; }
  else if (s.res && s.res.txt) { rd = `<b>${s.res.txt}</b> ${basisTag(s.res.basis)}`; rs = s.res.cp ? `내가 넣은 기간: ${s.res.baseTxt} 후 ${cpTxt(s.res.cp)}` : `처리기간: ${q(s.res.raw)}${flag(r, '일정_처리기간')}`; }
  else if (s.res && s.res.need) { rd = `<span class="mute">${s.res.need}을 아래에 넣으면 계산해요</span>`; rs = `처리기간: ${q(s.res.raw)}${flag(r, '일정_처리기간')}`; }
  else { rd = `<span class="mute">${ASK}</span>`; rs = s.res && s.res.raw ? `처리기간: ${q(s.res.raw)}${flag(r, '일정_처리기간')}` : ''; }
  if (resHow) rs += `${rs ? '<br>' : ''}결과 안내: ${q(resHow)}${flag(r, '일정_결과안내')}`;
  if (!a.resultDate && s.res) rs += cpForm(a, 'result', '기관이 알려 준 처리기간', s.res.cp, false, !s.res.cpOk);
  h += tlItem(doneRes || rej ? 'done' : 'now', rej ? '결과: 안 됐어요' : '결과 ' + (a.resultDate ? '' : '예상'), rd, rs);
  if (!rej) {
    // 3 첫 지급
    let fd, fs = '';
    const f = s.first, fraw = f && f.raw ? `기준: ${q(f.raw)}${flag(r, '일정_첫지급')}` : '';
    if (f && f.date) { fd = `<b>${f.user ? fmtW(f.date) + ' 입금' : (f.until ? `예상 ${fmtW(f.date)}까지` : `예상 ${fmtW(f.date)}`)}</b> ${basisTag(f.basis)}`; fs = f.cp ? `내가 넣은 기간: ${f.baseTxt} 후 ${cpTxt(f.cp)}` : fraw; }
    else if (f && f.need) { fd = `<span class="mute">${f.need}을 넣으면 계산해요</span>`; fs = fraw; }
    else { fd = `<span class="mute">${ASK}</span>`; fs = fraw; }
    if (f && f.cpOk && !f.user) fs += cpForm(a, 'first', '기관이 알려 준 지급 시점', f.cp);
    h += tlItem(anyRecv ? 'done' : '', '첫 지급 예상', fd, fs);
    // 4 지급 방식·주기
    const p = s.pay; let pd = '', ps = '';
    if (!p.mode) pd = `<span class="mute">${ASK}</span>`;
    else {
      pd = `<b>${q(p.mode)}</b>${flag(r, '일정_지급방식')}`;
      if (p.need) ps = `${p.need}을 알려 주시면 지급 날짜를 계산해요. <a href="#/edit/birth">출생일 알려 주기</a>`;
      else if (p.monthly) {
        const nx = p.list.find(x => x.date && x.date >= TODAY && !recv(a, x.key));
        ps = nx ? `다음 지급 예상 <b>${fmtW(nx.date)}</b> ${basisTag(p.basis)}` : p.list.length ? '예상 지급일이 모두 지났어요' : `${ASK}`;
        if (p.list.length > 1 && p.basis === 'mine') ps += `<br>첫 입금일 날짜로 이어서 계산했어요`;
      } else if (p.n) {
        ps = `${p.n}회로 나눠 받아요 · 받은 ${p.list.filter(x => recv(a, x.key)).length}/${p.n}회`;
        if (p.cycle) ps += ` · ${p.cycle.n}${p.cycle.unit} 간격 ${basisTag(p.basis)}`;
        else if (p.cycleAsk) ps += `<br><span class="mute">${ASK}</span>` + cpForm(a, 'cycle', '기관이 알려 준 지급 간격', cpOf(a, 'cycle'), true);
        if (p.cycle && p.cycle.basis === 'mine') ps += cpForm(a, 'cycle', '기관이 알려 준 지급 간격', cpOf(a, 'cycle'), true);
      }
    }
    h += tlItem('', '지급 방식·주기', pd, ps);
    // 5 지급 끝
    let ed, es = '';
    const en = s.end, eraw = en && en.raw ? `기준: ${q(en.raw)}${flag(r, '일정_지급끝')}` : '';
    if (en && en.txt) { ed = `<b>${en.txt}</b> ${basisTag(en.basis)}`; es = en.cp ? `내가 넣은 기간: 첫 입금 후 ${cpTxt(en.cp)}` : eraw; if (s.pay.monthly && s.pay.list.length) { const left = s.pay.list.filter(x => !recv(a, x.key) && x.date >= TODAY).length; es += `<br>앞으로 받을 예상 <b>${left}회</b>${left && s.pay.list.length ? ` (남은 ${left}개월)` : ''}`; } }
    else if (en && en.needBirth) { ed = `<span class="mute">출생일을 알면 계산해요</span>`; es = `${eraw} · <a href="#/edit/birth">출생일 알려 주기</a>`; }
    else if (en && en.needFirst) { ed = `<span class="mute">첫 입금일을 넣으면 계산해요</span>`; es = eraw; }
    else { ed = `<span class="mute">${ASK}</span>`; es = eraw; }
    if (en && en.cpOk) es += cpForm(a, 'end', '기관이 알려 준 지급 기간(첫 입금 후)', en.cp);
    h += tlItem(st === 'done' ? 'done' : '', '지급 끝', ed, es);
  }
  const chips = `<div class="chips ap-chips" role="group" aria-label="진행 상태">${ASTAT.map(([k, t]) => `<button class="chip" data-act="astat" data-id="${q(a.id)}" data-v="${k}" aria-pressed="${st === k}">${t}</button>`).join('')}</div>`;
  const payList = !rej && s.pay.list.length ? `<details class="ap-pay" ${anyRecv || s.pay.list.length <= 4 ? 'open' : ''}><summary>예상 지급 ${s.pay.list.length}건${s.pay.more ? ' (앞으로 6개월만 보여요)' : ''} · 받은 건 체크</summary>
    ${s.pay.list.map(x => `<label class="ck"><input type="checkbox" data-act="apay" data-id="${q(a.id)}" data-key="${q(x.key)}" ${recv(a, x.key) ? 'checked' : ''}><span>${x.label}${x.month ? ' <i>(월만 알아요)</i>' : ''}</span><em>${x.date && !x.month && x.date < TODAY && !recv(a, x.key) ? '받았는지 확인해요' : ''}</em></label>`).join('')}
    ${s.pay.more ? `<p class="sm">이후 지급일은 ${ASK}.</p>` : ''}</details>` : '';
  const dIn = (f, label, hint) => `<div class="ap-df"><label>${label}<input type="date" data-act="${f === 'resultDate' ? 'ares' : 'adate'}" data-field="${f}" data-id="${q(a.id)}" value="${q(a[f] || '')}" min="${q(f === 'resultDate' ? a.appliedAt : '2018-01-01')}" max="2035-12-31"></label>${a[f] ? `<button class="linkbtn" data-act="aclear" data-field="${f}" data-id="${q(a.id)}">지우기</button>` : ''}${hint ? `<span class="sm">${hint}</span>` : ''}</div>`;
  const resIn = `<div class="ap-own"><h4>날짜 직접 넣기</h4><p class="sm">자동으로 계산하기 어려운 날짜는 직접 넣어 주세요. 넣은 날짜로 예상일을 다시 계산해요. 비워 둬도 돼요.</p>
    ${dIn('claimDate', '청구일(또는 서류 낸 날)', '“청구 후 며칠” 같은 기준일이에요')}
    ${dIn('resultDate', '결과 통보일(결정일)')}
    ${dIn('firstPayDate', '첫 입금일', '매월·분할이면 이 날짜로 나머지 지급일을 계산해요')}</div>`;
  return `<div class="card ap" data-id="${q(a.id)}">
    <div class="row"><div style="min-width:0"><div class="scope">${q(sc)}</div><a class="name" style="display:block;color:var(--ink);text-decoration:none" href="#/detail/${r._id}">${q(nm)}</a></div><span class="lab ${st === 'rejected' ? 'n' : st === 'paying' || st === 'selected' ? 'g' : 'b'}">${astatTxt(st)}</span></div>
    ${chips}
    <ol class="at">${h}</ol>
    ${resIn}${payList}
    ${appDel(a)}</div>`;
}
const appDel = a => `<button class="linkbtn ap-del" data-act="adel" data-id="${esc(a.id)}">이 신청 기록 지우기</button>`;

function screenApps() {
  const list = APPS.slice().sort((x, y) => (y.appliedAt || '').localeCompare(x.appliedAt || ''));
  return `<section class="screen"><div class="brand"><i></i>내 신청</div>
    <div class="pad"><h1 class="q" tabindex="-1" style="font-size:24px">내 신청 ${list.length ? list.length + '건' : ''}</h1>
    <p class="qs">신청한 혜택의 결과·지급 일정을 정리해 드려요. 날짜는 기관이 알려 준 처리기간으로 계산한 <b>예상</b>이에요. 이 기기에만 저장돼요.</p>
    ${list.length ? `<div class="list">${list.map(appCard).join('')}</div>`
      : empty('아직 신청한 혜택이 없어요', '혜택 상세 화면에서 “신청했어요”를 누르면 여기서 결과·지급 일정을 챙길 수 있어요.', '<a class="btn ghost sm" href="#/">결과 보기</a>')}
    <p class="about" style="margin-top:18px">모르는 날짜는 짐작하지 않고 “${ASK}”라고 적어요. 정확한 일정은 신청한 기관에서 확인해 주세요.</p></div></section>`;
}

/* 신청 기록 시트 · 알림 · 토스트 */
let toastT = null;
function toast(t) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.getElementById('app').appendChild(el); }
  el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600);
}
function closeSheet() { const s = document.getElementById('sheet'); if (s) s.remove(); }
function openSheet(id) {
  const r = RID[id]; if (!r) return; closeSheet();
  const el = document.createElement('div'); el.id = 'sheet'; el.className = 'sheet-bg';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="신청 기록하기"><div class="grab"></div>
    <h2>신청했어요</h2><p class="sm">${esc(nameOf(r))}</p>
    <label class="fl">신청일<input type="date" id="sh-date" value="${iso(TODAY)}" max="${iso(TODAY)}" min="2018-01-01"></label>
    <div class="fl">신청 방법<div class="chips" style="margin-top:6px">${METHODS.map((m, i) => `<button class="chip" data-meth="${m}" aria-pressed="${i === 0}">${m}</button>`).join('')}</div></div>
    <label class="fl">메모 (선택)<input type="text" id="sh-memo" maxlength="60" placeholder="예: 접수번호, 담당자 등"></label>
    <p class="msg err" id="sh-msg"></p>
    <button class="btn" id="sh-save">저장하기</button><button class="linkbtn" id="sh-cancel" style="display:block;margin:6px auto 0">취소</button></div>`;
  document.getElementById('app').appendChild(el);
  let meth = METHODS[0];
  el.querySelectorAll('[data-meth]').forEach(b => b.onclick = () => { meth = b.dataset.meth; el.querySelectorAll('[data-meth]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  el.onclick = e => { if (e.target === el) closeSheet(); };
  el.querySelector('#sh-cancel').onclick = closeSheet;
  el.querySelector('#sh-save').onclick = () => {
    const dv = el.querySelector('#sh-date').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dv) || isNaN(new Date(dv + 'T00:00:00'))) { el.querySelector('#sh-msg').textContent = '신청일을 골라 주세요.'; return; }
    const memo = el.querySelector('#sh-memo').value.trim();
    const rec = { id, 혜택명: nameOf(r), 구군: r.구군 || '', appliedAt: dv, method: meth, memo, status: 'applied', resultDate: '', payments: [] };
    const i = APPS.findIndex(a => a.id === id); if (i >= 0) APPS[i] = Object.assign(APPS[i], { appliedAt: dv, method: meth, memo }); else APPS.push(rec);
    saveApps(); closeSheet(); go('#/apps'); toast('신청을 기록했어요');
  };
  el.querySelector('#sh-date').focus();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

document.addEventListener('click', e => {
  const tf = e.target.closest('[data-tf]');
  if (tf) { TFILTER = tf.dataset.tf; render(); return; }
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === 'apply') openSheet(id);
  else if (a === 'ask') {
    const r = BY[id]; if (!r) return;
    const q = (document.getElementById('askq') || {}).value || '', text = askPrompt(r, q.trim());
    const url = (t.dataset.to === 'gpt' ? 'https://chatgpt.com/?q=' : 'https://claude.ai/new?q=') + encodeURIComponent(text);
    try { navigator.clipboard && navigator.clipboard.writeText(text); } catch (e2) {}
    window.open(url, '_blank', 'noopener');
  }
  else if (a === 'got') { e.preventDefault(); e.stopPropagation(); GOT[t.dataset.k] = iso(TODAY); saveGot(); CACHE = null; render(); toast('이미 받은 혜택으로 옮겼어요. 맨 아래 “이미 받은 혜택”에서 되돌릴 수 있어요'); }
  else if (a === 'os-y' || a === 'os-n') { DRAFT.onestop = a === 'os-y' ? 'y' : 'n'; STATE = Object.assign({}, DRAFT); CACHE = null; persist(); render(); toast(a === 'os-y' ? '출생신고 때 같이 신청한 혜택은 맨 아래 “이미 받은 혜택”으로 옮겼어요' : '알겠어요. 따로 신청할 혜택으로 보여 드릴게요'); }
  else if (a === 'ungot') { e.preventDefault(); e.stopPropagation(); GOT[t.dataset.k] = false; saveGot(); CACHE = null; render(); toast('목록에 다시 넣었어요'); }
  else if (a === 'notyet') toast('아직 안 했어요로 두고, 마감 목록에 계속 보여 드릴게요');
  else if (a === 'astat') { const x = APPS.find(z => z.id === id); if (x) { x.status = t.dataset.v; saveApps(); render(); } }
  else if (a === 'adel') { if (confirm('이 신청 기록을 지울까요? 지우면 되돌릴 수 없어요.')) { APPS = APPS.filter(z => z.id !== id); saveApps(); render(); } }
  else if (a === 'aclear') { const x = APPS.find(z => z.id === id); if (x && ['claimDate', 'resultDate', 'firstPayDate'].includes(t.dataset.field)) { x[t.dataset.field] = ''; saveApps(); render(); } }
  else if (a === 'cpsave') {
    const x = APPS.find(z => z.id === id), box = t.closest('.cp'); if (!x || !box) return;
    const n = Math.floor(+box.querySelector('[data-cpn]').value), u = box.querySelector('[data-cpu]').value;
    if (!(n > 0 && n <= 999)) { toast('1 이상의 숫자를 넣어 주세요'); return; }
    x.customPeriod = Object.assign({}, x.customPeriod, { [t.dataset.step]: { n, unit: u } }); saveApps(); render();
  } else if (a === 'cpclear') { const x = APPS.find(z => z.id === id); if (x && x.customPeriod) { delete x.customPeriod[t.dataset.step]; saveApps(); render(); } }
  else if (a === 'notify') { if (NOTI[id]) delete NOTI[id]; else NOTI[id] = true; saveNoti(); render(); }
});
document.addEventListener('change', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const x = APPS.find(z => z.id === t.dataset.id); if (!x) return;
  if (t.dataset.act === 'apay') {
    x.payments = (x.payments || []).filter(p => p.date !== t.dataset.key);
    if (t.checked) { x.payments.push({ date: t.dataset.key, received: true }); if (['applied', 'waiting', 'selected'].includes(x.status)) x.status = 'paying'; }
    saveApps(); render();
  } else if (t.dataset.act === 'adate') {
    const f = t.dataset.field; if (!['claimDate', 'firstPayDate'].includes(f)) return;
    x[f] = validIso(t.value) ? t.value : '';
    if (f === 'firstPayDate' && x[f] && ['applied', 'waiting', 'selected'].includes(x.status)) x.status = 'paying';
    saveApps(); render();
  } else if (t.dataset.act === 'ares') {
    x.resultDate = validIso(t.value) ? t.value : '';
    if (x.resultDate && ['applied', 'waiting'].includes(x.status) ) x.status = 'selected';
    saveApps(); render();
  }
});

/* ---------- v10: 큰 금액 + 칩 · 월급 연동 급여 계산 ---------- */
const MAN = 10000;
const moneyTxt = v => v % MAN === 0 ? (v / MAN).toLocaleString() + '만원' : v < 1e6 ? Math.round(v).toLocaleString() + '원' : '약 ' + Math.round(v / MAN).toLocaleString() + '만원';
const WAGE_IDS = ['PARENTAL_LEAVE', 'MATERNITY_LEAVE', 'PATERNITY_LEAVE', 'REDUCED_HOURS', 'FERT_LEAVE_PAY'];
/* 지금 쓰는 기준만 계산해요 (예전 기준은 null). 값은 data-pipeline 확인본과 고용노동부 자료 */
function wageRule(r) {
  const v = r.버전 || '', n = r.혜택명 || '';
  switch (r.혜택ID) {
    case 'PARENTAL_LEAVE':
      if (/6\+6 부모함께/.test(n)) return { k: '66', who: ['mom', 'dad'] };
      if (/배우자 임신 중/.test(n)) return { k: 'leave12', who: ['dad'] };
      if (/2025 개편/.test(n)) return { k: 'leave12', who: ['mom', 'dad'] };
      return null;
    case 'MATERNITY_LEAVE': return /^2026/.test(v) ? { k: 'mat', who: ['mom'] } : null;
    case 'PATERNITY_LEAVE': return /^2025-02-23/.test(v) ? { k: 'pat', who: ['dad'] } : null;
    case 'REDUCED_HOURS': return /^2026/.test(v) ? { k: 'red', who: ['mom', 'dad'] } : null;
    case 'FERT_LEAVE_PAY': return /^2026/.test(v) ? { k: 'fert', who: ['mom', 'dad'] } : null;
  }
  return null;
}
const WHO_TXT = { mom: '엄마', dad: '아빠' };
const salOf = (S, who) => { const v = who === 'mom' ? S.salM : S.salD; return v !== '' && v != null && v !== '?' && !isNaN(+v) && +v > 0 ? Math.round(+v * MAN) : 0; };
/* 고용보험 가입 여부: 내가 엄마/아빠 중 누구인지(role)로 본인·배우자 답을 나눠요. 모르면 '?' */
function insOf(S, who) {
  if (S.role !== 'mom' && S.role !== 'dad') return '?';
  const me = S.empMe, sp = S.empSp === 'none' ? 'n' : S.empSp, v = S.role === who ? me : sp;
  return v === 'y' || v === 'n' ? v : '?';
}
let RH_AFTER = 30;   // 근로시간 단축 후 주 근로시간 (화면에서만 바꿔 봐요, 저장 안 함)
const isSingleParent = S => Array.isArray(S.hh) && S.hh.includes('single_parent');
const BIZ_DAY_CAP = 84210;   // 배우자·난임 휴가급여 1일 상한 (고용노동부 2026.9.17 보도자료)
const MAT_CAP = 2200000;     // 출산전후휴가급여 30일 상한 2026 (고용노동부고시 제2026-67호)
/* 월급(원) → 기간별 지급액. seg: {lab, n(개월 수), pay(원), lump(합계로 표시)} */
function wageSegs(k, w, S) {
  const mk = (a, b, pay) => ({ lab: a === b ? `${a}개월` : `${a}~${b}개월`, n: b - a + 1, pay: Math.round(pay) });
  if (k === 'leave12') return [mk(1, 3, Math.min((isSingleParent(S) ? 300 : 250) * MAN, w)), mk(4, 6, Math.min(200 * MAN, w)), mk(7, 12, Math.min(160 * MAN, w * .8))];
  if (k === '66') {
    const caps = [250, 250, 300, 350, 400, 450], segs = [];
    caps.forEach((c, i) => { const p = Math.round(Math.min(c * MAN, w)), l = segs[segs.length - 1]; if (l && l.pay === p) { l.n++; l.to = i + 1; } else segs.push({ from: i + 1, to: i + 1, n: 1, pay: p }); });
    return segs.map(s => ({ lab: s.from === s.to ? `${s.from}개월` : `${s.from}~${s.to}개월`, n: s.n, pay: s.pay }));
  }
  if (k === 'mat') { const m = Math.round(Math.min(w, MAT_CAP)); return [{ lab: '30일(1개월분)', n: S.twin === 'y' ? 4 : 3, pay: m, per: true }]; }
  if (k === 'pat') return [{ lab: '20일', n: 1, pay: Math.round(Math.min(w / 30, BIZ_DAY_CAP) * 20), lump: true }];
  if (k === 'fert') return [{ lab: '2일', n: 1, pay: Math.round(Math.min(w / 30, BIZ_DAY_CAP) * 2), lump: true }];
  if (k === 'red') {
    const before = 40, cut = before - RH_AFTER, f = Math.min(10, cut), rest = cut - f;
    const pay = Math.min(w * f / before, 250 * MAN * f / before) + Math.min(w * .8 * rest / before, 160 * MAN * rest / before);
    return [{ lab: `주 ${before}→${RH_AFTER}시간`, n: 1, pay: Math.round(pay), monthly: true, after: Math.round(w * RH_AFTER / before) }];
  }
  return [];
}
const segTotal = segs => segs.reduce((a, s) => a + (s.lump || s.monthly ? s.pay : s.pay * s.n), 0);
const matAlt = (segs, S) => { const p = segs[0].pay; return S.twin === 'y' ? Math.round(p * 1.5) : p; };   // 대기업: 앞 60일(다태아 75일)은 회사, 나머지만 고용보험
function wageCapsText(k, S) {
  switch (k) {
    case 'leave12': return `1~3개월 월급의 100%(최대 월 ${isSingleParent(S) ? 300 : 250}만원) · 4~6개월 100%(최대 월 200만원) · 7개월~ 80%(최대 월 160만원)`;
    case '66': return '첫 6개월 월급의 100% · 월별 최대 250·250·300·350·400·450만원';
    case 'mat': return '월급의 100% · 30일 최대 220만원 (90일 최대 660만원)';
    case 'pat': return '월급의 100% · 20일 합계 최대 약 168만원 (하루 최대 84,210원)';
    case 'fert': return '월급의 100% · 하루 최대 84,210원 (최초 2일)';
    case 'red': return '단축한 시간만큼, 처음 10시간은 월급의 100%(최대 월 250만원×10÷단축 전 시간), 나머지는 80%(최대 월 160만원×나머지÷단축 전 시간)';
  }
  return '';
}
const WAGE_HEAD = { leave12: '12개월', '66': '6개월', mat: null, pat: '20일', fert: '2일', red: '월' };
function wageResult(r, S) {   // 카드·상세 공용: [{who, state:'n'|'nosal'|'ok', segs, total}]
  const rule = wageRule(r); if (!rule) return null;
  return { rule, rows: rule.who.map(who => {
    const ins = insOf(S, who), w = salOf(S, who);
    if (ins === 'n') return { who, state: 'n' };
    if (!w) return { who, state: 'nosal', ins };
    const segs = wageSegs(rule.k, w, S); return { who, state: 'ok', ins, w, segs, total: segTotal(segs) };
  }) };
}
function wageCard(r) {   // 카드 큰 금액 바꾸기: 월급을 알면 내 금액, 모르면 null(원래 헤드라인) + 버튼 글
  const rule = wageRule(r); if (!rule) return null;
  if (!STATE) return null;
  const res = wageResult(r, STATE), ok = res.rows.filter(x => x.state === 'ok');
  if (!ok.length) return { cta: '내 월급 넣고 계산하기 ›' };
  const k = rule.k, a = ok[0], t = a.total;
  const head = k === 'mat' ? `${WHO_TXT[a.who]} 90일 ${moneyTxt(a.segs[0].pay * a.segs[0].n)}` : k === 'red' ? `${WHO_TXT[a.who]} 월 약 ${moneyTxt(a.total)} 지급` : `${WHO_TXT[a.who]} ${WAGE_HEAD[k]} ${moneyTxt(t)}`;
  const chips = a.segs.length > 1 ? a.segs.map(s => `${s.lab} 월 ${(s.pay / MAN).toLocaleString(undefined, { maximumFractionDigits: 0 })}만`) : [];
  ok.slice(1).forEach(b => chips.push(`${WHO_TXT[b.who]} ${k === 'red' ? '월 ' : ''}${moneyTxt(b.total)}`));
  return { head, chips: chips.slice(0, 4), cta: '' };
}
const chipsOf = r => Array.isArray(r.금액_칩) ? r.금액_칩 : [];
/* 몇째에 맞는 금액(v12): 칩이 '첫째 50만 / 둘째 이상 100만'처럼 순서별이면 내 아이 순서의 금액을 크게 보여 줘요 */
const ORD_N = { 첫째: 1, 둘째: 2, 셋째: 3, 넷째: 4, 다섯째: 5 };
function ordAmount(r) {
  const k = STATE && +STATE.order; if (!k) return null;
  const chips = Array.isArray(r.금액_칩) ? r.금액_칩 : [];
  const parsed = chips.map(c => { const m = String(c).match(/^(첫째|둘째|셋째|넷째|다섯째)(\s*이상)?\s+(.+)$/); return m ? { n: ORD_N[m[1]], plus: !!m[2], amt: m[3], c } : null; });
  const ords = parsed.filter(Boolean);
  if (ords.length < 1) return null;
  // 순서 말고 다른 돈 칩(예: '출산축하금 50만')이 같이 있으면 더해야 할 수 있어 건드리지 않아요
  if (chips.some((c, i) => !parsed[i] && /\d/.test(c) && !/회\s*(지급|분할)$/.test(c))) return null;
  let hit = ords.find(x => x.n === k) || ords.filter(x => x.plus && x.n <= k).sort((a, b) => b.n - a.n)[0];
  if (!hit) return null;
  const amt = /[원%]$/.test(hit.amt) ? hit.amt : hit.amt + '원';
  return { head: amt, label: k >= 3 && hit.n === 3 && !hit.plus && ords.some(x => x.n > 3) ? '셋째 기준(넷째부터 더 많아요)' : `${ORD_TXT[Math.min(k, 3)]} 기준`, hit: hit.c };
}
function amtBlock(r, o = {}) {
  const w = wageCard(r), oa = w && w.head ? null : ordAmount(r), hl = oa ? oa.head : r.금액_헤드라인;
  const head = w && w.head ? w.head : (hl || amountOf(r));
  const chips0 = w && w.head ? w.chips : chipsOf(r);
  const chips = oa ? [`우리 아이 ${oa.label}`, ...chips0.filter(c => c !== oa.hit)] : chips0;
  const cls = hl || (w && w.head) ? 'amt-h' : 'amt';
  return `<div class="${cls}">${esc(plain(head))}</div>${chips.length ? `<div class="achips">${chips.map(c => `<span>${esc(plain(c))}</span>`).join('')}</div>` : ''}${w && w.cta ? `<div class="wcta">${esc(w.cta)}</div>` : ''}`;
}
function barsHtml(segs, k) {
  const mx = Math.max(...segs.map(s => s.pay), 1);
  return `<div class="wbars">${segs.map(s => {
    const per = s.lump ? `합계 ${moneyTxt(s.pay)}` : s.monthly ? `월 ${moneyTxt(s.pay)}` : `월 ${moneyTxt(s.pay)}`;
    return `<div class="wb"><span class="wl">${esc(s.lab)}</span><span class="wt"><i style="width:${Math.max(6, Math.round(s.pay / mx * 100))}%"></i></span><b>${per}</b></div>`;
  }).join('')}</div>`;
}
function wageSection(r) {
  const rule = wageRule(r); if (!rule || !STATE) return '';
  const S = STATE, res = wageResult(r, S), k = rule.k;
  const redSel = k === 'red' ? `<p class="sm wsel"><label>단축 후 주 근로시간(단축 전 주 40시간 가정) <select data-rhafter>${[15, 20, 25, 30, 35].map(x => `<option value="${x}" ${RH_AFTER === x ? 'selected' : ''}>주 ${x}시간</option>`).join('')}</select></label></p>` : '';
  const body = res.rows.map(x => {
    const nm = WHO_TXT[x.who];
    if (x.state === 'n') return `<div class="wp"><h4>${nm}</h4><p class="sm">${nm}는 고용보험에 가입하지 않았다고 답하셨어요. 이 급여는 고용보험에 가입한 분만 받아요.</p></div>`;
    if (x.state === 'nosal') return `<div class="wp"><h4>${nm}</h4><p><b>${esc(wageCapsText(k, S))}</b></p>${x.ins === '?' ? '<p class="sm">고용보험 가입 여부를 아직 몰라요. <a href="#/edit/empMe">답하기</a></p>' : ''}<a class="btn sm" href="#/edit/sal">내 월급 넣고 계산하기</a></div>`;
    let tot;
    if (k === 'mat') { const p = x.segs[0].pay, n = x.segs[0].n; tot = `<p class="wtot">중소기업 등(우선지원대상기업)은 <b>${n}번 모두 지급, 합계 ${moneyTxt(p * n)}</b><br>그 밖의 기업은 회사가 앞 ${S.twin === 'y' ? 75 : 60}일을 주고, 고용보험이 나머지 <b>${moneyTxt(matAlt(x.segs, S))}</b>을 줘요</p>`; }
    else if (k === 'red') tot = `<p class="wtot">단축 급여 <b>월 ${moneyTxt(x.segs[0].pay)}</b> + 단축 후 월급 약 ${moneyTxt(x.segs[0].after)} (회사 지급, 월급이 시간에 비례한다고 가정)</p>`;
    else tot = `<p class="wtot"><b>합계 ${x.total % MAN === 0 || x.total >= 1e6 ? '약 ' : ''}${moneyTxt(x.total).replace(/^약 /, '')}</b></p>`;
    return `<div class="wp"><h4>${nm} <small>월급 ${(x.w / MAN).toLocaleString()}만원(세전) 기준</small></h4>${barsHtml(x.segs, k)}${tot}</div>`;
  }).join('');
  const sp = k === 'leave12' && isSingleParent(S) ? '<p class="sm">한부모라고 답하셔서 첫 3개월 상한을 월 300만원으로 계산했어요.</p>' : '';
  const note66 = k === '66' ? '<p class="sm">6+6은 자녀 생후 18개월 안에 엄마·아빠가 모두 육아휴직을 쓸 때 첫 6개월 동안이에요. 7개월째부터는 일반 육아휴직급여(월급의 80%, 최대 월 160만원)예요.</p>' : '';
  const noteFert = k === 'fert' ? '<p class="sm">2026-11-27부터 유급 휴가가 4일로 늘었지만, 급여 지원 일수 변경은 확인하지 못해 자료에 있는 최초 2일 기준으로 계산했어요 [확인].</p>' : '';
  return `<div class="dsec wage"><h3>내 월급으로 계산해 보기</h3>${redSel}${body}${sp}${note66}${noteFert}
    <p class="sm"><b>대략 계산이에요.</b> 월급(세전)을 통상임금으로 보고, 하루치는 월급÷30으로 계산해요. 실제 통상임금은 기본급+정기 수당이라 다를 수 있어요. 하한액(최저임금 등)이 있는 급여는 월급이 아주 낮을 때 더 받을 수 있어요(금액은 표시하지 않았어요).</p>
    <p class="foot">출처: <a href="https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=19964" target="_blank" rel="noopener">고용노동부 보도자료 「배우자 지원 3종 세트」 (2026.9.17, 휴가급여 1일 상한 84,210원)</a> · <a href="https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20260900589" target="_blank" rel="noopener">고용노동부고시 제2026-67호 출산전후휴가 급여등 상한액 고시</a> · <a href="https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=17133" target="_blank" rel="noopener">육아휴직급여 인상 보도자료 (월 상한 250만원, 6+6 월별 상한, 한부모 300만원)</a>. 육아휴직 4~12개월 상한과 근로시간 단축 상한은 이 저장소의 확인본(data-pipeline) 기준이에요. 신청 전에 <a href="https://www.work24.go.kr" target="_blank" rel="noopener">고용24</a>에서 최신 금액을 한 번 더 확인해 주세요.</p></div>`;
}

/* ---------- 라우터 ---------- */
const view = document.getElementById('view');
const tabs = document.getElementById('tabs');
let stack = [], scrollMem = {}, curHash = null;

function route() {
  const h = location.hash || '#/';
  const parts = h.replace(/^#\//, '').split('/');
  const head = parts[0] || 'home';
  if (head === 'intro') return { head };
  if (head === 'start' && !parts[1]) { resetAnswers(); location.replace('#/start/sido'); return null; }   // #/start = 새로 시작
  if (!STATE && head !== 'start') { location.replace('#/start/sido'); return null; }
  return { head, a: parts[1] };
}
const TABS = ['home', 'deadline', 'apps', 'me'];
function render() {
  const rt = route(); if (!rt) return;
  if (STATE && known(STATE.sido) && REG[STATE.sido] && !LOADED[STATE.sido]) {   // 고른 시·도 자료가 아직이면 불러온 뒤 그려요
    view.innerHTML = '<section class="screen"><div class="empty"><b>자료를 불러오고 있어요</b>잠깐만 기다려 주세요.</div></section>'; tabs.hidden = true;
    loadSido(STATE.sido).then(() => { CACHE = null; render(); }); return;
  }
  const h = location.hash || '#/';
  let dir = 'fwd';
  if (stack.length > 1 && stack[stack.length - 2] === h) { stack.pop(); dir = 'back'; }
  else if (stack[stack.length - 1] !== h) stack.push(h);
  else dir = 'none';
  const isTab = TABS.includes(rt.head);
  const prevTab = TABS.includes((curHash || '').replace(/^#\//, '').split('/')[0] || 'home');
  if (dir === 'fwd' && isTab && prevTab && curHash) dir = 'fade';
  const prevTop = view.scrollTop;
  if (curHash) scrollMem[curHash] = view.scrollTop;

  let html;
  switch (rt.head) {
    case 'start': { const id = steps(DRAFT).includes(rt.a) ? rt.a : steps(DRAFT)[0]; rt.a = id; html = screenQ(id, false); break; }
    case 'edit': { const id = steps(DRAFT).includes(rt.a) ? rt.a : 'sit'; rt.a = id; html = screenQ(id, true); break; }
    case 'intro': html = screenIntro(); break;
    case 'detail': html = screenDetail(rt.a); break;
    case 'deadline': html = screenDeadline(); break;
    case 'apps': html = screenApps(); break;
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
  view.scrollTop = dir === 'back' ? (scrollMem[h] || 0) : dir === 'none' ? prevTop : 0;
  curHash = h;
  document.title = '돈워리 베이비해피 · ' + ({ intro: '시작', start: '설문', edit: '정보 바꾸기', detail: '혜택 상세', deadline: '마감', apps: '내 신청', me: '내 정보' }[rt.head] || '결과');
  if (dir !== 'back' && dir !== 'none') sc.querySelector('h1[tabindex]')?.focus({ preventScroll: true });
  if (rt.head === 'start' || rt.head === 'edit') bindQ(rt);
}

/* 설문 새로 시작: 답(aihyetaek.v2)만 지우고 내 신청 기록(aihyetaek.apps.v1)은 그대로 둬요 */
function resetAnswers() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(KEY1); } catch (er) {}
  STATE = null; DRAFT = Object.assign({}, BLANK); CACHE = null; stack = []; curHash = null; scrollMem = {};
}
function screenIntro() {
  const S = STATE; let last = '';
  if (S) { const b = birthOf(S); last = [known(S.sido) && known(S.gu) ? S.gu : known(S.sido) ? sidoShort(S.sido) : '', b ? `${fmt(b)} ${b > TODAY ? '출산 예정' : '출생'}` : sitTxt(S)].filter(Boolean).join(' · '); }
  return `<section class="screen intro"><div class="pad intro-in"><div class="hero"><span class="wm big"><b>‘돈’</b>워리 <b class="bb">B</b>ㅔ이비 해피</span><span class="tag">민간 서비스 · 정부와 무관</span></div>
    <h1 class="q" tabindex="-1">우리 아이 출생일만 알려 주세요.<br>받을 수 있는 혜택을 한 번에 찾아 드려요.</h1>
    <p class="qs">임신·출산·육아 혜택을 내 조건에 맞춰 보여 드려요. 질문은 1~2분이면 끝나요.</p>
    <div class="stack intro-btns"><button class="btn big" data-act="intro-start" type="button">설문으로 시작하기</button>
    ${S ? `<button class="btn ghost" data-act="intro-last" type="button">지난 답으로 바로 보기</button><p class="meta" style="text-align:center">지난 답: ${esc(last)}</p>` : ''}</div></div></section>`;
}
function go(hash) { location.hash = hash; }
function back() { if (stack.length > 1) history.back(); else go('#/'); }
const validDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= MIN_DATE && v <= MAX_DATE && !isNaN(new Date(v + 'T00:00:00'));

function finish() { STATE = Object.assign({}, DRAFT); CACHE = null; scrollMem = {}; persist(); stack = ['#/']; location.replace('#/'); }
// 한 질문에 답한 뒤 이동
function advance(id, edit) {
  if (edit || STATE) {
    const u = steps(DRAFT).find(k => !answered(k));
    if (edit && u) location.replace('#/edit/' + u); else if (edit) history.back(); else go('#/');
    return;
  }
  const list = steps(DRAFT), i = list.indexOf(id);
  if (i + 1 < list.length) go('#/start/' + list[i + 1]); else finish();
}

function bindQ(rt) {
  const edit = rt.head === 'edit', id = rt.a;
  // 한 개 고르기
  view.querySelectorAll('[data-k][data-v]').forEach(b => b.onclick = () => {
    const k = b.dataset.k; let v = b.dataset.v; if (b.dataset.num) v = +v;
    if (k === 'sido' && DRAFT.sido !== v) { DRAFT.gu = ''; DRAFT.dong = ''; }
    if (k === 'gu' && DRAFT.gu !== v) { DRAFT.dong = ''; }
    setAns(k, v);
    view.querySelectorAll(`[data-k="${k}"]`).forEach(x => x.setAttribute('aria-pressed', x === b));
    setTimeout(() => advance(id, edit), 160);
  });
  // 여러 개 고르기
  const mnext = view.querySelector('#mnext');
  if (mnext) {
    const k = mnext.dataset.multi, upd = () => { mnext.disabled = !(DRAFT[k] && DRAFT[k].length); };
    view.querySelectorAll('[data-mk]').forEach(b => b.onclick = () => {
      let cur = (DRAFT[k] || []).slice(), v = b.dataset.v;
      const excl = v === '?' || v === 'none';
      if (cur.includes(v)) cur = cur.filter(x => x !== v);
      else cur = excl ? [v] : [...cur.filter(x => x !== '?' && x !== 'none'), v];
      DRAFT[k] = cur; persist();
      view.querySelectorAll('[data-mk]').forEach(x => x.setAttribute('aria-pressed', cur.includes(x.dataset.v)));
      upd();
    });
    upd();
    mnext.onclick = () => { if (mnext.disabled) return; if (STATE) { STATE = Object.assign({}, DRAFT); CACHE = null; } persist(); advance(id, edit); };
  }
  // 나이
  const agei = view.querySelector('#agei');
  if (agei) {
    const nb = view.querySelector('#agenext'), msg = view.querySelector('#agemsg');
    const upd = () => { const n = +agei.value, ok = agei.value !== '' && n >= 18 && n <= 60; nb.disabled = !ok; msg.classList.toggle('err', agei.value !== '' && !ok); msg.textContent = agei.value !== '' && !ok ? '18~60세 사이로 넣어 주세요.' : '18~60세 사이로 넣어 주세요.'; };
    agei.addEventListener('input', upd); upd();
    nb.onclick = () => { if (!nb.disabled) { setAns('infAge', String(+agei.value)); advance(id, edit); } };
  }
  // 날짜
  const inp = view.querySelector('#bd');
  if (inp) {
    const nextBtn = view.querySelector('#next'), msg = view.querySelector('#bdmsg');
    const upd = () => {
      const v = inp.value, ok = validDate(v);
      nextBtn.disabled = !ok; msg.classList.remove('err');
      if (!v) msg.textContent = '2018년 1월 1일부터 2027년 12월 31일까지 고를 수 있어요.';
      else if (!ok) { msg.textContent = '2018년 1월 1일부터 2027년 12월 31일 사이 날짜만 고를 수 있어요.'; msg.classList.add('err'); }
      else msg.textContent = d(v) > TODAY ? `${fmt(d(v))} · 아직 태어나기 전이에요. 출산 예정일로 계산할게요.` : `${fmt(d(v))} 출생으로 계산할게요.`;
      view.querySelectorAll('[data-year]').forEach(c => c.setAttribute('aria-pressed', ok && v.slice(0, 4) === c.dataset.year));
    };
    inp.addEventListener('input', upd); inp.addEventListener('change', upd); upd();
    view.querySelectorAll('[data-year]').forEach(c => c.onclick = () => {
      const y = +c.dataset.year, cur = inp.value && validDate(inp.value) ? d(inp.value) : TODAY;
      let m = cur.getMonth(), day = cur.getDate();
      const t = new Date(y, m, day); if (t.getMonth() !== m) day = 28;
      inp.value = `${y}-${p2(m + 1)}-${p2(day)}`; upd();
    });
    nextBtn.onclick = () => { if (!nextBtn.disabled) { setAns('birth', inp.value); advance(id, edit); } };
  }
  // 월급 입력 (엄마·아빠, 선택)
  const salm = view.querySelector('#salm');
  if (salm) {
    const sald = view.querySelector('#sald'), nb = view.querySelector('#salnext'), msg = view.querySelector('#salmsg');
    const okv = v => v !== '' && !isNaN(+v) && +v > 0 && +v <= 9999;
    const upd = () => { const bad = [salm.value, sald.value].some(v => v !== '' && !okv(v)); nb.disabled = !(okv(salm.value) || okv(sald.value)) || bad; msg.classList.toggle('err', bad); if (bad) msg.textContent = '1~9999만원 사이로 넣어 주세요.'; };
    salm.addEventListener('input', upd); sald.addEventListener('input', upd); upd();
    nb.onclick = () => { if (nb.disabled) return; DRAFT.salM = okv(salm.value) ? String(+salm.value) : ''; DRAFT.salD = okv(sald.value) ? String(+sald.value) : ''; setAns('salM', DRAFT.salM); advance(id, edit); };
    view.querySelector('#salskip').onclick = () => { DRAFT.salD = '?'; setAns('salM', '?'); advance(id, edit); };
  }
  // 소득 직접 입력 (월 또는 연)
  const hhn = view.querySelector('#hhn');
  if (hhn) {
    const im = view.querySelector('#incm'), iu = view.querySelector('#incu'), msg = view.querySelector('#incmsg'), ok = view.querySelector('#incok'); let band = null, monthly = null;
    const upd = () => {
      const n = +hhn.value, v = im.value, y = iu.value === 'y';
      if (v === '' || isNaN(+v) || +v < 0) { band = null; monthly = null; ok.disabled = true; msg.textContent = '가구원 모두의 세전 소득을 더해 주세요.'; return; }
      monthly = Math.round((y ? +v / 12 : +v) * 10) / 10;
      const p = medianPct(n, monthly); band = bandOf(p); ok.disabled = false;
      msg.innerHTML = `${y ? `연 ${(+v).toLocaleString()}만원 ÷ 12 = 월 약 ${Math.round(monthly).toLocaleString()}만원. ` : ''}${n === 7 ? '7명 이상' : n + '명'} 가구 기준중위소득(월 ${MEDIAN_2026[n].toLocaleString()}원)의 약 <b>${Math.round(p)}%</b> → <b>${bandLabel(band)}</b> 구간이에요.`;
    };
    hhn.onchange = upd; iu.onchange = upd; im.addEventListener('input', upd); upd();
    ok.onclick = () => { if (band == null) return; DRAFT.hhN = +hhn.value; DRAFT.incU = iu.value; DRAFT.incRaw = im.value; DRAFT.incM = monthly; setAns('income', band); advance(id, edit); };
  }
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-scroll]'); if (!t) return;
  if (t.dataset.act === 'back') back();
  else if (t.dataset.act === 'watch') { WATCH.on = !WATCH.on; if (WATCH.on) ackWatch(); else saveWatch(); render(); }
  else if (t.dataset.act === 'watch-ok') { ackWatch(); render(); }
  else if (t.dataset.act === 'more') { document.getElementById(t.dataset.target).hidden = false; t.remove(); }
  else if (t.dataset.act === 'reset') {
    if (confirm('지금까지의 답을 지우고 설문을 처음부터 다시 할까요?\n\n내 신청 기록은 그대로 남아요.')) { resetAnswers(); location.hash = '#/start/sido'; }
  } else if (t.dataset.act === 'intro-start') {
    if (!STATE || confirm('지난 답을 지우고 새로 시작할까요?\n\n내 신청 기록은 그대로 남아요.')) { if (STATE) resetAnswers(); location.hash = '#/start/sido'; }
  } else if (t.dataset.act === 'intro-last') { location.hash = '#/'; }
  else if (t.dataset.scroll) {
    // 종류 칩으로 걸러 둔 상태면 숫자와 목록이 달라 보여요 → 숫자 버튼은 '전체'로 돌려놓고 이동해요
    const el = document.getElementById(t.dataset.scroll); if (el) { el.querySelector('details')?.setAttribute('open', ''); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (t.dataset.scroll === 's-ask') setTimeout(() => document.getElementById('askq')?.focus({ preventScroll: true }), 450); }
  }
});
document.addEventListener('change', e => { const t = e.target.closest('[data-rhafter]'); if (t) { RH_AFTER = +t.value; render(); } });
(function boot() {   // ?new=1 → 새로 시작, 주소에 #가 없으면 첫 화면(intro)
  const q = new URLSearchParams(location.search);
  if (q.get('new') === '1') { resetAnswers(); q.delete('new'); const qs = q.toString(); history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + '#/start/sido'); }
  else if (!location.hash || location.hash === '#') history.replaceState(null, '', location.pathname + location.search + '#/intro');
})();
window.addEventListener('hashchange', render);
if (WATCH.on && !Object.keys(WATCH.seen).length) ackWatch();
render();
