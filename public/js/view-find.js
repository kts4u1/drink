// 술 찾기 탭: 제품 검색 → 상세(맛·참고 가격·어디서 사면 좋을지·내 주변 살 곳)
import { BRANDS } from './content/brands.js';
import { CATEGORIES, CATEGORY_BY_ID, PRODUCTS } from './content/index.js';
import { favoriteIds } from './favorites.js';
import { searchCategories } from './lib/search.js';
import { mapSearchLinks } from './place.js';
import { openProduct } from './sheets.js';
import { allSool, findSool, soolBlock, soolFits } from './sool.js';
import { debounce, escapeHtml, setPressed, storage } from './util.js';
import { brandCard, cocktailBlock, findDrinks, productCard, searchNote, termBlock } from './view-guide.js';

const PAGE = 24;

const prefs = { cat: 'all', sort: 'recommend', ...storage.get('findPrefs', {}) };
let query = '';
let shown = PAGE;
let soolShown = 0; // 우리 술 "더 보기"로 늘린 개수

const els = {};

function filtered() {
  const found = query ? findDrinks(query) : null;
  const sool = query ? findSool(query) : prefs.cat === 'traditional' ? allSool() : null;
  if (found && soolFits(found, sool)) Object.assign(found, { products: [], near: [], brands: [], ignored: [], fuzzy: false });
  let list = found ? (found.products.length ? found.products : found.near) : [...PRODUCTS];
  let brands = found ? found.brands : [];
  const counts = {};
  for (const p of list) counts[p.cat] = (counts[p.cat] || 0) + 1;
  const favs = new Set(favoriteIds());
  for (const { brand } of brands) counts[brand.cat] = (counts[brand.cat] || 0) + 1;
  counts.fav = list.filter((p) => favs.has(p.id)).length;
  // 우리 술 자료: 검색어가 있거나, 전통주 칸을 골랐을 때 (전통주 1,200여 종을 처음부터 받지 않게)
  const drinks = query ? cocktailBlock(query) : '';
  // 이름이 조금 비슷할 뿐이면 다른 결과가 하나도 없을 때만
  const soolList = sool && (sool.strong || (!list.length && !brands.length && !drinks)) ? sool.list : [];
  if (query && soolList.length) counts.traditional = (counts.traditional || 0) + soolList.length;
  if (prefs.cat === 'fav') list = list.filter((p) => favs.has(p.id));
  // 고른 종류가 이번 결과에 없으면 전체로
  else if (prefs.cat !== 'all' && counts[prefs.cat]) list = list.filter((p) => p.cat === prefs.cat);
  if (prefs.cat !== 'all' && counts[prefs.cat]) brands = brands.filter((b) => b.brand.cat === prefs.cat);
  if (prefs.sort === 'low') list = [...list].sort((a, b) => a.price[0] - b.price[0]);
  else if (prefs.sort === 'high') list = [...list].sort((a, b) => b.price[1] - a.price[1]);
  else if (prefs.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  else if (!query) {
    // 추천순: 입문용 먼저, 그다음 백과 순서
    const order = Object.fromEntries(CATEGORIES.map((c, i) => [c.id, i]));
    list = [...list].sort((a, b) => order[a.cat] - order[b.cat] || Number(b.tags?.includes('beginner')) - Number(a.tags?.includes('beginner')));
  }
  const { fav, ...byCat } = counts;
  const showSool = prefs.cat === 'all' || prefs.cat === 'traditional' || !counts[prefs.cat] ? soolList : [];
  return { list, brands, found, drinks, sool: showSool, loading: Boolean(sool?.loading), counts, total: Object.values(byCat).reduce((a, b) => a + b, 0) };
}

function renderCats(counts, total) {
  const cats = CATEGORIES.filter((c) => counts[c.id]);
  if (prefs.cat !== 'all' && !counts[prefs.cat]) prefs.cat = 'all';
  // 찜한 술이 있으면 "⭐ 찜" 칩 (전체 바로 뒤)
  const fav = counts.fav ? [`<button type="button" class="chip" data-cat="fav">⭐ 찜 <span class="count">${counts.fav}</span></button>`] : [];
  els.cats.innerHTML = [`<button type="button" class="chip" data-cat="all">전체 <span class="count">${total}</span></button>`, ...fav, ...cats.map((c) => `<button type="button" class="chip" data-cat="${c.id}">${c.emoji} ${escapeHtml(c.name)} <span class="count">${counts[c.id]}</span></button>`)].join('');
  setPressed(els.cats, 'data-cat', prefs.cat);
}

function render() {
  const { list, brands, found, drinks, sool, loading, counts, total } = filtered();
  renderCats(counts, total);
  els.sort.value = prefs.sort;

  // 목록에 없는 술도 많으니 검색어가 있으면 결과 아래에 늘 자세히 알아볼 수 있게 (세계 술 데이터·무료 AI)
  els.ask.innerHTML = query.length >= 2
    ? `<button type="button" class="ask-ai" data-ask="${escapeHtml(query)}"><span aria-hidden="true">🔎</span><span><b>"${escapeHtml(query)}" 자세히 알아보기</b><small>${list.length || brands.length || sool.length ? '찾는 술이 위에 없으면 눌러 보세요. ' : ''}세계 와인 10만 개와 무료 AI로 종류·맛·가격대를 알려줘요</small></span></button>`
    : '';
  els.brands.innerHTML = brands.length
    ? `<h3 class="list-sub">브랜드 사전 <small>제품 목록에 없는 술도 맛·가격대를 볼 수 있어요</small></h3>${brands.map(brandCard).join('')}`
    : '';

  els.sool.innerHTML = soolBlock(sool, soolShown || (list.length ? 4 : 12));

  // 검색어에 맞는 백과 글, 용어 풀이, 칵테일 만드는 법
  const related = query ? searchCategories(CATEGORIES, query).slice(0, 3) : [];
  const terms = query ? termBlock(query) : '';
  els.related.innerHTML =
    (related.length ? `<div class="notice" style="background:var(--brand-weak)">📖 ${related.map((c) => `<a class="text-link" href="#guide/${c.id}">${escapeHtml(c.name)} 알아보기</a>`).join(' · ')}</div>` : '') + terms + drinks;

  if (!list.length) {
    els.more.hidden = true;
    if (brands.length || sool.length) {
      const parts = [sool.length ? `우리 술 <strong>${sool.length.toLocaleString('ko-KR')}종</strong>` : '', brands.length ? `브랜드 <strong>${brands.length}곳</strong>` : ''].filter(Boolean);
      els.summary.innerHTML = `<strong>"${escapeHtml(query)}"</strong> ${parts.join(' · ')}${brands.length ? searchNote(found) : ''}`;
      els.list.innerHTML = '';
      return;
    }
    // 용어나 칵테일을 찾은 것이면 위에 답이 나와 있음
    if (terms || drinks || loading) {
      els.summary.innerHTML = '';
      els.list.innerHTML = loading && !terms && !drinks ? '<div class="empty">우리 술 자료에서 찾는 중이에요…</div>' : '';
      return;
    }
    const links = mapSearchLinks('보틀샵');
    els.summary.innerHTML = query ? `<strong>"${escapeHtml(query)}"</strong> 검색 결과` : '';
    els.list.innerHTML = `<div class="empty"><strong>앱에는 아직 없는 이름이에요</strong>아래 <b>자세히 알아보기</b>를 누르면 세계 와인 자료와 AI로 찾아봐요. 영어 이름이나 브랜드 이름만 적어도 좋아요.
      <div class="link-grid" style="margin-top:14px">
        <a class="primary" href="https://search.naver.com/search.naver?query=${encodeURIComponent(`${query} 가격`)}" target="_blank" rel="noopener">네이버에서 가격 검색</a>
        <a href="${links.kakao}" target="_blank" rel="noopener">근처 보틀샵 (카카오맵)</a>
      </div></div>`;
    return;
  }
  const catName = prefs.cat === 'all' ? '' : prefs.cat === 'fav' ? '찜한 술 ' : `${CATEGORY_BY_ID[prefs.cat].name} `;
  els.summary.innerHTML = `${query ? `<strong>"${escapeHtml(query)}"</strong> ` : ''}${escapeHtml(catName)}<strong>${list.length}개</strong>${query && sool.length ? ` · 우리 술 <strong>${sool.length.toLocaleString('ko-KR')}종</strong>` : ''}${brands.length ? ` · 브랜드 <strong>${brands.length}곳</strong>` : ''} <span class="muted">· 가격은 대략적인 참고 가격대예요</span>${found ? searchNote(found) : ''}`;
  els.list.innerHTML = list.slice(0, shown).map((p) => productCard(p)).join('');
  els.more.hidden = list.length <= shown;
  els.more.textContent = `더 보기 (${Math.min(shown, list.length)} / ${list.length})`;
}

export function initFind() {
  for (const id of ['findSearch', 'findCats', 'findSort', 'findAsk', 'findRelated', 'findSummary', 'findList', 'findMore', 'findSool', 'findBrands']) {
    els[id.replace('find', '').toLowerCase()] = document.getElementById(id);
  }
  const count = document.getElementById('findBrandCount');
  if (count) count.textContent = `제품 ${PRODUCTS.length}개 + 브랜드 ${BRANDS.length}곳`;
  const save = () => storage.set('findPrefs', prefs);

  els.search.addEventListener(
    'input',
    debounce(() => {
      query = els.search.value.trim();
      shown = PAGE;
      soolShown = 0;
      prefs.cat = 'all';
      render();
    }, 150),
  );
  els.cats.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    prefs.cat = btn.dataset.cat;
    shown = PAGE;
    soolShown = 0;
    save();
    render();
  });
  // 제품 화면에서 찜을 바꾸면 "⭐ 찜" 칩과 별표도 새로
  document.addEventListener('favorites:change', () => {
    if (!document.getElementById('view-find').hidden) render();
  });
  // 우리 술 자료를 다 받으면 다시 (처음 한 번)
  document.addEventListener('sool:ready', () => {
    if (query || prefs.cat === 'traditional') render();
  });
  els.sool.addEventListener('click', (e) => {
    if (!e.target.closest('[data-sool-more]')) return;
    soolShown = (soolShown || 12) + 24;
    render();
  });
  els.sort.addEventListener('change', () => {
    prefs.sort = els.sort.value;
    save();
    render();
  });
  els.more.addEventListener('click', () => {
    shown += PAGE;
    render();
  });
  // 술 백과 검색의 "모두 보기": 같은 검색어로 이 탭 열기
  document.addEventListener('click', (e) => {
    const more = e.target.closest('[data-find-query]');
    if (!more) return;
    query = els.search.value = more.dataset.findQuery;
    shown = PAGE;
    soolShown = 0;
    prefs.cat = 'all';
    render();
  });
  const view = document.getElementById('view-find');
  view.addEventListener('click', (e) => {
    const card = e.target.closest('[data-product]');
    if (!card) return;
    const p = PRODUCTS.find((x) => x.id === card.dataset.product);
    if (p) openProduct(p);
  });
  view.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('[data-product]');
    if (!card) return;
    e.preventDefault();
    const p = PRODUCTS.find((x) => x.id === card.dataset.product);
    if (p) openProduct(p);
  });
  render();
}

/** #find/<제품 id> 로 들어오면 그 제품 상세를 바로 열기 */
export function showFind(sub = '') {
  const p = sub && PRODUCTS.find((x) => x.id === sub);
  if (p) openProduct(p);
}
