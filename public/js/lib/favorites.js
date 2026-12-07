// 찜 목록·최근 본 제품: 제품 id 배열 다루기 (화면·테스트 공통, 저장은 favorites.js)

export const MAX_RECENT = 12;

/** 찜 켜고 끄기 (새로 찜한 것이 맨 앞) */
export function toggleId(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];
}

/** 최근 본 제품에 넣기 (맨 앞으로, 같은 것은 하나만, 최대 max 개) */
export function pushRecent(list, id, max = MAX_RECENT) {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

/** 저장된 값 정리: 배열이 아니거나, 목록에서 빠진 제품, 중복은 버림 */
export function cleanIds(list, validIds) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((id) => typeof id === 'string' && validIds.has(id)))];
}
