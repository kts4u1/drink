// 우리 술 자료(전통주정보, 공공데이터) 화면: 검색 결과 묶음 + 상세 창
// 자료는 처음 검색할 때 한 번만 받아요. 다 받으면 document 에 'sool:ready' 를 보내서 화면들이 다시 그려요.
import { PRODUCTS } from './content/index.js';
import { loadSool } from './data.js';
import { norm } from './lib/search.js';
import { SOOL_TYPES, searchSool } from './lib/sool.js';
import { mapSearchLinks } from './place.js';
import { openSheet } from './sheets.js';
import { CATEGORY_COLORS, ICON, escapeHtml, fmtAbv } from './util.js';

let items = null;
let index = new Map();
let state = 'idle'; // idle → loading → ready | failed
let baseDate = '';

/** 자료 받기 (한 번만). 못 받으면 조용히 없는 것으로 */
export async function ensureSool() {
  if (state === 'ready') return items;
  state = 'loading';
  try {
    const data = await loadSool();
    if (state === 'ready') return items;
    // 앱 제품 목록에 있는 술은 맛·가격이 더 자세한 그쪽만 보여 줌
    const known = new Set(PRODUCTS.filter((p) => p.cat === 'traditional').flatMap((p) => [p.name, ...(p.aliases || [])].map(norm)));
    items = data.items.filter((x) => !known.has(norm(x.n)));
    index = new Map(items.map((x, i) => [x, i]));
    baseDate = data.baseDate || '';
    state = 'ready';
    document.dispatchEvent(new CustomEvent('sool:ready'));
  } catch {
    state = 'failed';
    document.dispatchEvent(new CustomEvent('sool:ready'));
  }
  return items;
}

const NONE = { list: [], strong: false, exact: null, dropped: false };

/** 검색 결과. 아직 자료를 받는 중이면 { loading: true } (다 받으면 'sool:ready') */
export function findSool(query) {
  if (state === 'idle') ensureSool();
  if (!items) return { ...NONE, loading: state === 'loading' };
  return { ...searchSool(items, query), loading: false };
}

/** 제품 쪽은 모르는 말을 빼거나 비슷한 소리로 찾았는데 우리 술은 그 말까지 맞으면 ("옥수수 막걸리") 우리 술만 보여 주는 게 맞음 */
export const soolFits = (found, sool) => Boolean((found?.ignored.length || found?.fuzzy) && sool.strong && !sool.dropped);

/** 모든 술 (상 받은 술 먼저) */
export const allSool = () => findSool('전통주');

const sizeText = (v) => (v >= 1000 && v % 100 === 0 ? `${v / 1000}L` : `${v}ml`);
const typeOf = (x) => SOOL_TYPES[x.t] || SOOL_TYPES[''];

function card(x) {
  const t = typeOf(x);
  const facts = [x.i?.length ? `재료 ${x.i.join('·')}` : '', x.p?.length ? `어울림 ${x.p.slice(0, 3).join('·')}` : ''].filter(Boolean).join(' · ');
  return `<button type="button" class="price-item sool-item" data-sool="${index.get(x)}">
    <span class="em" aria-hidden="true">${t.emoji}</span>
    <span class="n"><b>${escapeHtml(x.n)}</b><small>${escapeHtml([t.name, x.m].filter(Boolean).join(' · '))}</small></span>
    <span class="p"><b>${fmtAbv(x.a) || ''}</b><small class="muted">${escapeHtml(x.r || '')}</small></span>
    ${facts || x.w ? `<span class="rep">${x.w ? `🏅 ${facts && facts !== x.w ? '수상 · ' : ''}` : ''}${escapeHtml(facts || x.w)}</span>` : ''}
  </button>`;
}

/** 검색 결과 묶음. limit 개까지 보이고 나머지는 "더 보기" */
export function soolBlock(list, limit, { more = 'data-sool-more' } = {}) {
  if (!list.length) return '';
  return `<h3 class="list-sub">🌾 우리 술 자료 <small>${list.length.toLocaleString('ko-KR')}종 · 도수·양조장·재료 (가격은 눌러서 검색)</small></h3>${list.slice(0, limit).map(card).join('')}${
    list.length > limit ? `<button type="button" class="more-button" ${more}>우리 술 더 보기 (${limit} / ${list.length.toLocaleString('ko-KR')})</button>` : ''
  }`;
}

/** 우리 술 상세 창 */
export function openSool(x) {
  const t = typeOf(x);
  const naver = (q) => `https://search.naver.com/search.naver?query=${encodeURIComponent(q)}`;
  // 이름만으로 헷갈리는 술("부자", "연하")은 양조장을 붙여서 검색
  const word = [x.m && !norm(x.n).includes(norm(x.m)) ? x.m : '', x.n].filter(Boolean).join(' ');
  const same = x.m ? items.filter((o) => o !== x && o.m === x.m) : [];
  const visit = x.c?.includes('찾아가는 양조장');
  const place = x.r?.split(' ').pop().replace(/[시군구]$/, '');
  openSheet(
    `<div class="sheet-hero">
      <div class="em" aria-hidden="true">${t.emoji}</div>
      <h2 id="sheetTitle">${escapeHtml(x.n)}</h2>
      <div class="card-badges">
        <a class="badge brand" href="#guide/traditional">우리 술</a>
        <span class="badge plain">${escapeHtml(t.name)}</span>
        ${(x.c || []).map((c) => `<span class="badge good">${escapeHtml(c)}</span>`).join('')}
      </div>
      <div class="stat-row">
        <div><small>도수</small><b>${fmtAbv(x.a) || '라벨 확인'}</b></div>
        <div><small>용량</small><b>${x.v ? sizeText(x.v) : '라벨 확인'}</b></div>
        <div><small>지역</small><b>${escapeHtml(x.r || '라벨 확인')}</b></div>
      </div>
    </div>
    <div class="detail-content">
      ${x.m ? `<div class="sheet-section"><h3>만든 곳</h3><p>${escapeHtml(x.m)}${x.r ? ` (${escapeHtml(x.r)})` : ''}${visit ? ' · 견학과 체험을 할 수 있게 나라에서 뽑은 <b>찾아가는 양조장</b>이에요.' : ''}</p></div>` : ''}
      ${x.i?.length ? `<div class="sheet-section"><h3>주재료</h3><p>${escapeHtml(x.i.join(', '))}</p></div>` : ''}
      <div class="sheet-section"><h3>이렇게 마셔요</h3><p>${escapeHtml(t.serve)}</p></div>
      ${x.p?.length ? `<div class="sheet-section"><h3>어울리는 음식</h3><p>${escapeHtml(x.p.join(', '))}</p></div>` : ''}
      ${x.w ? `<div class="sheet-section"><h3>🏅 받은 상</h3><p>${escapeHtml(x.w)}</p></div>` : ''}
      <div class="sheet-section">
        <h3>가격·파는 곳 찾기</h3>
        <div class="link-grid">
          <a class="primary" href="${naver(`${word} 가격`)}" target="_blank" rel="noopener">${ICON.search}네이버에서 가격 검색</a>
          <a href="${mapSearchLinks('전통주').kakao}" target="_blank" rel="noopener">${ICON.map}근처 전통주 파는 곳 (카카오맵)</a>
          ${visit ? `<a href="${mapSearchLinks(x.m).naver}" target="_blank" rel="noopener">${ICON.map}양조장 위치 (네이버지도)</a>` : ''}
        </div>
        <p class="note">우리 술은 온라인으로 주문할 수 있는 게 많아요 (지역특산주·민속주, 성인 인증 필요). 이 자료에는 가격이 없어요.</p>
      </div>
      ${same.length ? `<div class="sheet-section"><h3>같은 양조장의 술 <small>${same.length}종</small></h3><div class="brand-list">${same.slice(0, 6).map(card).join('')}</div></div>` : ''}
      ${place ? `<div class="link-grid" style="margin-top:12px"><a href="#find" data-find-query="${escapeHtml(place)}">${escapeHtml(x.r)} 술 더 보기</a></div>` : ''}
      <p class="note">자료: 한국농수산식품유통공사 전통주정보${baseDate ? ` (${escapeHtml(baseDate)} 기준)` : ''}. 제품이 바뀌었을 수 있으니 라벨을 확인하세요. 주재료·음식은 소개 글에서 자동으로 뽑았어요.</p>
    </div>`,
    CATEGORY_COLORS.traditional,
  );
}

/** 이름이 똑같은 우리 술이 있으면 상세 창을 열고 true ("자세히 알아보기"에서 씀) */
export async function openSoolByName(text) {
  // 자료를 받는 데 오래 걸리면 기다리지 않고 다른 방법으로 찾게
  if (!items) await Promise.race([ensureSool(), new Promise((r) => setTimeout(r, 1500))]);
  const { exact } = findSool(text);
  if (exact) openSool(exact);
  return Boolean(exact);
}

export function initSool() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sool]');
    const x = btn && items?.[Number(btn.dataset.sool)];
    if (x) openSool(x);
  });
}
