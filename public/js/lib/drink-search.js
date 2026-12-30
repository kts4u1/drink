// 술 통합 검색: 제품 목록 + 브랜드 사전을 한 번에 찾고, 사람들이 흔히 적는 말을 알아들어요.
//
//  - 표기 차이: 칭다오=칭따오, 꼬엥트로=쿠앵트로 (된소리·거센소리·ㅐ/ㅔ, 한두 글자 오타)
//  - 브랜드 + 나머지 말: "짐빔 애플", "지평막걸리", "글렌피딕 21년"
//  - 상황·나라·음식·가격: "일본 위스키", "가성비 와인", "삼겹살", "5만원 이하 위스키", "독한 술"
//
// 화면이 없는 순수 함수만 둡니다. 새 말을 가르치려면 WORDS 에 한 줄 더하면 돼요.
import { editDistance } from './label.js';
import { PRODUCT_FIELDS, fieldScore, norm } from './search.js';

// ---------- 소리로 견주기 ----------

const CHO = [...'ㄱㄱㄴㄷㄷㄹㅁㅂㅂㅅㅅㅇㅈㅈㅈㄱㄷㅂㅎ'];
const JUNG = [...'ㅏㅔㅏㅔㅓㅔㅓㅔㅗㅘㅚㅚㅗㅜㅓㅚㅣㅜㅡㅣㅣ'];
const JONG = ['', ...'ㄱㄱㄱㄴㄴㄴㄷㄹㄹㄹㄹㄹㄹㄹㄹㅁㅂㅂㄷㄷㅇㄷㄷㄱㄷㅂㄷ'];

/** 비슷하게 들리는 글자를 하나로 모은 음절 목록 ("칭따오"·"칭다오" → 같은 값) */
export function soundSyllables(text) {
  return [...norm(text)].map((ch) => {
    const code = ch.charCodeAt(0) - 0xac00;
    if (code < 0 || code >= 11172) return ch;
    const cho = CHO[Math.floor(code / 588)];
    // ㅇ 은 소리가 없고, 외래어의 "으"는 있어도 없어도 같은 말로 봄 (스미노프·스미노ㅍ)
    const jung = JUNG[Math.floor((code % 588) / 28)];
    return (cho === 'ㅇ' ? '' : cho) + (jung === 'ㅡ' ? '' : jung) + JONG[code % 28];
  });
}

const soundCache = new Map();
function sound(text) {
  let v = soundCache.get(text);
  if (!v) soundCache.set(text, (v = soundSyllables(text)));
  return v;
}

const isHangul = (s) => /^[가-힣0-9]+$/.test(s);

/** 소리가 비슷한지 0(다름) ~ 3(거의 같음). 짧은 말은 엄격하게, 긴 말은 한두 소리 틀려도 봐줌 */
export function soundMatch(word, name) {
  const w = norm(word);
  const n = norm(name);
  if (w.length < 2 || n.length < 2 || !isHangul(w)) {
    // 영문은 긴 말만 오타 한 글자
    if (w.length >= 5 && n.length >= 5 && /^[a-z0-9]+$/.test(w)) return editDistance(w, n.slice(0, Math.max(w.length, n.length - 1)), 1) <= 1 ? 1 : 0;
    return 0;
  }
  const a = sound(w);
  const b = sound(n);
  const same = (i) => a.every((s, k) => s === b[i + k]);
  if (a.length <= b.length) {
    if (same(0)) return a.length === b.length ? 3 : 2;
    if (a.length >= 3) for (let i = 1; i + a.length <= b.length; i++) if (same(i)) return 2;
  }
  // 오타: 세 글자 이상이고, 첫 글자는 비슷해야 함
  if (a.length < 3) return 0;
  const aj = a.join('');
  if (aj.length < 6) return 0;
  const allow = aj.length >= 13 ? 2 : 1;
  for (let len = a.length - 1; len <= a.length + 1; len++) {
    if (len < 3 || len > b.length) continue;
    // 글자 수가 다르면 이름 전체와 견줄 때만 ("글렌" 같은 앞부분이 우연히 맞는 일 막기)
    if (len !== a.length && len !== b.length) continue;
    const bj = b.slice(0, len).join('');
    if (a[0][0] !== b[0][0]) continue;
    if (editDistance(aj, bj, allow) <= allow) return 1;
  }
  return 0;
}

// ---------- 뜻이 있는 말 ----------

const SPIRITS = ['whisky', 'brandy', 'vodka', 'gin', 'rum', 'tequila', 'liqueur'];
const about = (x) => `${x.sub || ''} ${x.style || ''} ${x.notes || ''} ${x.name || ''} ${x.ko || ''}`;
// 포도·산지처럼 설명에만 적혀 있어도 되는 말
const said = (x) => `${about(x)} ${from(x)} ${x.desc || ''} ${x.flagship || ''} ${(x.lines || []).join(' ')}`;
const kindOf = (x) => `${x.sub || ''} ${x.style || ''}`;
const from = (x) => `${x.country || ''} ${x.origin || ''}`;
const cat = (...ids) => (x) => ids.includes(x.cat);
const kind = (re, ...cats) => (x) => (!cats.length || cats.includes(x.cat)) && re.test(kindOf(x));
const taste = (re, ...cats) => (x) => (!cats.length || cats.includes(x.cat)) && re.test(about(x));
const told = (re, ...cats) => (x) => (!cats.length || cats.includes(x.cat)) && re.test(said(x));
const place = (re, ...cats) => (x) => (!cats.length || cats.includes(x.cat)) && re.test(from(x));
const tag = (...ids) => (x) => ids.some((t) => x.tags?.includes(t));
const RED = /레드|카베르네|쉬라즈|시라|피노 누아|말벡|메를로|진판델|네비올로|산지오베제|템프라니요|카르메네르|프리미티보|가르나차|보졸레|키안티|수퍼 투스칸|리오하|포므롤|생테밀리옹|등급 그랑 크뤼/;
const WHITE = /화이트|샤르도네|소비뇽 블랑|리슬링|샤블리|피노 그리(?!지오 로제)|알자스|상세르|게뷔르츠|알바리뇨/;
const FIZZ = /스파클링|샴페인|카바|프로세코|아스티|약발포|크레망/;
const NO_ALCOHOL = (x) => (x.abv != null && x.abv < 1) || /무알코올/.test(kindOf(x)) || (!x.price && (x.lines || []).some((l) => /0\.0|논알콜|알코올프리|제로 0/.test(l)));

/** 음식 → 어울리는 술 (백과의 "어울리는 음식"과 같은 기준). 제품에 적어 둔 pair 가 있으면 그쪽을 먼저 보여 줌 */
const FOODS = [
  [['삼겹살', '돼지고기', '목살', '갈비', '돼지갈비', '고기', '바비큐', 'bbq', '제육', '제육볶음', '곱창', '막창', '대창'], (x) => cat('soju')(x) || kind(/라거/, 'beer')(x) || (x.cat === 'wine' && /쉬라즈|말벡|진판델|카르메네르/.test(about(x)))],
  [['스테이크', '소고기', '한우', '양갈비', '양고기', '등심', '안심', '불고기'], (x) => x.cat === 'wine' && RED.test(about(x)) && (x.body ?? 3) >= 4],
  [['회', '초밥', '스시', '사시미', '해산물', '생선', '생선회', '방어', '대방어', '연어', '참치', '조개', '새우', '랍스터', '대게', '킹크랩', '꽃게'], (x) => cat('sake')(x) || (x.cat === 'wine' && /소비뇽 블랑|샤블리|스파클링|샴페인|카바|알바리뇨/.test(about(x))) || kind(/청주|약주/, 'traditional')(x)],
  [['굴', '석화'], (x) => x.cat === 'wine' && /샤블리|소비뇽 블랑|샴페인|카바|스파클링/.test(about(x))],
  [['치킨', '후라이드', '양념치킨', '튀김', '돈까스', '감자튀김', '햄버거', '버거'], (x) => kind(/라거|밀맥주|필스너/, 'beer')(x) || (x.cat === 'wine' && /카바|스파클링/.test(kindOf(x)))],
  [['피자'], (x) => kind(/라거|에일|밀맥주/, 'beer')(x) || (x.cat === 'wine' && /산지오베제|토스카나|프리미티보|키안티/.test(about(x)))],
  [['파스타', '스파게티', '라자냐'], (x) => x.cat === 'wine' && /산지오베제|토스카나|키안티|샤르도네|프리미티보|이탈리아/.test(`${about(x)} ${from(x)}`)],
  [['치즈', '하몽', '살라미', '샤퀴테리', '올리브', '감바스'], (x) => x.cat === 'wine' && (RED.test(about(x)) || FIZZ.test(kindOf(x)) || /포트|셰리/.test(kindOf(x)))],
  [['전', '파전', '김치전', '부침개', '빈대떡', '두부김치', '해물파전', '도토리묵'], (x) => /막걸리/.test(`${about(x)}`) && x.cat === 'traditional'],
  [['족발', '보쌈', '수육', '홍어', '순대', '국밥', '감자탕', '찌개', '닭발', '골뱅이'], (x) => cat('soju')(x) || (x.cat === 'traditional' && /막걸리|약주/.test(about(x)))],
  [['떡볶이', '매운음식', '매운', '매콤한', '매운거', '마라탕', '불닭'], (x) => (x.cat === 'traditional' && /막걸리/.test(about(x))) || (x.cat === 'wine' && /모스카토|리슬링|약발포/.test(about(x))) || kind(/밀맥주|라거/, 'beer')(x)],
  [['양꼬치', '중식', '중국음식', '탕수육', '깐풍기', '마라', '훠궈', '짬뽕', '짜장면', '마라샹궈'], (x) => cat('baijiu')(x) || (x.cat === 'beer' && /중국/.test(from(x)))],
  [['케이크', '초콜릿', '아이스크림', '디저트', '과일'], (x) => tag('dessert')(x) || (x.cat === 'wine' && /모스카토|스위트|포트|아이스와인/.test(about(x)))],
];

// w: 알아듣는 말, t: 해당하는지 (제품·브랜드 둘 다에 씀), l: 화면에 보일 이름, g: 종류를 정하는 말인지(cat) 거르는 말인지
const W = (w, t, extra = {}) => ({ w, t, l: w[0], ...extra });
export const WORDS = [
  // 종류
  W(['위스키', '위스끼', 'whisky', 'whiskey'], cat('whisky'), { g: 'cat' }),
  W(['와인', '포도주', 'wine'], cat('wine'), { g: 'cat' }),
  W(['맥주', '비어', 'beer'], cat('beer'), { g: 'cat' }),
  W(['소주', 'soju'], (x) => x.cat === 'soju' || (x.cat === 'traditional' && /소주/.test(kindOf(x))), { g: 'cat', sort: (a, b) => (b.cat === 'soju') - (a.cat === 'soju') }),
  W(['막걸리', '탁주', '동동주', 'makgeolli'], (x) => x.cat === 'traditional' && /막걸리|탁주/.test(about(x)), { g: 'cat' }),
  W(['전통주', '우리술', '한국술', '민속주'], cat('traditional'), { g: 'cat' }),
  W(['사케', '일본주', '니혼슈', '정종', 'sake'], cat('sake'), { g: 'cat' }),
  W(['청주', '약주'], (x) => /청주|약주/.test(kindOf(x)) || (x.cat === 'sake' && !/쇼추|우메슈|매실/.test(kindOf(x))), { g: 'cat' }),
  W(['과실주', '과일주'], (x) => x.cat === 'traditional' && /과실주|매실|복분자|와인|사과/.test(about(x)), { g: 'cat' }),
  W(['사과와인', '사과주', '사과술', '애플사이더', '시드르', '사이더'], (x) => /사과 (발효주|브랜디|증류주)/.test(kindOf(x)), { l: '사과술' }),
  W(['오미자', '오미자와인', '오미자주'], told(/오미자/)),
  W(['매실주', '매실'], (x) => /매실|우메슈/.test(about(x)), { g: 'cat' }),
  W(['코냑', '꼬냑', '브랜디', 'cognac', 'brandy'], cat('brandy'), { g: 'cat' }),
  W(['보드카', '보드까', 'vodka'], cat('vodka'), { g: 'cat' }),
  W(['진', '드라이진', 'gin'], cat('gin'), { g: 'cat' }),
  W(['럼', '럼주', 'rum'], cat('rum'), { g: 'cat' }),
  W(['아르마냑', '알마냑'], kind(/아르마냑/, 'brandy'), { g: 'cat' }),
  W(['칼바도스', '깔바도스'], kind(/칼바도스|사과 브랜디/, 'brandy'), { g: 'cat' }),
  W(['그라파', '그라빠'], kind(/그라파/, 'brandy'), { g: 'cat' }),
  W(['피스코', 'pisco'], kind(/피스코/, 'brandy'), { g: 'cat' }),
  W(['카샤사', '까샤사', 'cachaca'], kind(/카샤사/, 'rum'), { g: 'cat' }),
  W(['이과두주', '얼궈터우'], kind(/이과두주/, 'baijiu')),
  W(['데킬라', '테킬라', '떼낄라', '데낄라', 'tequila'], cat('tequila'), { g: 'cat' }),
  W(['메스칼', '메즈칼', 'mezcal'], kind(/메스칼/, 'tequila'), { g: 'cat' }),
  W(['리큐르', '리큐어', 'liqueur'], cat('liqueur'), { g: 'cat' }),
  W(['고량주', '백주', '빼갈', '배갈', '백간', '빽알', '중국술', '중국주', '바이주'], cat('baijiu'), { g: 'cat' }),
  W(['양주', '독주'], cat(...SPIRITS), { g: 'cat' }),
  W(['캔하이볼', '하이볼캔', '츄하이', 'rtd', '캔칵테일'], (x) => x.cat === 'cocktail', { g: 'cat', l: '캔 하이볼' }),
  W(['준마이', '준마이긴조', '다이긴조', '준마이다이긴조', '다이긴죠', '긴조', '긴죠', '토쿠베츠준마이', '토쿠베츠', '혼조조', '혼죠조', '나마자케', '니고리', '니고리자케'], (x) => x.cat === 'sake' && !/쇼추|우메슈|리큐르|아와모리/.test(kindOf(x)), { l: '사케' }),
  W(['쇼추', '쇼츄', '소츄', '일본소주'], kind(/쇼추/), { g: 'cat', l: '일본 소주(쇼추)' }),
  // 와인 갈래
  W(['레드와인', '적포도주'], (x) => x.cat === 'wine' && RED.test(about(x)) && !FIZZ.test(kindOf(x)), { g: 'cat', l: '레드 와인' }),
  W(['레드'], (x) => x.cat === 'wine' && RED.test(about(x)) && !FIZZ.test(kindOf(x))),
  W(['화이트와인', '백포도주'], (x) => x.cat === 'wine' && WHITE.test(about(x)) && !FIZZ.test(kindOf(x)), { g: 'cat', l: '화이트 와인' }),
  W(['화이트'], (x) => x.cat === 'wine' && WHITE.test(about(x)) && !FIZZ.test(kindOf(x))),
  W(['로제와인', '로제', '핑크와인'], (x) => x.cat === 'wine' && /로제|핑크/.test(about(x))),
  W(['스파클링와인', '스파클링', '발포와인', '거품와인', '탄산와인'], (x) => x.cat === 'wine' && FIZZ.test(about(x)), { l: '스파클링' }),
  W(['샴페인', '샴폐인', '삼페인', 'champagne'], (x) => x.cat === 'wine' && /샴페인/.test(kindOf(x)), { g: 'cat' }),
  W(['까바', '카바', 'cava'], kind(/카바/, 'wine')),
  W(['프로세코', '프로세꼬', 'prosecco'], kind(/프로세코/, 'wine')),
  W(['디저트와인', '스위트와인', '단와인', '달달한와인', '달콤한와인'], (x) => x.cat === 'wine' && ((x.sweet ?? 0) >= 4 || /모스카토|스위트|소테른|아이스와인|포트/.test(about(x))), { g: 'cat', l: '달콤한 와인' }),
  W(['아이스와인'], taste(/아이스와인/, 'wine'), { g: 'cat' }),
  W(['내추럴와인', '내추럴', '네추럴와인', '네츄럴와인', '내츄럴와인', '오렌지와인'], taste(/내추럴|오렌지 와인/, 'wine'), { l: '내추럴 와인' }),
  W(['포트와인', '포트'], kind(/포트/, 'wine')),
  W(['주정강화', '주정강화와인', '마데이라', '마르살라'], kind(/포트|셰리|마데이라/, 'wine'), { l: '주정강화 와인' }),
  W(['피노그리지오', '피노그리', '피노그리죠'], told(/피노 그리/, 'wine'), { l: '피노 그리지오' }),
  W(['토카이', '귀부와인', '소테른'], told(/토카이|귀부|소테른/, 'wine'), { l: '귀부 와인' }),
  W(['베르무트', '버무스', '베르무스'], kind(/베르무트/, 'wine')),
  W(['까베르네', '카베르네', '까쇼', '카쇼', '까베르네소비뇽', '카베르네소비뇽', '까베르네쇼비뇽', '카버네', 'cabernet'], taste(/카베르네|까베르네|보르도|나파 밸리|칠레 와인/, 'wine'), { l: '카베르네 소비뇽' }),
  W(['메를로', '메를롯', '멜롯'], told(/메를로|포므롤|생테밀리옹/, 'wine')),
  W(['쉬라즈', '시라즈', '쉬라', '시라', 'shiraz', 'syrah'], taste(/쉬라즈|시라|론 와인/, 'wine')),
  W(['피노누아', '피노누와', '피노', 'pinot'], taste(/피노 누아|부르고뉴/, 'wine'), { l: '피노 누아' }),
  W(['샤르도네', '샤도네이', '샤도네', 'chardonnay'], taste(/샤르도네|샤블리|부르고뉴/, 'wine')),
  W(['소비뇽블랑', '쇼비뇽블랑', '소블', '쇼블', '소비뇽', 'sauvignon'], (x) => x.cat === 'wine' && (/소비뇽 블랑|상세르/.test(about(x)) || /뉴질랜드/.test(from(x))), { l: '소비뇽 블랑' }),
  W(['리슬링', '리즐링', 'riesling'], taste(/리슬링|알자스/, 'wine')),
  W(['게뷔르츠트라미너', '게뷔르츠', '비오니에', '알자스'], (x) => x.cat === 'wine' && /알자스/.test(said(x)), { l: '향이 화려한 화이트(알자스)' }),
  W(['모스카토', '모스까또', '모스카또', '모스까토', 'moscato'], told(/모스카토|아스티/, 'wine')),
  W(['말벡', '말백', 'malbec'], (x) => x.cat === 'wine' && (/말벡/.test(about(x)) || /아르헨티나/.test(from(x)))),
  W(['진판델', '진펀델', 'zinfandel'], told(/진판델/, 'wine')),
  W(['템프라니요', '템프라니오', '뗌프라니요', 'tempranillo'], (x) => x.cat === 'wine' && (/템프라니요|리오하/.test(`${about(x)} ${from(x)}`))),
  W(['그르나슈', '그르나쉬', '가르나차', 'grenache', 'garnacha'], told(/가르나차|그르나슈|샤토뇌프/, 'wine'), { l: '그르나슈(가르나차)' }),
  W(['알바리뇨', '알바리뉴', '알바리노', 'albarino'], told(/알바리뇨|비뉴 베르드/, 'wine')),
  W(['그뤼너벨트리너', '그뤼너', '그뤼너펠트리너'], told(/그뤼너/, 'wine'), { l: '그뤼너 벨트리너' }),
  W(['토론테스', '또론테스', '토론떼스'], told(/토론테스/, 'wine')),
  W(['슈냉블랑', '슈넹블랑', '슈낭블랑'], told(/슈냉 블랑/, 'wine'), { l: '슈냉 블랑' }),
  W(['바르베라', '바르베라다스티'], told(/바르베라/, 'wine')),
  W(['네로다볼라'], told(/네로 다볼라|시칠리아/, 'wine'), { l: '네로 다볼라' }),
  W(['슈퍼투스칸', '수퍼투스칸'], told(/슈퍼 투스칸|수퍼 투스칸|수퍼투스칸|슈퍼투스칸/, 'wine'), { l: '슈퍼 투스칸' }),
  W(['프란치아코르타', '프란차코르타'], told(/프란치아코르타/, 'wine')),
  W(['크레망', '끄레망'], told(/크레망/, 'wine')),
  W(['산지오베제', '끼안티', '키안티', '키안띠', 'chianti'], taste(/산지오베제|키안티|토스카나/, 'wine'), { l: '키안티·산지오베제' }),
  W(['네비올로', '바롤로', '바르바레스코', 'barolo'], told(/바롤로|네비올로|바르바레스코/, 'wine'), { l: '바롤로' }),
  W(['프리미티보', 'primitivo'], told(/프리미티보/, 'wine')),
  W(['아마로네', 'amarone'], told(/아마로네|발폴리첼라/, 'wine')),
  W(['보졸레', '보졸레누보', '보졸레빌라쥬', '보졸레빌라주'], told(/보졸레/, 'wine')),
  W(['보르도', '볼도'], (x) => x.cat === 'wine' && /보르도/.test(`${about(x)} ${from(x)}`)),
  W(['부르고뉴', '브루고뉴', '버건디'], (x) => x.cat === 'wine' && /부르고뉴/.test(`${about(x)} ${from(x)}`)),
  W(['나파', '나파밸리', '나파벨리'], (x) => x.cat === 'wine' && /나파/.test(`${about(x)} ${from(x)}`), { l: '나파 밸리' }),
  W(['제브리샹베르땡', '쥬브레샹베르땡', '주브레샹베르탱', '샹베르탱', '샹볼뮈지니', '본로마네', '뫼르소', '몽라쉐', '포마르', '볼네이'], (x) => x.cat === 'wine' && /부르고뉴/.test(said(x)), { l: '부르고뉴' }),
  W(['론', '꼬뜨뒤론', '코트뒤론', '에르미타쥬', '에르미타주', '샤토네프뒤파프', '샤또네프뒤파프', '샤토뇌프뒤파프', '지공다스'], (x) => x.cat === 'wine' && /론 와인|샤토뇌프|시라 블렌드/.test(said(x)), { l: '론' }),
  W(['생테밀리옹', '쌩떼밀리옹', '생떼밀리옹'], told(/생테밀리옹/, 'wine')),
  W(['포이약', '뽀이약', '마고마을', '생쥘리앵', '메독', '오메독', '그랑크뤼', '그랑크뤼클라세'], told(/등급 그랑 크뤼|생쥘리앵|포이약|메독/, 'wine'), { l: '보르도 그랑 크뤼' }),
  W(['피노타지', 'pinotage'], told(/피노타지/, 'wine')),
  W(['몬테풀치아노'], told(/몬테풀치아노/, 'wine')),
  W(['까르미네르', '까르메네르', '카르메네르', '카르미네르'], told(/카르메네르|칠레 와인/, 'wine'), { l: '카르메네르' }),
  W(['말보로', '말보로소비뇽블랑'], (x) => x.cat === 'wine' && /뉴질랜드/.test(from(x)), { l: '말보로 소비뇽 블랑' }),
  W(['상그리아'], (x) => x.cat === 'wine' && (/상그리아/.test(said(x)) || (RED.test(about(x)) && tag('value')(x)))),
  W(['뱅쇼', '글루바인', '뱅쇼용', '뱅쇼와인'], (x) => x.cat === 'wine' && RED.test(about(x)) && (tag('value')(x) || x.tier === 1), { l: '뱅쇼용 레드' }),
  W(['쿠킹와인', '요리용와인', '요리용'], (x) => x.cat === 'wine' && tag('value')(x), { l: '요리에 쓰기 좋은' }),
  // 위스키 갈래
  W(['싱글몰트', '싱글몰트위스키', '싱몰', '몰트위스키', '몰트'], kind(/싱글 몰트/, 'whisky'), { l: '싱글 몰트', plain: true }),
  W(['블렌디드', '블렌디드위스키'], kind(/블렌디드/, 'whisky')),
  W(['버번', '버본', '버번위스키', 'bourbon'], kind(/버번|테네시/, 'whisky'), { l: '버번', plain: true }),
  W(['라이위스키', '라이', 'rye'], kind(/라이/, 'whisky'), { l: '라이 위스키' }),
  W(['스카치', '스카치위스키', 'scotch'], (x) => x.cat === 'whisky' && /스코틀랜드/.test(from(x))),
  W(['아이리시', '아이리쉬', '아이리시위스키', 'irish'], (x) => x.cat === 'whisky' && /아일랜드/.test(from(x))),
  W(['피트', '피트위스키', '스모키', '스모키한', '훈제향', '아일라'], (x) => x.cat === 'whisky' && (tag('smoky')(x) || x.smoky || /피트|스모키|아일라/.test(`${about(x)} ${from(x)}`)), { l: '스모키(피트)' }),
  W(['셰리', '쉐리', '셰리위스키', '쉐리위스키', '셰리캐스크', '쉐리캐스크'], taste(/셰리/, 'whisky', 'wine')),
  // 맥주·소주 갈래
  W(['라거', 'lager'], kind(/라거|필스너/, 'beer')),
  W(['에일', '에일맥주', 'ale'], kind(/에일|IPA|밀맥주/, 'beer')),
  W(['ipa', '아이피에이'], (x) => x.cat === 'beer' && /ipa/i.test(about(x)), { l: 'IPA' }),
  W(['흑맥주', '스타우트', '포터', '다크맥주', '다크라거'], (x) => x.cat === 'beer' && /스타우트|다크|흑맥주|포터/.test(`${about(x)}`)),
  W(['밀맥주', '바이젠', '바이스비어'], kind(/밀맥주|바이스|위트/, 'beer')),
  W(['수제맥주', '크래프트맥주'], (x) => x.cat === 'beer' && /IPA|에일|수제/.test(about(x)) && /한국|미국|영국/.test(from(x))),
  W(['트라피스트', '수도원맥주', '벨기에맥주'], (x) => x.cat === 'beer' && /트라피스트|애비/.test(kindOf(x)) , { l: '수도원 맥주' }),
  W(['람빅', '과일맥주', '사워맥주'], told(/람빅|사워|과일 맥주|라들러/, 'beer'), { l: '과일·사워 맥주' }),
  W(['수입맥주', '세계맥주'], (x) => x.cat === 'beer' && !/한국/.test(from(x)), { g: 'cat', l: '수입 맥주' }),
  W(['국산맥주', '한국맥주'], (x) => x.cat === 'beer' && /한국/.test(from(x)), { g: 'cat', l: '국산 맥주' }),
  W(['생맥주'], (x) => x.cat === 'beer' && /생맥주|드래프트/.test(said(x))),
  W(['발포주'], kind(/발포주/, 'beer')),
  W(['무알콜', '무알코올', '논알콜', '논알코올', '무알콜맥주', '논알콜맥주', '제로맥주', '알콜프리'], NO_ALCOHOL, { l: '무알코올', must: true }),
  W(['과일소주', '과일맛소주'], (x) => x.cat === 'soju' && /과일/.test(about(x)), { g: 'cat' }),
  W(['증류식소주', '증류주', '증류소주', '프리미엄소주', '고급소주'], (x) => /증류/.test(kindOf(x)) && ['traditional', 'soju'].includes(x.cat), { g: 'cat', l: '증류식 소주' }),
  W(['제로슈거', '제로소주', '제로', '무설탕'], (x) => ['soju', 'beer', 'cocktail'].includes(x.cat) && /제로|설탕을 넣지|무설탕/.test(about(x)), { l: '제로슈거' }),
  // 나라
  W(['한국', '국산', '국내'], place(/한국/)),
  W(['일본', '재패니즈', 'japanese'], place(/일본/)),
  W(['대만'], place(/대만/)),
  W(['중국'], place(/중국/)),
  W(['미국', '캘리포니아', '아메리칸'], place(/미국|캘리포니아/)),
  W(['캐나다'], place(/캐나다/)),
  W(['스코틀랜드'], place(/스코틀랜드/)),
  W(['스페이사이드'], (x) => x.cat === 'whisky' && /스페이사이드/.test(said(x))),
  W(['하이랜드'], (x) => x.cat === 'whisky' && /하이랜드/.test(`${kindOf(x)} ${from(x)}`)),
  W(['캠벨타운'], (x) => x.cat === 'whisky' && /캠벨타운/.test(from(x))),
  W(['아일랜드'], place(/아일랜드/)),
  W(['영국'], place(/영국|스코틀랜드|잉글랜드|웨일스/)),
  W(['프랑스', '불란서', '프렌치'], place(/프랑스/)),
  W(['이탈리아', '이태리'], place(/이탈리아/)),
  W(['스페인'], place(/스페인/)),
  W(['포르투갈'], place(/포르투갈/)),
  W(['독일'], place(/독일/)),
  W(['벨기에'], place(/벨기에/)),
  W(['체코'], place(/체코/)),
  W(['네덜란드'], place(/네덜란드/)),
  W(['러시아'], place(/러시아/)),
  W(['칠레'], place(/칠레/)),
  W(['아르헨티나'], place(/아르헨티나/)),
  W(['호주'], place(/호주/)),
  W(['뉴질랜드'], place(/뉴질랜드/)),
  W(['남아공', '남아프리카'], place(/남아공|남아프리카/)),
  W(['조지아', '그루지아'], place(/조지아(?! 주)/, 'wine')),
  W(['오스트리아'], place(/오스트리아/)),
  W(['헝가리'], place(/헝가리/)),
  W(['덴마크'], place(/덴마크/)),
  W(['스웨덴'], place(/스웨덴/)),
  W(['폴란드'], place(/폴란드/)),
  W(['브라질'], place(/브라질/)),
  W(['페루'], place(/페루/)),
  W(['베트남'], place(/베트남/)),
  W(['태국'], place(/태국/)),
  W(['필리핀'], place(/필리핀/)),
  W(['싱가포르'], place(/싱가포르/)),
  W(['오키나와', '아와모리'], (x) => x.cat === 'sake' && /오키나와|아와모리/.test(said(x)), { l: '아와모리(오키나와)' }),
  W(['인도'], place(/인도(?!네시아)/)),
  W(['멕시코'], place(/멕시코/)),
  W(['제주', '제주도'], (x) => /제주/.test(`${from(x)} ${about(x)}`)),
  W(['안동'], (x) => /안동/.test(`${from(x)} ${about(x)}`)),
  // 맛·세기
  W(['달달한', '달콤한', '단', '달달', '달콤', '스위트', '단맛', '안쓴'], (x) => (x.sweet ?? 0) >= 4),
  W(['드라이', '드라이한', '안단', '안달콤한', '달지않은', '담백한'], (x) => x.sweet != null && x.sweet <= 2),
  W(['부드러운', '순한', '가벼운', '목넘김좋은', '목넘김'], (x) => x.body != null && x.body <= 2),
  W(['진한', '묵직한', '무거운', '바디감', '풀바디'], (x) => (x.body ?? 0) >= 4),
  W(['상큼한', '산뜻한', '시원한', '청량한'], (x) => /산뜻|상큼|시트러스|라임|레몬|청량|깔끔/.test(about(x))),
  W(['독한', '도수높은', '센', '강한', '고도수', '캐스크스트렝스', '도수쎈', '쎈'], (x) => x.abv != null && x.abv >= (SPIRITS.includes(x.cat) ? 46 : ['traditional', 'baijiu', 'soju'].includes(x.cat) ? 40 : 14.5), { l: '도수 높은', sort: (a, b) => b.abv - a.abv }),
  W(['저도수', '저도주', '도수낮은', '약한', '알콜약한', '낮은도수', '도수약한'], (x) => x.abv != null && x.abv >= 0 && x.abv <= (SPIRITS.includes(x.cat) ? 36 : ['traditional', 'baijiu'].includes(x.cat) ? 13 : x.cat === 'soju' ? 13 : x.cat === 'wine' ? 10 : 4.2), { l: '도수 낮은', sort: (a, b) => a.abv - b.abv }),
  // 쓰임
  W(['선물', '선물용', '선물세트', '부모님', '부모님선물', '아버지', '아빠', '장인어른', '어른', '어르신', '상사', '명절', '명절선물', '설선물', '추석선물', '설날', '설', '추석', '환갑', '승진'], tag('gift'), { l: '선물용' }),
  W(['집들이', '홈파티', '파티', '모임', '연말', '크리스마스', '송년회', '캠핑', '피크닉'], (x) => tag('party')(x) || (x.cat === 'wine' && FIZZ.test(kindOf(x))), { l: '여럿이 마시기 좋은' }),
  W(['데이트', '기념일', '생일', '프로포즈', '축하'], (x) => x.cat === 'wine' && (FIZZ.test(kindOf(x)) || tag('gift')(x)), { l: '기념일' }),
  W(['입문', '입문용', '초보', '초보자', '처음', '입문자'], tag('beginner'), { l: '입문용' }),
  W(['가성비', '저렴한', '싼', '값싼', '가성비좋은', '데일리', '저가', '갓성비'], (x) => tag('value')(x) || (x.tier === 1 && !x.price), { l: '가성비', sort: (a, b) => a.price[0] - b.price[0] }),
  W(['비싼', '고급', '최고급', '프리미엄'], (x) => (x.price ? x.price[0] >= (['whisky', 'wine', ...SPIRITS].includes(x.cat) ? 150000 : 30000) : x.tier === 4), { l: '고급', sort: (a, b) => b.price[1] - a.price[1] }),
  W(['하이볼', '하이볼용', 'highball'], (x) => tag('highball')(x) || x.cat === 'cocktail', { l: '하이볼' }),
  W(['칵테일', '칵테일용', 'cocktail'], (x) => tag('cocktail')(x) || x.cat === 'cocktail', { l: '칵테일' }),
  W(['소맥', '소맥용'], (x) => /소맥/.test(`${x.serve || ''} ${about(x)}`) || (x.cat === 'soju' && x.kca)),
  W(['탄산', '톡쏘는'], tag('sparkling')),
  W(['혼술', '혼자'], tag('sip', 'beginner'), { l: '혼술' }),
  // 파는 곳: 실제로 파는 걸 확인한 제품만 (제품의 at)
  W(['면세점', '면세'], (x) => ['whisky', 'brandy', 'vodka', 'gin', 'tequila', 'liqueur', 'baijiu'].includes(x.cat) && (tag('gift')(x) || (x.price && x.price[0] >= 60000)), { l: '면세점에서 많이 사는' }),
  W(['편의점', 'cu', 'gs25', '세븐일레븐', '이마트24'], (x) => x.at?.includes('cvs') || (x.price && ['beer', 'soju'].includes(x.cat)), { l: '편의점' }),
  W(['코스트코'], (x) => x.at?.includes('costco')),
  W(['트레이더스'], (x) => x.at?.includes('traders')),
  W(['창고형마트', '창고형'], (x) => x.at?.some((a) => a === 'costco' || a === 'traders'), { l: '창고형 마트' }),
  ...FOODS.map(([w, t]) => W(w, t, { food: true })),
];

// 찾는 데 도움이 안 되는 말 (빼고 찾음)
export const FILLER = new Set(['추천', '가격', '술', '종류', '순위', '맛있는', '좋은', '인기', '유명한', '베스트', '파는곳', '구매', '구입', '할인', '얼마', '어디', '세일', '행사', '최저가', '브랜드', '제품', '안주', '어울리는', '맞는', '같은', '병', '한병', '선물하기', '면세점', '마트', '이마트', '롯데마트', '홈플러스', '주류', '맛', '후기', '리뷰', '한잔', '마시기', '먹기', '용', '랑', '이랑', '에', '와', '과', '하고', '도수', '도수표', '신상', '요즘', '이번', '세트', '신제품', '많이', '파는', '찾는', '마실', '먹을', '때', '좋은술', '술추천', '더']);
const SUFFIX = /(이랑|하고|에는|에|랑|용|과|와|은|는|의)$/;

const WORD_MAP = new Map();
for (const e of WORDS) for (const w of e.w) if (!WORD_MAP.has(norm(w))) WORD_MAP.set(norm(w), e);

/** 술 이름이 아니라 뜻으로 찾는 말인지 ("선물"·"달콤한"·"일본") */
export const hasMeaning = (word) => WORD_MAP.has(norm(word));

const AGE = /^(\d{1,3})(년산|년|도|ml|미리|리터|l|병|캔|yo|year|years)?$/;

/** "25도" → 도수가 1도 안쪽으로 비슷한 술 */
function strength(w) {
  const m = /^(\d{1,2}(?:\.\d)?)도$/.exec(w);
  return m ? { l: `${m[1]}도`, t: (x) => x.abv != null && Math.abs(x.abv - Number(m[1])) <= 1 } : null;
}

/** "5만원 이하", "3만원대" → 가격 조건 */
function takePrice(text) {
  const m = /(\d+(?:\.\d+)?)\s*(만|천)\s*원?\s*(대|이하|미만|아래|안쪽|언더|이상|넘는|정도|쯤|내외)?/.exec(text);
  if (!m || (!m[3] && !/원/.test(m[0]))) return { text, price: null };
  const v = Number(m[1]) * (m[2] === '만' ? 10000 : 1000);
  const step = m[2] === '만' ? (v >= 100000 ? 100000 : 10000) : 1000;
  const lead = m[2] === '만' && v >= 100000 && v % 100000 ? 10000 : step; // 15만원대 → 15~16만
  let range;
  if (/이하|미만|아래|안쪽|언더/.test(m[3] || '')) range = [0, v];
  else if (/이상|넘는/.test(m[3] || '')) range = [v, Infinity];
  else if (m[3] === '대') range = [v, v + lead - 1];
  else range = [v * 0.8, v * 1.2];
  return { text: text.replace(m[0], ' '), price: { range, label: m[0].trim() } };
}
const mid = (p) => (p[0] + p[1]) / 2;
function priceFits(x, range) {
  if (!x.price) return false;
  if (range[0] === 0) return x.price[0] <= range[1] && mid(x.price) <= range[1] * 1.1;
  if (range[1] === Infinity) return mid(x.price) >= range[0];
  return x.price[0] <= range[1] && x.price[1] >= range[0];
}

// ---------- 낱말 나누기 ----------

/** 글자만 있는 말이 제품·브랜드에 그대로 들어 있는지 (문장이 아니라 이름으로 찾은 경우) */
function literal(word, index) {
  return index.some((e) => e.keys.some((k) => k.includes(word)));
}

/**
 * 붙여 쓴 말을 아는 낱말로 나눔: "일본위스키" → [일본, 위스키], "지평막걸리" → [지평, 막걸리]
 * 처음부터 끝까지 모두 아는 말일 때만 나눠요. (모르는 말이 섞이면 null)
 */
function segment(word, names) {
  const n = word.length;
  if (n < 3 || n > 24) return null;
  const best = Array(n + 1).fill(null);
  best[0] = [];
  for (let i = 0; i < n; i++) {
    if (!best[i]) continue;
    for (let j = i + 1; j <= n; j++) {
      const part = word.slice(i, j);
      const len = j - i;
      const known = (len >= 2 && (WORD_MAP.has(part) || names.has(part))) || (i > 0 && (FILLER.has(part) || (len === 1 && j === n && WORD_MAP.get(part)?.g === 'cat'))) || (AGE.test(part) && !/\d/.test(word[j] || ''));
      if (!known) continue;
      const cand = [...best[i], part];
      if (!best[j] || cand.length < best[j].length) best[j] = cand;
    }
  }
  return best[n]?.length > 1 ? best[n] : null;
}

const indexCache = new WeakMap();
/** 제품·브랜드의 이름들을 미리 정리해 둠 (검색할 때마다 다시 만들지 않게) */
function buildIndex(products, brands) {
  const hit = indexCache.get(products);
  if (hit && hit.brands === brands) return hit;
  const p = products.map((item) => ({ item, names: [item.name, item.en, ...(item.aliases || [])].filter(Boolean), keys: [item.name, item.en, ...(item.aliases || [])].filter(Boolean).map(norm) }));
  const b = brands.map((item) => {
    // "모엣 & 샹동", "마티니 (베르무트)" → 괄호 앞만, "토버모리·레칙" → 둘 다
    const names = [item.ko, item.ko.replace(/\s*\(.*\)/, ''), ...item.ko.split('·').map((s) => s.trim()), ...item.names, ...(item.also || [])];
    const uniq = [...new Set(names.filter(Boolean))];
    return { item, names: uniq, keys: [...new Set(uniq.map(norm))].filter(Boolean), lines: (item.lines || []).map((l) => ({ l, k: l.split('/').map(norm) })) };
  });
  const names = new Set();
  for (const e of b) for (const k of e.keys) if (k.length >= 2 && /[가-힣]/.test(k)) names.add(k);
  for (const e of b) for (const l of e.lines) for (const k of l.k) if (k.length >= 2) names.add(k);
  for (const e of p) for (const k of e.keys) if (k.length >= 2 && k.length <= 8 && /^[가-힣]+$/.test(k)) names.add(k);
  const out = { p, b, names, brands };
  indexCache.set(products, out);
  return out;
}

function tokens(query, idx) {
  const raw = String(query ?? '').normalize('NFC').trim().split(/\s+/).map(norm).filter(Boolean);
  // 띄어 쓴 말이 합쳐서 한 낱말이면 ("도수 낮은", "소비뇽 블랑", "샤또네프 뒤 파프")
  for (let i = 0; i < raw.length; i++) {
    for (const n of [3, 2]) {
      const joined = raw.slice(i, i + n).join('');
      if (i + n <= raw.length && WORD_MAP.has(joined)) {
        raw.splice(i, n, joined);
        break;
      }
    }
  }
  const out = [];
  for (const w of raw) {
    if (FILLER.has(w)) continue;
    if (WORD_MAP.has(w) || AGE.test(w) || literal(w, idx.p) || literal(w, idx.b)) {
      out.push(w);
      continue;
    }
    const bare = w.replace(SUFFIX, '');
    if (bare !== w && WORD_MAP.has(bare)) {
      out.push(bare);
      continue;
    }
    const parts = segment(w, idx.names) || (bare !== w && segment(bare, idx.names));
    if (parts) out.push(...parts.filter((x) => !FILLER.has(x)));
    else out.push(w);
  }
  return out;
}

// ---------- 찾기 ----------

/** 숫자는 앞뒤 숫자까지 같아야 함 ("7년"이 "17년"에 맞지 않게) */
const numberFits = (word, value) => new RegExp(`(^|\\D)${word}(?!\\d)`).test(norm(value));
/** 설명(맛·나라)은 낱말의 첫머리부터 맞아야 함 ("리카"가 "아메리카"에 맞지 않게) */
const startsInText = (word, value) => String(value ?? '').split(/[\s·,.()/&]+/).some((t) => norm(t).startsWith(word));

function productWordScore(entry, word) {
  let best = 0;
  const digits = /^\d/.test(word);
  const meaning = WORD_MAP.has(word);
  for (const [get, weight] of PRODUCT_FIELDS) {
    // 뜻이 있는 말(한국·진)은 뜻으로 찾으므로 설명 글에서는 찾지 않음
    if (weight < 6 && (meaning || word.length < 2)) continue;
    const v = get(entry.item);
    for (const t of Array.isArray(v) ? v : [v]) {
      if (!t) continue;
      if (digits && !numberFits(word, t)) continue;
      if (weight <= 2 && !startsInText(word, t)) continue;
      if (word.length < 2 && norm(t) !== word) continue;
      // 두 글자는 낱말 첫머리에서만 ("리지"가 "오리지널"에 맞지 않게)
      if (word.length === 2 && !startsInText(word, t) && !norm(t).startsWith(word)) continue;
      best = Math.max(best, fieldScore(word, t, weight));
    }
  }
  return best;
}

/** 브랜드 이름이 이 낱말에 맞는지: 100 같음 · 70 앞부분 · 40 가운데 */
function brandWordScore(entry, word) {
  let s = 0;
  const meaning = WORD_MAP.has(word);
  for (const k of entry.keys) {
    if (k === word) return 100;
    if (word.length >= 2 && k.startsWith(word) && !/^\d+년?$/.test(word)) s = Math.max(s, 60 + Math.round((word.length / k.length) * 20));
    else if (!meaning && word.length >= 2 && k.length >= 2 && k.includes(word) && !/^\d+$/.test(word)) s = Math.max(s, 40);
    else if (k.length >= 3 && word.startsWith(k)) s = Math.max(s, 50 + k.length);
  }
  return s;
}

const lineHit = (entry, word) => entry.lines.find((x) => x.k.some((k) => k === word || (word.length >= 2 && k.startsWith(word))))?.l || null;

const EMPTY = { products: [], brands: [], ignored: [], labels: [], near: [], fuzzy: false };

/**
 * 제품과 브랜드를 함께 찾기.
 * → { products   맞는 제품 (점수 순),
 *     near       딱 맞는 제품이 없을 때 같은 브랜드의 다른 제품,
 *     brands     [{ brand, line }] 맞는 브랜드 (line: "애플"처럼 그 브랜드에 있는 제품 줄),
 *     labels     알아들은 말 (["일본", "위스키"]),
 *     ignored    못 알아들어서 빼고 찾은 말,
 *     fuzzy      비슷한 소리로 찾았는지 }
 */
export function searchDrinks({ products, brands }, query, { brandLimit = 12 } = {}) {
  if (!norm(query)) return EMPTY;
  const idx = buildIndex(products, brands);
  const { text, price } = takePrice(String(query));
  const words = tokens(text, idx);
  if (!words.length && !price) return EMPTY;

  const run = (matchers) => {
    // 제품: 모든 낱말이 이름에 있거나 뜻이 맞아야 함
    const ps = [];
    for (const e of idx.p) {
      if (price && !priceFits(e.item, price.range)) continue;
      let total = 0;
      let named = 0;
      let ok = true;
      for (const m of matchers) {
        const lit = m.product(e);
        const sem = m.word?.t(e.item) ? 10 : 0;
        // 음식은 제품에 적어 둔 "어울리는 음식"에 그 말이 있으면 가장 먼저, 비슷한 음식이면 뒤에
        const eat = m.word?.food && e.item.pair ? e.item.pair.split(/[,·]/).map(norm) : [];
        const pair = eat.some((f) => f.includes(m.w)) ? 14 : eat.some((f) => m.forms.some((x) => f.includes(x))) ? 7 : 0;
        // "소주"·"버번" 같은 종류 말은 이름에 그 말이 있다고 앞세우지 않음 (목록 순서 = 많이 찾는 순서)
        const kind = m.word?.g === 'cat' || m.word?.plain;
        const s = kind ? sem || Math.min(lit, 5) : Math.max(lit, sem, pair);
        if (!s) {
          ok = false;
          break;
        }
        if (lit && !kind) named++;
        total += s;
      }
      if (ok) ps.push({ item: e.item, s: total + named });
    }
    return ps;
  };

  const exact = words.map((w) => {
    const word = WORD_MAP.get(w) || strength(w);
    // 음식은 부른 말 그대로가 아니어도 같은 묶음의 pair 를 봄 ("한우" → 소고기·스테이크)
    return { w, word, forms: word?.food ? word.w.map(norm).filter((f) => f.length >= 2 || f === w) : [w], product: (e) => productWordScore(e, w) };
  });

  // 1) 붙여 쓴 전체 이름이 그대로 있으면 ("참 이슬" → 참이슬)
  const joined = norm(text);
  let found = run(exact);
  if (words.length > 1 || !exact[0]?.word) {
    const seen = new Set(found.map((x) => x.item));
    for (const e of idx.p) {
      if (seen.has(e.item) || (price && !priceFits(e.item, price.range))) continue;
      const s = joined.length >= 2 ? productWordScore(e, joined) : 0;
      if (s) found.push({ item: e.item, s });
    }
  }

  // 2) 브랜드: 이름이 맞는 낱말 하나 + 나머지는 제품 줄·연수·뜻이 맞는 말
  const brandScan = (scoreOf) => {
    const out = [];
    for (const e of idx.b) {
      let bestName = joined.length >= 2 ? scoreOf(e, joined) : 0;
      let line = null;
      let leftovers = [];
      if (bestName < 100 && words.length) {
        // 낱말마다 이 브랜드 이름인지
        const per = words.map((w) => (WORD_MAP.has(w) && w.length < 3 && !e.keys.includes(w) ? 0 : scoreOf(e, w)));
        const top = Math.max(...per);
        if (top) {
          const rest = words.filter((w, i) => !per[i]);
          // 나머지를 붙인 말이 제품 줄이면 ("파운더스 리저브"), 아니면 낱말마다
          line = rest.length > 1 ? lineHit(e, rest.join('')) : null;
          leftovers = line ? [] : rest.filter((w) => {
            const l = lineHit(e, w);
            if (l) line ||= l;
            return !l && !AGE.test(w) && !WORD_MAP.get(w)?.t(e.item) && !norm(`${e.item.flagship || ''}${e.item.notes || ''}`).includes(w);
          });
          if (line && leftovers.length) leftovers = leftovers.filter((w) => !norm(line).includes(w));
          // 종류를 콕 집은 말과 안 맞으면 그 브랜드가 아님 ("카스 와인" ≠ 맥주 카스)
          const clash = leftovers.some((w) => WORD_MAP.get(w)?.g === 'cat');
          // "올드 피츠제럴드"처럼 흔한 두 글자 앞부분만 맞은 건 그 브랜드가 아님
          const weak = leftovers.length && !line && top < 100 && Math.max(...words.filter((w, i) => per[i]).map((w) => w.length)) < 3;
          const s = clash || weak ? 0 : top + (line ? 15 : 0) - leftovers.length * 25;
          if (s > bestName) bestName = s;
          else if (bestName) leftovers = [];
        }
      }
      if (!bestName) {
        // 제품 줄 이름만 적은 경우 ("퀸타 루반", "아부나흐")
        const byLine = (w) => (w.length >= 2 && !WORD_MAP.has(w) && e.lines.find((x) => x.k.some((k) => k === w || (w.length >= 3 && k.startsWith(w))))?.l) || null;
        const l = byLine(joined) || words.map((w) => (WORD_MAP.has(w) || AGE.test(w) ? null : byLine(w))).find(Boolean) || null;
        if (l) {
          leftovers = l === byLine(joined) ? [] : words.filter((w) => !byLine(w) && !AGE.test(w) && !WORD_MAP.get(w)?.t(e.item));
          bestName = leftovers.length ? 0 : 55;
          line = bestName ? l : null;
        }
      } else if (!line && words.length) {
        for (const w of words) line ||= AGE.test(w) || brandWordScore(e, w) ? null : lineHit(e, w);
      }
      if (bestName > 20) out.push({ brand: e.item, line, s: bestName, leftovers });
    }
    return out;
  };
  let bs = brandScan(brandWordScore);
  let fuzzy = false;

  // 3) 아무것도 없으면 소리가 비슷한 이름으로
  if (!found.length && !bs.length) {
    const soundScore = (keys, w) => (WORD_MAP.has(w) || AGE.test(w) ? 0 : Math.max(0, ...keys.map((k) => soundMatch(w, k))));
    bs = brandScan((e, w) => [0, 45, 60, 90][soundScore(e.keys, w)]);
    found = run(exact.map((m) => ({ ...m, product: (e) => productWordScore(e, m.w) || soundScore(e.keys, m.w) * 5 })));
    if (!found.length && joined.length >= 3) for (const e of idx.p) {
      const s = soundScore(e.keys, joined);
      if (s && (!price || priceFits(e.item, price.range))) found.push({ item: e.item, s: s * 5 });
    }
    // 가장 비슷한 것만 (거의 같은 소리가 있으면 오타 짐작은 버림)
    const topB = Math.max(0, ...bs.map((x) => x.s));
    if (topB >= 60) bs = bs.filter((x) => x.s >= 55);
    fuzzy = found.length > 0 || bs.length > 0;
  }

  // 4) 이름으로 찾은 브랜드가 없으면 뜻으로 ("대만 위스키" → 대만의 위스키 브랜드들)
  const semantic = exact.filter((m) => m.word);
  let ignored = [];
  if (semantic.length && !price && exact.every((m) => m.word)) {
    const has = new Set(bs.map((x) => x.brand));
    // 와인 추천에 베르무트·포트가 먼저 나오지 않게 (콕 집어 물어본 게 아니면 뒤로)
    const side = (b) => (/베르무트|식전주|포트|셰리|상그리아/.test(b.style) && !words.some((w) => /베르무트|버무스|포트|셰리|상그리아/.test(w)) ? 5 : 0);
    for (const e of idx.b) if (!has.has(e.item) && semantic.every((m) => m.word.t(e.item))) bs.push({ brand: e.item, line: null, s: 10 - (e.item.tier || 2) - side(e.item), leftovers: [] });
  }

  // 5) 그래도 없으면 모르는 말을 빼고 ("허브향 위스키" → 위스키)
  if (!found.length && !bs.length && semantic.length && semantic.length < exact.length) {
    ignored = exact.filter((m) => !m.word).map((m) => m.w);
    found = run(semantic);
  }

  // 6) 아는 말끼리도 겹치는 술이 없으면 하나씩 빼고 ("무알콜 와인" → 무알코올)
  if (!found.length && !bs.length && semantic.length > 1) {
    // "편의점 위스키"에서 뺄 말은 위스키가 아니라 편의점, "무알콜 와인"에서 무알코올은 끝까지 지킴
    const order = semantic.filter((m) => !m.word.must).sort((a, b) => (a.word.g === 'cat' ? 1 : 0) - (b.word.g === 'cat' ? 1 : 0));
    for (const drop of order) {
      const rest = semantic.filter((m) => m !== drop);
      found = run(rest);
      for (const e of idx.b) if (rest.every((m) => m.word.t(e.item))) bs.push({ brand: e.item, line: null, s: 10 - (e.item.tier || 2), leftovers: [] });
      if (found.length || bs.length) {
        ignored = [...ignored, drop.word.l];
        break;
      }
    }
  }

  bs.sort((a, b) => b.s - a.s);
  // 검색어를 다 설명하는 브랜드가 있으면 일부만 맞는 브랜드는 뺌 ("조니워커 그린" → 그린 스팟 ✕)
  // (점수가 낮아도 검색어를 다 설명하는 쪽이 먼저: "슈발 블랑" → 샤토 슈발 블랑, 1664 블랑 ✕)
  if (bs.length) {
    const top = bs.find((x) => !x.leftovers.length) || bs[0];
    if (!top.leftovers.length || found.length) bs = bs.filter((x) => !x.leftovers.length);
    else bs = bs.filter((x) => x.s >= top.s - 15);
    if (!found.length && top.leftovers.length) ignored = top.leftovers.filter((w) => !FILLER.has(w) && !WORD_MAP.has(w));
  }

  // 이름이 똑같은 브랜드가 있으면 앞부분만 겹치는 술은 뺌 ("카스" → 카스텔로 반피 ✕)
  if (bs[0]?.s >= 100 && !semantic.length) {
    const same = bs.filter((x) => x.s >= 100);
    bs = bs.filter((x) => x.s >= 100 || x.line);
    const own = new Set(same.flatMap((x) => productsOfBrand(x.brand, products)));
    const has = (p) => [p.name, p.en, ...(p.aliases || [])].some((n) => n && String(n).split(/[\s·,()]+/).some((t) => words.includes(norm(t))) );
    found = found.filter((x) => own.has(x.item) || has(x.item) || norm(x.item.name).includes(joined) && joined.length >= 3);
    // 브랜드 이름만 적었으면 그 브랜드 제품을 빠짐없이 ("맥켈란"처럼 다른 표기로 적어도)
    const whole = new Set(idx.b.filter((e) => brandWordScore(e, joined) >= 100).map((e) => e.item));
    const listed = new Set(found.map((x) => x.item));
    for (const { brand } of same) if (whole.has(brand)) for (const p of productsOfBrand(brand, products)) if (!listed.has(p)) { listed.add(p); found.push({ item: p, s: 1 }); }
  }

  // 딱 맞는 제품은 없고 브랜드만 알 때: 그 브랜드의 다른 제품
  const near = [];
  if (!found.length && bs.length && bs[0].s >= 45) {
    const top = bs.filter((x) => x.s >= bs[0].s - 5).slice(0, 2).map((x) => x.brand);
    for (const b of top) for (const p of productsOfBrand(b, products)) if (!near.includes(p)) near.push(p);
  }

  const sorter = semantic.find((m) => m.word.sort)?.word.sort;
  if (sorter && !found.some((x) => x.s > semantic.length * 12 + 12)) found.sort((a, b) => sorter(a.item, b.item));
  else found.sort((a, b) => b.s - a.s);

  return {
    products: found.map((x) => x.item),
    near,
    brands: bs.slice(0, brandLimit).map(({ brand, line }) => ({ brand, line })),
    labels: [...new Set([...semantic.map((m) => m.word.l), ...(price ? [price.label] : [])])],
    ignored,
    fuzzy,
  };
}

/** 앱 목록에서 이 브랜드의 제품들 */
export function productsOfBrand(brand, products) {
  const keys = [brand.ko.replace(/\s*\(.*\)/, ''), ...brand.names].map(norm).filter((k) => (/[가-힣]/.test(k) ? k.length >= 2 : k.length >= 4));
  return products.filter((p) => p.cat === brand.cat && [p.name, p.en, ...(p.aliases || [])].some((n) => n && keys.some((k) => norm(n).startsWith(k) || norm(n).replace(/^(the|더)/, '').startsWith(k))));
}
