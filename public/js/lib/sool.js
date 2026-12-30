// 우리 술 자료(전통주 1,200여 종)에서 찾기 — 화면이 없는 순수 함수
//
//   이름      "오미로제", "문경바람", "해창막걸리"
//   양조장    "양촌양조", "배혜정도가"
//   지역·종류  "강원도 막걸리", "영동 와인", "제주 증류주", "전통주"
//   재료      "오디주", "땅콩막걸리", "국화주"
//   음식·도수  "파전 막걸리", "40도 증류주" (종류나 지역을 같이 적었을 때)
//
// 항목: { n 이름, t 분류, a 도수, v ml, m 양조장, r 지역, c 표시, w 수상, i 재료, p 음식 }
import { FILLER, hasMeaning, soundMatch } from './drink-search.js';
import { norm } from './search.js';

export const SOOL_TYPES = {
  mak: { name: '막걸리·탁주', emoji: '🌾', serve: '마시기 전에 천천히 뒤집어 섞고, 5~10℃로 차갑게 드세요. 생막걸리는 냉장 보관하고 표시된 날짜 안에 마셔요.' },
  yak: { name: '약주·청주', emoji: '🍶', serve: '8~12℃로 차갑게, 작은 잔이나 화이트 와인잔에 드세요. 남으면 마개를 막아 냉장 보관하고 1~2주 안에 마셔요.' },
  jeung: { name: '증류주', emoji: '🥃', serve: '작은 잔에 조금씩, 또는 얼음을 넣어 천천히 드세요. 탄산수·토닉워터를 1:3으로 섞으면 하이볼이 돼요. 상온에 두고 오래 마실 수 있어요.' },
  gwa: { name: '과실주·한국 와인', emoji: '🍇', serve: '화이트·로제·스파클링은 6~10℃로 차갑게, 레드는 14~16℃로 드세요. 딴 뒤에는 냉장고에서 3~5일 안에 마셔요.' },
  liq: { name: '리큐르·기타', emoji: '🌿', serve: '향과 단맛이 있어 차갑게 그냥 마시거나 얼음·탄산수를 섞어 마시면 좋아요.' },
  '': { name: '우리 술', emoji: '🍶', serve: '병에 적힌 보관 방법과 날짜를 확인하고 차갑게 드세요.' },
};

// 종류를 부르는 말. alone: 그 말만 적어도 우리 술을 찾는 말 (소주·와인은 다른 술일 때가 더 많아서 아님)
const TYPE_WORDS = [
  [/^(생)?(막걸리|막걸이|탁주|동동주)$/, ['mak'], true],
  [/^(약주|청주|약청주)$/, ['yak'], true],
  [/^(증류식소주|전통소주|우리소주|한국위스키)$/, ['jeung'], true],
  [/^(소주|증류주)$/, ['jeung'], false],
  [/^(한국와인|국산와인|우리와인|국내와인|과실주|과일주)$/, ['gwa'], true],
  [/^(와인)$/, ['gwa'], false],
  [/^(리큐르|리큐어|혼성주)$/, ['liq'], false],
  [/^(전통주|우리술|민속주|한국술|지역술|특산주|지역특산주|토속주|명주|가양주)$/, ['mak', 'yak', 'jeung', 'gwa', 'liq', ''], true],
];
const typeOfWord = (w) => TYPE_WORDS.find(([re]) => re.test(w));
const SPLIT = /^(.+?)(생막걸리|막걸리|동동주|탁주|약주|청주|증류주|소주|와인|전통주|우리술|명주|주|술)$/;

const SIDO = { 강원도: '강원', 경기도: '경기', 충청북도: '충북', 충청남도: '충남', 충청도: '충', 전라북도: '전북', 전라남도: '전남', 전라도: '전', 경상북도: '경북', 경상남도: '경남', 경상도: '경', 제주도: '제주', 서울시: '서울', 부산시: '부산', 대구시: '대구', 인천시: '인천', 광주시: '광주', 대전시: '대전', 울산시: '울산', 세종시: '세종' };
const SIDO_SHORT = new Set(['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']);
// 지역 이름과 같지만 다른 뜻으로 쓰는 말
const NOT_PLACE = new Set(['양주', '청주', '고기', '진로']);
const CERT = { 식품명인: '식품명인', 명인: '식품명인', 무형문화재: '무형문화재', 찾아가는양조장: '찾아가는 양조장' };

const awards = (x) => (x.w ? x.w.split(',').length + (/대통령|대상|최우수|금상/.test(x.w) ? 3 : 0) : 0) + (x.c ? x.c.length * 2 : 0);

const cache = new WeakMap();
function indexOf(items) {
  let idx = cache.get(items);
  if (!idx) {
    idx = items.map((item) => ({ item, name: norm(item.n), words: item.n.split(/[\s()·]+/).map(norm).filter(Boolean), maker: norm(item.m), region: (item.r || '').split(' '), rank: awards(item) }));
    cache.set(items, idx);
  }
  return idx;
}

/** 지역: "강원"·"강원도"·"영동"·"영동군"·"충청도" */
function placeTest(word, idx) {
  if (NOT_PLACE.has(word)) return null;
  const sido = SIDO[word] || (SIDO_SHORT.has(word) ? word : '');
  if (sido && sido.length === 1) return (e) => e.region[0]?.startsWith(sido);
  const city = word.replace(/(시|군|구)$/, '');
  if (sido) return (e) => e.region[0] === sido || e.region[1]?.replace(/[시군구]$/, '') === sido;
  if (city.length < 2) return null;
  const test = (e) => e.region[1]?.replace(/[시군구]$/, '') === city;
  return idx.some(test) ? test : null;
}

/** 낱말 하나 → 항목마다 점수를 매기는 함수. strong 이면 이 말만으로도 우리 술을 찾는 것 */
function matcher(word, idx) {
  const type = typeOfWord(word);
  if (type) return { kind: type[2] ? 'type' : 'kind', score: (e) => (type[1].includes(e.item.t) ? 10 : 0) };
  if (CERT[word]) return { kind: 'cert', score: (e) => (e.item.c?.includes(CERT[word]) ? 20 : 0) };
  const abv = /^(\d{1,2}(?:\.\d)?)도$/.exec(word);
  const ml = /^(\d{3,4})ml$/.exec(word);
  if (ml) return { kind: 'size', score: (e) => (e.item.v === Number(ml[1]) ? 5 : 0) };

  const place = placeTest(word, idx);
  const ingredient = idx.some((e) => e.item.i?.includes(word)) ? word : '';
  const food = idx.some((e) => e.item.p?.includes(word)) ? word : '';
  const short = word.length < 3;
  const score = (e) => {
    let s = 0;
    if (e.name === word) s = 100;
    else if (e.words.includes(word)) s = 60;
    else if (!short && e.name.startsWith(word)) s = 55;
    else if (!short && e.words.some((w) => w.startsWith(word))) s = 45;
    else if (!short && e.name.includes(word)) s = 35;
    else if (short && word.length === 2 && e.words.some((w) => w.startsWith(word))) s = 20;
    if (e.maker && (e.maker === word || (!short && e.maker.includes(word)) || (word.length === 2 && e.maker.startsWith(word)))) s = Math.max(s, e.maker === word ? 50 : 40);
    if (place?.(e)) s = Math.max(s, 30);
    if (ingredient && e.item.i?.includes(ingredient)) s = Math.max(s, e.name.includes(ingredient) ? 33 : 28); // 이름에도 있으면 주재료
    if (abv && e.item.a != null && Math.abs(e.item.a - Number(abv[1])) <= 0.5) s = Math.max(s, 12);
    if (food && e.item.p?.includes(food)) s = Math.max(s, 8);
    return s;
  };
  // "선물"·"달콤한"처럼 다른 뜻으로 찾는 말은 이름에 우연히 들어 있어도 우리 술을 찾는 게 아님
  return { kind: place ? 'place' : ingredient ? 'ingredient' : abv ? 'abv' : food ? 'food' : hasMeaning(word) ? 'said' : 'name', score };
}

/** "땅콩막걸리" → [땅콩, 막걸리], "오디주" → [오디]. 그 말로 시작하는 술이 있으면 나누지 않음 */
function splitWord(word, idx) {
  const m = SPLIT.exec(word);
  if (!m || typeOfWord(word) || m[1].length < 2) return null;
  if (idx.some((e) => e.name.startsWith(word))) return null;
  const known = placeTest(m[1], idx) || idx.some((e) => e.item.i?.includes(m[1]) || e.name.startsWith(m[1]) || e.maker.startsWith(m[1]));
  if (!known) return null;
  return m[2] === '주' || m[2] === '술' ? [m[1]] : [m[1], m[2]];
}

const EMPTY = { list: [], strong: false, exact: null, dropped: false };

/**
 * → { list    맞는 술 (점수 → 수상·인증 순),
 *     exact   이름이 똑같은 술 하나,
 *     dropped 자료에 없는 뜻("선물")을 빼고 찾았는지,
 *     strong  우리 술을 찾는 말인지. 아니면(이름이 조금 비슷할 때) 다른 결과가 없을 때만 보여 주세요 }
 */
export function searchSool(items, query) {
  const text = String(query ?? '').normalize('NFC').trim();
  const joined = norm(text);
  if (joined.length < 2 || !items?.length) return EMPTY;
  const idx = indexOf(items);
  const byScore = (a, b) => b.s - a.s || b.e.rank - a.e.rank || a.e.item.n.length - b.e.item.n.length;
  const done = (hits, strong) => {
    const list = hits.sort(byScore).map((h) => h.e.item);
    const same = hits.find((h) => h.e.name === joined);
    return { list, strong: strong || !!same, exact: same?.e.item || null, dropped: false };
  };

  // 1) 붙여 쓴 전체가 이름에 있음 ("문경바람 백자", "해창 막걸리")
  const whole = matcher(joined, idx);
  const byName = new Map();
  if (joined.length >= 3 && !typeOfWord(joined)) {
    for (const e of idx) {
      const s = e.name === joined ? 100 : e.name.startsWith(joined) ? 70 : e.name.includes(joined) ? 45 : e.maker && e.maker.includes(joined) ? 50 : 0;
      if (s) byName.set(e, s);
    }
  }

  // 2) 낱말마다 맞는 술
  const raw = text.split(/\s+/).map(norm).filter((w) => w && !FILLER.has(w));
  // 띄어 쓴 두 낱말이 한 말이면 ("한국 와인", "증류식 소주", "찾아가는 양조장")
  for (let i = 0; i + 1 < raw.length; i++) {
    const two = raw[i] + raw[i + 1];
    if (typeOfWord(two) || CERT[two]) raw.splice(i, 2, two);
  }
  // 값으로 거르는 말은 이 자료에 가격이 없어서 찾지 않음
  if (raw.some((w) => /^\d+(만|천)원?/.test(w))) return byName.size ? done([...byName].map(([e, s]) => ({ e, s })), true) : EMPTY;
  const words = raw.length === 1 ? splitWord(raw[0], idx) || raw : raw.flatMap((w) => splitWord(w, idx) || [w]);
  let ms = words.map((w) => (w === joined ? whole : matcher(w, idx)));
  // "전통주 선물", "달콤한 막걸리": 자료에 없는 뜻은 빼고 종류·지역으로 찾음
  const before = ms.length;
  if (ms.some((m) => ['type', 'place', 'ingredient', 'cert'].includes(m.kind))) ms = ms.filter((m) => m.kind !== 'said');
  const dropped = before > ms.length;
  const kinds = new Set(ms.map((m) => m.kind));
  const hits = [];
  // "소주"·"와인"·"파전"·"40도"만 적었으면 우리 술을 찾는 말이 아님
  const about = ['type', 'cert', 'place', 'ingredient', 'name', 'said'].some((k) => kinds.has(k)) || (kinds.has('kind') && (kinds.has('food') || kinds.has('abv')));
  if (ms.length && about) {
    for (const e of idx) {
      let s = 0;
      for (const m of ms) {
        const one = m.score(e);
        if (!one) {
          s = 0;
          break;
        }
        s += one;
      }
      if (byName.has(e)) s = Math.max(s, byName.get(e));
      if (s) hits.push({ e, s });
    }
  } else for (const [e, s] of byName) hits.push({ e, s });

  if (hits.length) {
    const top = Math.max(...hits.map((h) => h.s));
    const meant = ['type', 'cert', 'place', 'ingredient'].some((k) => kinds.has(k)) || (kinds.has('kind') && ms.length > 1);
    return { ...done(hits, meant || (top >= 45 && !(kinds.size === 1 && kinds.has('said')))), dropped };
  }

  // 양조장·지역과 이름을 붙여 쓴 말 ("예천영탁" → 예천 + 영탁, "회곡안동소주")
  if (raw.length === 1 && joined.length >= 4 && /^[가-힣]+$/.test(joined)) {
    for (let i = 2; i <= joined.length - 2; i++) {
      const [a, b] = [joined.slice(0, i), joined.slice(i)];
      const place = placeTest(a, idx);
      const found = idx.filter((e) => (e.maker.startsWith(a) || place?.(e)) && e.name.startsWith(b));
      if (found.length) return done(found.map((e) => ({ e, s: 60 })), true);
    }
  }

  // 3) 소리가 비슷한 이름 (표기 차이·오타)
  if (joined.length < 3 || kinds.has('kind')) return EMPTY;
  const near = [];
  for (const e of idx) {
    const s = Math.max(soundMatch(joined, e.item.n), joined.length >= 4 ? soundMatch(joined, e.item.m || '') : 0);
    if (s) near.push({ e, s });
  }
  const best = Math.max(0, ...near.map((h) => h.s));
  return done(near.filter((h) => h.s === best), best === 3);
}
