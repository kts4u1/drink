// 상세 화면 (제품, 매장) - 하나의 바텀시트를 같이 씁니다
import { BUY_BY_CATEGORY, CATEGORY_BY_ID, CHANNELS, PRODUCTS, SHOP_TYPES, STORE_KINDS, TAG_LABELS } from './content/index.js';
import { addRecent, favButtonHtml, toggleFavorite } from './favorites.js';
import { loadPrices, loadStores } from './data.js';
import { distanceKm, fmtDistance, walkMinutes } from './lib/geo.js';
import { comparePrices, matchKcaProducts, nearestStores, pricesAtStore, storeFilter, storesWithin } from './lib/nearby.js';
import { DUTY_FREE_CATS, VERDICT_LABEL, bottleSizes, channelPrices, checkPrice, checkedText, goodPrice, livePriceLinks, parseWon, priceProducts, saleSeasons, seasonText } from './lib/prices.js';
import { areaPrefix, mapSearchLinks, placeLinks, placeName } from './place.js';
import { channelCard } from './render.js';
import { state } from './state.js';
import { CATEGORY_COLORS, ICON, escapeHtml, fmtDay, fmtPriceRange, fmtWon, fmtAbv, fmtWonRange, fmtWonShort, safeUrl, toast } from './util.js';

const dialog = () => document.getElementById('sheet');
const body = () => document.getElementById('sheetBody');
let token = 0;

/** 지도 앱에서 이 술을 파는 가게를 찾을 때 쓰는 검색어 */
export const SHOP_WORDS = {
  wine: '와인샵',
  whisky: '보틀샵',
  brandy: '보틀샵',
  vodka: '주류 할인점',
  gin: '보틀샵',
  rum: '보틀샵',
  tequila: '보틀샵',
  liqueur: '주류 할인점',
  cocktail: '주류 할인점',
  beer: '수제맥주 보틀샵',
  sake: '사케 판매',
  traditional: '전통주',
  soju: '마트',
  baijiu: '중국 식품',
};

/** 바텀시트 열기 (다른 화면에서도 씀). 돌려준 번호로 그 사이 다른 내용이 열렸는지 확인 */
export function openSheet(html, color) {
  const d = dialog();
  body().innerHTML = html;
  d.style.setProperty('--c', color || 'var(--brand)');
  d.scrollTop = 0;
  if (!d.open) d.showModal();
  return ++token;
}

export const sheetIsCurrent = (t) => t === token && dialog().open;
const current = sheetIsCurrent;

export function initSheets() {
  for (const type of ['input', 'change']) {
    body().addEventListener(type, (e) => {
      const box = e.target.closest('[data-check]');
      if (box) updatePriceCheck(box);
    });
  }
  // 시트 안의 앱 내부 링크(#guide/wine 등)를 누르면 시트를 닫고 이동
  body().addEventListener('click', async (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) {
      dialog().close();
      return;
    }
    const share = e.target.closest('[data-share]');
    if (share) {
      const data = { title: share.dataset.title, text: share.dataset.text, url: location.href.split('#')[0] + (share.dataset.hash || '') };
      try {
        if (navigator.share) await navigator.share(data);
        else {
          await navigator.clipboard.writeText(`${data.title} ${data.url}`);
          toast('링크를 복사했어요');
        }
      } catch {
        /* 취소 */
      }
    }
    // 찜하기
    const fav = e.target.closest('[data-fav]');
    if (fav) {
      const on = toggleFavorite(fav.dataset.fav);
      fav.setAttribute('aria-pressed', String(on));
      fav.textContent = on ? '★ 찜했어요' : '☆ 찜하기';
      toast(on ? '찜했어요 · 최저가·술 찾기 탭의 ⭐ 찜에서 모아 볼 수 있어요' : '찜을 뺐어요');
      return;
    }
    const store = e.target.closest('[data-store-id]');
    if (store) {
      const { stores } = await loadStores();
      const s = stores.find((x) => x.id === store.dataset.storeId);
      if (s) openStore(s);
    }
  });
}

function kindEmoji(k) {
  return STORE_KINDS[k]?.emoji || '🏪';
}

function miniStoreHtml(s) {
  const kind = STORE_KINDS[s.k];
  return `<button type="button" class="mini-store k-${s.k}" data-store-id="${escapeHtml(s.id)}">
    <span class="em" aria-hidden="true">${kindEmoji(s.k)}</span>
    <span class="n">${escapeHtml(s.n)}${s.b && !s.n.includes(s.b) ? `<small>${escapeHtml(s.b)}</small>` : ''}</span>
    <span class="d">${fmtDistance(s.d)}</span>
  </button>`;
}

// ---------- 제품 ----------

export function productBuyChannels(product) {
  const base = BUY_BY_CATEGORY[product.cat] || [];
  if (!product.where) return base.slice(0, 4);
  return product.where.map((ch) => base.find((b) => b.ch === ch) || { ch, score: 4 });
}

/** 와인·위스키·양주처럼 공공 가격 자료가 없어서 참고 가격으로 안내하는 제품인지 */
export const canComparePrice = (product) => priceProducts([product]).length > 0;

/** 공유할 때 같이 보내는 글: "발베니 12년 더블우드 · 9.5만~13.5만원 (10.5만원 이하면 싼 편)" */
const shareText = (p) => `${p.name} · ${fmtWonRange(p.price)}${canComparePrice(p) ? ` (${fmtWonShort(goodPrice(p))}원 이하면 싼 편)` : ''}`;

/** 참고 가격을 어떻게 읽어야 하는지 */
function priceBasis(p) {
  const checked = escapeHtml(checkedText(p));
  if (p.src === 'cvs') return `가격은 ${checked}예요. 대형마트나 묶음 행사 때는 더 쌀 수 있어요.`;
  if (p.price[0] === p.price[1]) return `판매가를 하나만 확인해서 범위 대신 그 값을 적었어요 (${checked}). 매장·행사마다 달라요.`;
  return `참고 가격은 국내 마트·전문점 기준의 대략적인 범위예요 (${checked}). 매장·행사·시기마다 크게 달라요.`;
}

/** focus: 'price' 면 가격 비교를 맨 위에 (최저가 탭에서 열 때) */
export async function openProduct(product, { focus = '' } = {}) {
  const cat = CATEGORY_BY_ID[product.cat];
  const color = CATEGORY_COLORS[product.cat];
  const channels = productBuyChannels(product);
  const tags = (product.tags || []).map((t) => `<span class="tag">${escapeHtml(TAG_LABELS[t] || t)}</span>`).join('');
  const searchQuery = `${product.name} 가격`;
  const shopWord = SHOP_WORDS[product.cat] || '주류 판매점';
  const comparable = canComparePrice(product);
  const html = `
    <div class="sheet-hero">
      <div class="em" aria-hidden="true">${cat?.emoji || '🍾'}</div>
      <h2 id="sheetTitle">${escapeHtml(product.name)}</h2>
      ${product.en ? `<div class="en">${escapeHtml(product.en)}</div>` : ''}
      <div class="card-badges">
        <a class="badge brand" href="#guide/${escapeHtml(product.cat)}">${escapeHtml(cat?.name || '')}</a>
        <span class="badge plain">${escapeHtml(product.sub)}</span>
        <span class="badge plain">${escapeHtml(product.country)}</span>
        ${favButtonHtml(product.id)}
        <button type="button" class="fav-btn share-btn" data-share data-title="${escapeHtml(product.name)}" data-text="${escapeHtml(shareText(product))}" data-hash="#${comparable ? 'prices' : 'find'}/${escapeHtml(product.id)}">공유</button>
      </div>
      <div class="stat-row">
        <div><small>도수</small><b>${fmtAbv(product.abv) || '라벨 확인'}</b></div>
        <div><small>용량</small><b>${product.ml ? `${product.ml}ml` : '-'}</b></div>
        <div><small>참고 가격</small><b>${escapeHtml(fmtPriceRange(product.price).replace('약 ', ''))}</b></div>
      </div>
    </div>
    <div class="detail-content">
      <div class="taste" aria-label="맛">
        <div>단맛 <span class="bar"><i style="width:${product.sweet * 20}%"></i></span></div>
        <div>진하기 <span class="bar"><i style="width:${product.body * 20}%"></i></span></div>
      </div>
      ${tags ? `<div class="tag-row" style="margin-top:10px">${tags}</div>` : ''}
      ${comparable && focus === 'price' ? priceBoxHtml(product) : ''}
      <div class="sheet-section"><h3>어떤 맛이에요?</h3><p>${escapeHtml(product.notes)}</p></div>
      ${product.serve ? `<div class="sheet-section"><h3>이렇게 마셔요</h3><p>${escapeHtml(product.serve)}</p></div>` : ''}
      ${product.pair ? `<div class="sheet-section"><h3>어울리는 음식</h3><p>${escapeHtml(product.pair)}</p></div>` : ''}
      ${comparable && focus !== 'price' ? priceBoxHtml(product) : ''}
      <div id="sheetKca"></div>
      ${
        comparable
          ? '' // 와인·위스키는 위 가격 안내에 판매처별 가격과 가까운 곳이 있어요
          : `<div class="sheet-section">
        <h3>어디서 사면 좋을까 <small>가까운 곳도 함께 보여드려요</small></h3>
        ${product.buyNote ? `<p class="note warn">${escapeHtml(product.buyNote)}</p>` : ''}
        <div class="channel-list">${channels.map((c) => channelCard(c.ch, { why: c.why, score: c.score, nearHtml: `<div class="near" data-near="${c.ch}"></div>` })).join('')}</div>
      </div>`
      }
      <div class="sheet-section">
        <h3>${comparable ? '파는 곳 더 찾아보기' : '가격·파는 곳 더 찾아보기'}</h3>
        <div class="link-grid">
          ${comparable ? '' : `<a class="primary" href="https://search.naver.com/search.naver?query=${encodeURIComponent(searchQuery)}" target="_blank" rel="noopener">${ICON.search}네이버에서 가격 검색</a>`}
          <a href="#guide/${escapeHtml(product.cat)}">${cat?.emoji || ''} ${escapeHtml(cat?.name || '')} 알아보기</a>
          <a id="sheetKakaoSearch" href="${mapSearchLinks(shopWord).kakao}" target="_blank" rel="noopener">${ICON.map}근처 ${escapeHtml(shopWord)} (카카오맵)</a>
          <a id="sheetNaverSearch" href="${mapSearchLinks(shopWord).naver}" target="_blank" rel="noopener">${ICON.map}근처 ${escapeHtml(shopWord)} (네이버지도)</a>
        </div>
        <p class="note">${priceBasis(product)} 재고는 매장에 전화로 확인하세요.</p>
      </div>
    </div>`;
  const t = openSheet(html, color);
  addRecent(product.id);
  fillProductNearby(product, channels, t);
  if (product.kca) fillProductKca(product, t);
  if (comparable) fillChannelNear(t);
}

// ---------- 가격 안내 (와인·위스키·양주) ----------

/** 얼마면 싼 편인지, 판매처별로 얼마쯤인지, 언제 싼지, 오늘 가격은 어디서 보는지 */
function priceBoxHtml(product) {
  const [lo, hi] = product.price;
  const good = goodPrice(product);
  // 100만 원이 넘으면 좁은 화면에서 숫자 중간이 끊겨서 "100만원"처럼 짧게
  const won = (n) => (hi >= 1000000 ? `${fmtWonShort(n)}원` : fmtWon(n));
  const seasons = saleSeasons();
  const extraSeasons = [];
  if (product.cat === 'wine') extraSeasons.push('대형마트 와인 장터: 봄·가을에 열려요 (2026년 가을은 이마트 11월 12~18일, 보틀벙커 11월 12~25일). 날짜는 마트 앱 공지에서');
  if (product.cat !== 'traditional') extraSeasons.push('편의점 앱(와인25플러스·포켓CU 등) 행사는 달마다 바뀌어요');
  return `<div class="sheet-section price-box">
      <h3>얼마면 싸게 사는 걸까? <small>${product.ml ? `${product.ml}ml ` : ''}한 병 기준</small></h3>
      <div class="price-scale">
        <div class="v-cheap"><small>싼 편</small><b>${won(good)} 이하</b></div>
        <div class="v-normal"><small>보통</small><b>~${won(hi)}</b></div>
        <div class="v-pricey"><small>비싼 편</small><b>${won(hi)} 넘게</b></div>
      </div>
      <div class="price-check" data-check="${escapeHtml(product.id)}">
        <label for="checkWon">🔍 매장에서 본 가격, 싼 걸까?</label>
        <div class="check-row">
          <input id="checkWon" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="예) ${good}">
          ${bottleSizes(product).length ? `<select id="checkMl" aria-label="병 크기">${bottleSizes(product).map((ml) => `<option value="${ml}"${ml === product.ml ? ' selected' : ''}>${sizeText(ml)}</option>`).join('')}</select>` : ''}
        </div>
        <p class="check-out" role="status"></p>
      </div>
      <h4>어디서 얼마쯤 할까 <small>대략적인 값 · 싼 곳부터</small></h4>
      <div class="channel-prices">${channelPrices(product)
        .map(
          (r) => `<div class="ch-price">
            <span class="em" aria-hidden="true">${r.emoji}</span>
            <span class="n"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.sub)}</small>${r.near ? `<span class="near-store" data-ch-near="${escapeHtml(r.near)}"></span>` : ''}</span>
            <span class="p"><b>${fmtWonShort(r.lo)}~${fmtWonShort(r.hi)}원</b><small class="v-${r.verdict}">${VERDICT_LABEL[r.verdict]}</small></span>
          </div>`,
        )
        .join('')}</div>
      ${product.buyNote ? `<p class="note warn">${escapeHtml(product.buyNote)}</p>` : ''}
      ${DUTY_FREE_CATS.has(product.cat) ? '<p class="tip">✈️ <b>면세점</b>: 출국할 때 1인 2병(합계 2L·400달러)까지 세금 없이 살 수 있어요. 할인 행사 때는 가장 싸지만 정가는 시중보다 비쌀 때도 있으니, 같은 용량으로 비교해 보세요.</p>' : ''}
      <h4>📅 싸게 사기 좋은 때</h4>
      <ul class="season-list">${seasons.map((x) => `<li class="${x.active ? 'on' : ''}">${escapeHtml(seasonText(x))}</li>`).join('')}${extraSeasons.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
      <h4>오늘 가격 확인하기 <small>다른 사이트에서 열려요</small></h4>
      <div class="live-links">${livePriceLinks(product)
        .map((l) => `<a class="live-${l.id}" href="${escapeHtml(l.url)}" target="_blank" rel="noopener"><b>${escapeHtml(l.label)}</b><small>${escapeHtml(l.desc)}</small></a>`)
        .join('')}</div>
      <p class="note">참고 가격 ${fmtWon(lo)}~${fmtWon(hi)}은 국내 마트·전문점 판매가의 대략적인 범위예요 (${escapeHtml(checkedText(product))}). 판매처별 값은 이 범위를 보통 싼 순서(창고형 마트 → 대형마트 → 전문점 → 편의점·백화점)대로 나눈 짐작이라, 정확한 오늘 가격은 위 사이트에서 확인하세요.</p>
    </div>`;
}

const sizeText = (ml) => (ml >= 1000 ? `${ml / 1000}L` : `${ml}ml`);

/** 매장에서 본 가격 칸: 적는 대로 싼 편·보통·비싼 편 (병 크기가 다르면 환산) */
function updatePriceCheck(box) {
  const product = PRODUCTS.find((p) => p.id === box.dataset.check);
  const out = box.querySelector('.check-out');
  const text = box.querySelector('#checkWon').value.trim();
  const ml = Number(box.querySelector('#checkMl')?.value) || product.ml;
  out.className = 'check-out';
  out.textContent = '';
  if (!text) return;
  const won = parseWon(text);
  const r = Number.isFinite(won) ? checkPrice(product, won, ml) : null;
  if (!r) {
    // 아직 적는 중일 수 있어서 조용히 안내
    out.textContent = `이 술은 보통 ${fmtWonShort(product.price[0])}~${fmtWonShort(product.price[1])}원이에요. 가격과 병 크기를 확인해 주세요.`;
    return;
  }
  const read = ml === product.ml ? `${fmtWon(won)}이면 ` : `${sizeText(ml)} ${fmtWon(won)}은 ${sizeText(product.ml)}로 치면 ${fmtWon(r.per)}. `;
  const verdict = {
    cheap: r.per < r.good ? `👍 싼 편이에요! 기준보다 ${fmtWon(r.good - r.per)} 싸요.` : '👍 싼 편이에요!',
    normal: `🙂 보통이에요. ${fmtWon(r.per - r.good)} 더 싸면 싼 편이에요.`,
    pricey: `🤔 비싼 편이에요. 보통 ${fmtWon(product.price[1])} 안쪽에서 살 수 있어요.`,
  }[r.verdict];
  out.classList.add(`v-${r.verdict}`);
  out.textContent = read + verdict;
}

/** 판매처마다 내 주변 가장 가까운 곳 ("가까운 곳: 코스트코 양평점 8.7km") */
async function fillChannelNear(t) {
  const loc = state.location;
  if (!loc) return;
  let stores;
  try {
    ({ stores } = await loadStores());
  } catch {
    return;
  }
  if (!current(t)) return;
  const near = storesWithin(stores, loc, 30);
  for (const el of body().querySelectorAll('[data-ch-near]')) {
    const s = near.find(storeFilter(el.dataset.chNear, SHOP_TYPES));
    if (s) el.innerHTML = `<button type="button" class="text-link" data-store-id="${escapeHtml(s.id)}">가까운 곳: ${escapeHtml(s.n)} · ${fmtDistance(s.d)}</button>`;
  }
}

/** 구매처 카드 안에 가장 가까운 매장, 지도 앱 검색 링크에 동네 이름 채우기 (product 는 cat 만 있으면 됨) */
export async function fillProductNearby(product, channels, t) {
  const loc = state.location;
  if (!loc) return;
  try {
    const { stores } = await loadStores();
    if (!current(t)) return;
    for (const c of channels) {
      const box = body().querySelector(`[data-near="${c.ch}"]`);
      if (!box || !STORE_KINDS[c.ch]) continue;
      const near = nearestStores(stores, loc, { kinds: [c.ch], limit: 2, maxKm: 30 });
      box.innerHTML = near.length ? near.map(miniStoreHtml).join('') : '';
    }
  } catch {
    /* 매장 데이터를 못 받으면 근처 목록만 생략 */
  }
  // 지도 앱 검색어에 동네 이름 붙이기 ("마포구 서교동 와인샵")
  const name = loc.source === 'city' ? null : await placeName(loc.lat, loc.lng);
  if (!current(t) || state.location !== loc) return;
  const prefix = areaPrefix(name);
  if (!prefix) return;
  const links = mapSearchLinks(`${prefix} ${SHOP_WORDS[product.cat] || '주류 판매점'}`);
  const k = document.getElementById('sheetKakaoSearch');
  const n = document.getElementById('sheetNaverSearch');
  if (k) k.href = links.kakao;
  if (n) n.href = links.naver;
}

export async function fillProductKca(product, t) {
  const loc = state.location;
  const box = () => document.getElementById('sheetKca');
  try {
    const prices = await loadPrices();
    if (!current(t)) return;
    const matched = matchKcaProducts(prices, product.kca);
    if (!matched.length || !loc) return;
    const rows = matched
      .map((kp) => {
        const r = comparePrices(prices, kp.id, loc, 10, { minRows: 3 });
        if (!r.rows.length && !r.brands.length) return '';
        const best = r.rows[0];
        const cvs = r.brands.length ? `${fmtWon(r.brands[0].price)}${r.brands.at(-1).price !== r.brands[0].price ? `~${fmtWon(r.brands.at(-1).price)}` : ''}` : '';
        return `<div class="info-card">
          <div class="h"><b>${escapeHtml(kp.name)} ${escapeHtml(kp.pack || kp.size)}</b></div>
          ${best ? `<p>가장 싼 곳: <b>${fmtWon(best.price)}</b> · ${escapeHtml(best.store.n)} (${fmtDistance(best.d)})</p>` : ''}
          <p>${r.stats.median ? `주변 보통 ${fmtWon(r.stats.median)}` : ''}${cvs ? ` · 편의점 ${cvs}` : ''}</p>
          <a class="text-link" href="#prices/${escapeHtml(kp.id)}">최저가에서 매장별로 보기 →</a>
        </div>`;
      })
      .filter(Boolean);
    if (!rows.length || !current(t)) return;
    box().innerHTML = `<div class="sheet-section"><h3>실제 판매 가격 <small>한국소비자원 참가격 ${escapeHtml(fmtDay(prices.inspectDay))} 조사</small></h3><div class="info-cards">${rows.join('')}</div></div>`;
  } catch {
    /* 가격 데이터를 못 받으면 생략 */
  }
}

// ---------- 매장 ----------

export async function openStore(store) {
  const kind = STORE_KINDS[store.k];
  const loc = state.location;
  const d = loc ? distanceKm(loc.lat, loc.lng, store.la, store.lo) : null;
  const walk = walkMinutes(d);
  const links = placeLinks(store.n, store.la, store.lo);
  const web = store.w && safeUrl(store.w);
  const html = `
    <div class="sheet-hero k-${store.k}" style="--c: var(--kc)">
      <div class="em" aria-hidden="true">${kindEmoji(store.k)}</div>
      <h2 id="sheetTitle">${escapeHtml(store.n)}</h2>
      <div class="card-badges">
        <span class="badge kind">${escapeHtml(kind?.name || '')}</span>
        ${store.b && store.b !== kind?.name ? `<span class="badge plain">${escapeHtml(store.b)}</span>` : ''}
        ${store.c ? '<span class="badge good">참가격 조사 매장</span>' : ''}
        ${d != null ? `<span class="badge brand">${fmtDistance(d)}${walk ? ` · 걸어서 ${walk}분` : ''}</span>` : ''}
      </div>
    </div>
    <div class="detail-content">
      <div class="link-grid">
        <a class="primary" href="${links.kakaoRoute}" target="_blank" rel="noopener">${ICON.route}길찾기 (카카오맵)</a>
        <a href="${links.kakaoMap}" target="_blank" rel="noopener">${ICON.map}카카오맵에서 보기</a>
        <a href="${links.naver}" target="_blank" rel="noopener">${ICON.map}네이버지도에서 보기</a>
        ${store.p ? `<a href="tel:${escapeHtml(store.p.replace(/[^\d+]/g, ''))}">${ICON.phone}전화하기</a>` : `<button type="button" data-share data-title="${escapeHtml(store.n)}" data-text="${escapeHtml(store.n)}" data-hash="#nearby">${ICON.share}공유</button>`}
      </div>
      <dl class="facts" style="margin-top:14px">
        ${store.a ? `<div><dt>주소</dt><dd>${escapeHtml(store.a)}</dd></div>` : ''}
        ${store.h ? `<div><dt>영업시간</dt><dd>${escapeHtml(store.h)}</dd></div>` : ''}
        ${store.p ? `<div><dt>전화</dt><dd>${escapeHtml(store.p)}</dd></div>` : ''}
        ${web ? `<div><dt>홈페이지</dt><dd><a class="text-link" href="${escapeHtml(web)}" target="_blank" rel="noopener">${escapeHtml(web.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a></dd></div>` : ''}
      </dl>
      <div class="sheet-section">
        <h3>${escapeHtml(kind?.name || '이런 곳')}에서는</h3>
        <p>${escapeHtml(kind?.good || '')}</p>
        ${kind?.caution && (store.k !== 'shop' || /주류|상사|유통|도매/.test(store.n)) ? `<p class="note warn">${escapeHtml(kind.caution)}</p>` : ''}
      </div>
      <div id="sheetStorePrices"></div>
      <p class="note">매장 정보: ${String(store.id).startsWith('sm') ? '소상공인시장진흥공단 상가(상권)정보 (분기마다 갱신)' : '© OpenStreetMap 기여자'}${store.c ? ' · 가격: 한국소비자원 참가격' : ''}. 영업시간·휴무·폐업 여부는 바뀔 수 있으니 지도 앱에서 한 번 더 확인하세요.</p>
    </div>`;
  const t = openSheet(html);
  if (store.c) {
    try {
      const prices = await loadPrices();
      const list = pricesAtStore(prices, store.c);
      if (!list.length || !current(t)) return;
      document.getElementById('sheetStorePrices').innerHTML = `
        <div class="sheet-section">
          <h3>이 매장 가격 <small>참가격 ${escapeHtml(fmtDay(prices.stores.find((s) => s.id === String(store.c))?.i || prices.inspectDay))} 조사</small></h3>
          <div class="price-list">${list
            .map(
              (x) => `<a class="price-row" href="#prices/${escapeHtml(x.product.id)}" style="text-decoration:none">
                <span class="rank" aria-hidden="true">${x.product.kind === 'soju' ? '🟢' : x.product.kind === 'beer' ? '🍺' : '🍶'}</span>
                <span class="n"><b>${escapeHtml(x.product.name)}</b><small>${escapeHtml(x.product.pack || x.product.size)}</small></span>
                <span class="p"><b>${fmtWon(x.price)}</b>${x.discount ? '<small class="cheaper">할인</small>' : ''}${x.onePlusOne ? '<small class="cheaper">1+1</small>' : ''}</span>
              </a>`,
            )
            .join('')}</div>
        </div>`;
    } catch {
      /* 생략 */
    }
  }
}

/** 참가격 조사 매장 (최저가 화면에서 누른 매장) — 지도용 매장 목록에 있으면 그걸로, 없으면 조사 정보로 */
export async function openKcaStore(kcaStore) {
  try {
    const { stores } = await loadStores();
    const linked = stores.find((s) => s.c === kcaStore.id);
    if (linked) return openStore(linked);
  } catch {
    /* 아래로 */
  }
  return openStore({ id: `kca${kcaStore.id}`, k: /백화점/.test(kcaStore.t) ? 'department' : /대형/.test(kcaStore.t) ? 'mart' : 'super', b: kcaStore.t, n: kcaStore.n, la: kcaStore.la, lo: kcaStore.lo, a: kcaStore.a, p: kcaStore.p, c: kcaStore.id });
}

