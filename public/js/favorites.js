// 찜 목록·최근 본 제품 (이 기기에만 저장, 서버로 보내지 않음)
// 바뀌면 document 에 'favorites:change' / 'recent:change' 이벤트를 보내서 화면들이 다시 그려요.
import { PRODUCTS } from './content/index.js';
import { cleanIds, pushRecent, toggleId } from './lib/favorites.js';
import { storage } from './util.js';

const VALID = new Set(PRODUCTS.map((p) => p.id));
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));
const read = (key) => cleanIds(storage.get(key, []), VALID);

export const favoriteIds = () => read('favorites');
export const isFavorite = (id) => favoriteIds().includes(id);
/** 찜한 제품 (최근에 찜한 것부터) */
export const favoriteProducts = () => favoriteIds().map((id) => BY_ID.get(id));

/** 찜 켜고 끄기 → 켜졌으면 true */
export function toggleFavorite(id) {
  if (!VALID.has(id)) return false;
  const next = toggleId(favoriteIds(), id);
  storage.set('favorites', next);
  const on = next.includes(id);
  document.dispatchEvent(new CustomEvent('favorites:change', { detail: { id, on } }));
  return on;
}

export const recentProducts = () => read('recentProducts').map((id) => BY_ID.get(id));

export function addRecent(id) {
  if (!VALID.has(id)) return;
  storage.set('recentProducts', pushRecent(read('recentProducts'), id));
  document.dispatchEvent(new CustomEvent('recent:change'));
}

/** 제품 화면의 찜 버튼 */
export function favButtonHtml(id) {
  const on = isFavorite(id);
  return `<button type="button" class="fav-btn" data-fav="${id}" aria-pressed="${on}">${on ? '★ 찜했어요' : '☆ 찜하기'}</button>`;
}
