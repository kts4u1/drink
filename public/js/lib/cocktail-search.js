// 칵테일 이름으로 레시피 찾기 (순수 함수)
import { FILLER, soundMatch } from './drink-search.js';
import { norm } from './search.js';

const ABOUT = new Set(['칵테일', '레시피', '만들기', '만드는법', '만드는', '법', '제조', '제조법', '비율', '황금비율', '재료', '집에서']);
// 주재료 술을 부르는 말 ("보드카 칵테일", "럼 칵테일")
const BASES = [
  ['위스키', ['위스키', '버번', '스카치']],
  ['브랜디', ['브랜디', '코냑', '꼬냑']],
  ['보드카', ['보드카']],
  ['진', ['진', '드라이진']],
  ['럼', ['럼', '럼주']],
  ['데킬라', ['데킬라', '테킬라', '메스칼']],
  ['리큐르', ['리큐르', '깔루아', '베일리스']],
  ['와인', ['와인', '샴페인', '스파클링']],
  ['맥주', ['맥주']],
  ['소주', ['소주']],
  ['막걸리', ['막걸리']],
  ['사케', ['사케']],
  ['무알코올', ['무알콜', '무알코올', '논알콜', '논알코올', '무알콜칵테일', '목테일']],
];
const baseOf = (w) => BASES.find(([, words]) => words.includes(w))?.[0];

/** → { list, all: "칵테일"처럼 종류만 적어서 보여 주는 목록인지 } */
export function searchCocktails(cocktails, query) {
  const raw = String(query ?? '').normalize('NFC').trim().split(/\s+/).map(norm).filter(Boolean);
  if (!raw.length) return { list: [], all: false };
  // "보드카칵테일"처럼 붙여 쓴 말
  const tokens = raw.flatMap((w) => (/^.+칵테일$/.test(w) ? [w.replace(/칵테일$/, ''), '칵테일'] : [w]));
  const about = tokens.some((w) => ABOUT.has(w) || w === '목테일' || w === '무알콜칵테일');
  const words = tokens.filter((w) => !ABOUT.has(w) && !FILLER.has(w));
  if (!words.length) return about ? { list: cocktails.filter((c) => c.basic), all: true } : { list: [], all: false };

  const base = words.length === 1 && about ? baseOf(words[0]) : null;
  if (base) return { list: cocktails.filter((c) => c.base.includes(base)), all: true };

  const word = words.join('');
  // "섹스 온 더 비치"처럼 이름에 "더"가 들어가는 칵테일은 빼지 않은 말로
  const full = tokens.filter((w) => !ABOUT.has(w)).join('') || word;
  if (word.length < 2) return { list: [], all: false };
  const hits = [];
  for (const c of cocktails) {
    const names = [c.name, c.en, ...c.alias].map(norm);
    // 두 글자는 칵테일 이름의 앞부분일 때만 ("매실"이 유자 하이볼의 다른 이름 "매실 하이볼"에 맞지 않게)
    const s = Math.max(...names.map((n, i) => (n === word || n === full ? 4 : n.startsWith(word) && (word.length >= 3 || i === 0) ? 3 : word.length >= 3 && n.includes(word) ? 2 : 0)));
    if (s) hits.push({ c, s });
  }
  // 술 이름("위스키", "진")만 적었으면 칵테일을 찾는 게 아님
  if (baseOf(word) && !about) return { list: [], all: false };
  if (!hits.length && word.length >= 3) {
    for (const c of cocktails) {
      const s = Math.max(...[c.name, ...c.alias].map((n) => soundMatch(word, n)));
      if (s >= (word.length >= 4 ? 1 : 2)) hits.push({ c, s });
    }
  }
  const top = Math.max(0, ...hits.map((h) => h.s));
  // 이름이 똑같은 게 있으면 그것과 이름이 이어지는 것만 ("마티니" → 마티니, 에스프레소 마티니)
  return { list: hits.filter((h) => top < 4 || h.s >= 2).sort((a, b) => b.s - a.s || a.c.name.length - b.c.name.length).map((h) => h.c), all: false };
}
