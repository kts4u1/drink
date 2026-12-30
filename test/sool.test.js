// 우리 술 자료(전통주정보) 읽기·검색, 칵테일·용어 검색
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { ingredientsOf, parseCsv, regionOf, soolItem, soolList } from '../scripts/lib/sool.js';
import { BRANDS } from '../public/js/content/brands.js';
import { COCKTAILS } from '../public/js/content/cocktails.js';
import { GLOSSARY, PRODUCTS } from '../public/js/content/index.js';
import { searchCocktails } from '../public/js/lib/cocktail-search.js';
import { searchDrinks } from '../public/js/lib/drink-search.js';
import { matchTerms } from '../public/js/lib/search.js';
import { SOOL_TYPES, searchSool } from '../public/js/lib/sool.js';

const data = JSON.parse(fs.readFileSync(new URL('../data/sool.json', import.meta.url), 'utf8'));
const sool = (q) => searchSool(data.items, q);

test('data/sool.json: 형식과 개수', () => {
  assert.ok(data.items.length >= 1100, `${data.items.length}종`);
  assert.equal(data.count, data.items.length);
  assert.match(data.baseDate, /^\d{4}-\d{2}-\d{2}$/);
  for (const x of data.items) {
    assert.ok(x.n && x.n.length <= 80, x.n);
    assert.ok(x.t in SOOL_TYPES, `${x.n} 분류 ${x.t}`);
    if (x.a != null) assert.ok(x.a > 0 && x.a <= 75, `${x.n} ${x.a}도`);
    if (x.v != null) assert.ok(x.v >= 50 && x.v <= 5000, `${x.n} ${x.v}ml`);
    // 바뀐 글자(&amp; 등)나 태그가 남아 있지 않게
    assert.doesNotMatch(JSON.stringify(x), /&(amp|#0?39|quot|lt|gt);|[<>]/, x.n);
  }
});

test('CSV 읽기: 따옴표 안 줄바꿈·쉼표, 여러 번 바뀐 글자', () => {
  const rows = parseCsv('\uFEFF제품명,제품소개\r\n"가, 나","첫 줄\n둘째 ""줄"""\r\nA &amp;amp; B,x\r\n');
  assert.deepEqual(rows, [{ 제품명: '가, 나', 제품소개: '첫 줄 둘째 "줄"' }, { 제품명: 'A & B', 제품소개: 'x' }]);
});

test('주소 → 지역, 소개 글 → 재료', () => {
  assert.equal(regionOf('충청북도 영동군 양산면 호탄길 53-23'), '충북 영동군');
  assert.equal(regionOf('(12345) 대한민국 전북특별자치도 전주시 완산구'), '전북 전주시');
  assert.equal(regionOf('제주특별자치도 서귀포시 표선면'), '제주 서귀포시');
  assert.equal(regionOf('알 수 없음'), '');
  assert.deepEqual(ingredientsOf({ 제품명: '어떤 술', 제품소개: '국산 찹쌀과 오미자를 넣어 빚은 술입니다. 사과 향이 납니다.' }), ['찹쌀', '오미자']);
  const item = soolItem({ 제품명: '시험 막걸리', 성분1: '탁주', 알콜도수1: '6', 용량1: '750', 양조장: '시험양조장(주)', 양조장주소: '강원특별자치도 홍천군', 특이사항: '찾아가는 양조장', 제품소개: '', 특징: '' });
  assert.deepEqual(item, { n: '시험 막걸리', t: 'mak', a: 6, v: 750, m: '시험양조장', r: '강원 홍천군', c: ['찾아가는 양조장'] });
  // 이름·도수가 같으면 하나로 (띄어쓰기만 다른 것 포함), 도수가 다르면 다른 술
  const row = (name, abv, brewery = '') => ({ 제품명: name, 성분1: '탁주', 알콜도수1: abv, 양조장: brewery });
  assert.equal(soolList([row('같은 술', '6'), row('같은술', '6', '시험양조장')])[0].m, '시험양조장');
  assert.equal(soolList([row('같은 술', '6'), row('같은술', '6', '시험양조장')]).length, 1);
  assert.equal(soolList([row('같은 술', '6'), row('같은 술', '12')]).length, 2);
});

test('우리 술 검색: 이름·양조장·지역·재료', () => {
  for (const [q, ok] of [
    ['오미로제', (x) => /오미로제/.test(x.n)],
    ['문경바람', (x) => /문경바람/.test(x.n)],
    ['강원도 막걸리', (x) => x.t === 'mak' && x.r.startsWith('강원')],
    ['영동 와인', (x) => x.t === 'gwa' && /영동/.test(x.r)],
    ['제주 증류주', (x) => x.t === 'jeung'],
    ['한국 와인', (x) => x.t === 'gwa'],
    ['오디주', (x) => /오디/.test(x.n) || x.i?.some((i) => /오디/.test(i))],
    ['소백산막걸리', (x) => /소백산/.test(x.n)],
    ['예천영탁', (x) => /영탁/.test(x.n)],
    ['양촌양조', (x) => x.m === '양촌양조'],
  ]) {
    const r = sool(q);
    assert.ok(r.strong && r.list.length, `${q}: 결과가 있어야 해요`);
    for (const x of r.list.slice(0, 5)) assert.ok(ok(x), `${q} → ${x.n} (${x.t}, ${x.r}, ${x.m})`);
  }
  assert.ok(/땅콩/.test(sool('땅콩막걸리').list[0].n) && sool('땅콩막걸리').list.length >= 3, '재료가 땅콩인 술도');
  assert.equal(sool('느린마을 막걸리').exact?.n, '느린마을 막걸리');
  assert.ok(sool('전통주 선물').list.length > 1000, '자료에 없는 뜻은 빼고');
  assert.equal(sool('전통주 선물').dropped, true);
});

test('우리 술 검색: 다른 술을 찾을 때는 끼어들지 않음', () => {
  for (const q of ['위스키', '발베니', '카스', '진로', '와인', '소주', '맥주', '일본 위스키', '양주', '몬테스', '하이볼', '선물', '삼겹살', '3만원대 와인', '참이슬', '달콤한', 'a', '']) assert.equal(sool(q).strong, false, `${q}: ${sool(q).list.slice(0, 3).map((x) => x.n)}`);
});

test('칵테일: 형식, 이름·별명·주재료로 찾기', () => {
  assert.ok(COCKTAILS.length >= 100);
  assert.equal(new Set(COCKTAILS.map((c) => c.name)).size, COCKTAILS.length);
  for (const c of COCKTAILS) assert.ok(c.base && c.recipe.length >= 2 && c.recipe.every((s) => typeof s === 'string' && s), c.name);
  const first = (q) => searchCocktails(COCKTAILS, q).list[0]?.name;
  for (const [q, want] of [['모히또', '모히토'], ['블랙러시안', '블랙 러시안'], ['롱티', '롱아일랜드 아이스티'], ['섹스 온 더 비치', '섹스 온 더 비치'], ['하이볼 만드는 법', '하이볼'], ['꿀막걸리', '꿀막걸리'], ['마르가리따', '마가리타']]) assert.equal(first(q), want, q);
  assert.ok(searchCocktails(COCKTAILS, '보드카 칵테일').list.every((c) => /보드카/.test(c.base)));
  // 술 이름만 적었으면 칵테일을 찾는 게 아님
  for (const q of ['보드카', '진', '위스키', '발베니', '카스', '참이슬', '매실']) assert.equal(searchCocktails(COCKTAILS, q).list.length, 0, q);
});

test('용어: 별명으로 바로 찾고, 설명에 우연히 나온 말은 빼기', () => {
  const t = (q) => matchTerms(GLOSSARY, q)[0]?.term;
  for (const [q, want] of [['콜키지', /콜키지/], ['와인 보관', /보관법/], ['면세점', /면세/], ['그뤼너벨트리너', /그뤼너/], ['유통기한', /유통기한/], ['피트 뜻', /피트/], ['나폴레옹', /VSOP/], ['비비노', /점수/], ['타닌', /탄닌/]]) assert.match(t(q) || '(없음)', want, q);
  for (const q of ['발베니', '카스', '위스키']) assert.equal(t(q), undefined, q);
  // 2025년에 없어진 "2병" 제한을 다시 적지 않게
  assert.doesNotMatch(GLOSSARY.find((x) => /면세/.test(x.term)).desc, /1인당 2병/);
});

test('브랜드: 새로 넣은 세계 술과 다른 표기', () => {
  const brands = (q) => searchDrinks({ products: PRODUCTS, brands: BRANDS }, q).brands.map((b) => b.brand.ko);
  for (const [q, want] of [['에스트렐라 담', '에스트레야 담'], ['휘슬피그', '위슬피그'], ['킹피셔', '킹피셔'], ['이치로즈 몰트', '치치부'], ['트레스 피코스', '보르사오'], ['초콜릿 블록', '부켄하우츠클루프'], ['홍성 이과두주', '홍성이과두주'], ['스크리밍 이글', '스크리밍 이글'], ['간기쿠', '간기쿠']]) assert.equal(brands(q)[0], want, q);
  // 검색어를 다 설명하는 브랜드가 먼저 (1664 블랑·카스가 아니라)
  assert.deepEqual(brands('슈발 블랑'), ['샤토 슈발 블랑']);
  assert.deepEqual(brands('레오빌 라스 카스'), ['샤토 레오빌 라스 카즈']);
});
