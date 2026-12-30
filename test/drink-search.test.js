// 술 찾기 검색: 사람들이 실제로 적을 만한 말이 빈손으로 돌아오지 않게
import assert from 'node:assert/strict';
import test from 'node:test';
import { BRANDS } from '../public/js/content/brands.js';
import { PRODUCTS } from '../public/js/content/index.js';
import { searchDrinks } from '../public/js/lib/drink-search.js';

const find = (q) => searchDrinks({ products: PRODUCTS, brands: BRANDS }, q);
const names = (r) => r.products.map((p) => p.name);
const brands = (r) => r.brands.map((b) => b.brand.ko);

test('제품: 다른 표기·띄어쓰기·줄임말로 적어도 그 제품이 맨 앞', () => {
  for (const [q, want] of [
    ['발베니 12', /발베니 12년/],
    ['맥켈란 18년', /맥캘란 18년/],
    ['맥켈란 12년', /맥캘란 12년/],
    ['조니 워커 블루', /조니워커 블루/],
    ['잭다니엘', /잭 다니엘/],
    ['참 이슬', /참이슬/],
    ['칭다오', /칭따오/],
    ['꼬앵트로', /쿠앵트로/],
    ['산토리 수이', /산토리 스이/],
    ['간바레 오또상', /간바레 오토상/],
    ['프롬더배럴', /닛카 프롬 더 배럴/],
    ['코스트코 위스키', /커클랜드|발베니|몽키|조니|글렌/],
    ['뽕떼까네', /퐁테 카네/],
    ['하이네켄 논알콜', /하이네켄 0\.0/],
  ]) assert.match(names(find(q))[0] || '(없음)', want, q);
});

test('브랜드 사전: 제품 목록에 없는 술도 나옴', () => {
  for (const [q, want] of [
    ['얄리', /얄리/],
    ['로얄 브라클라', /로얄 브라클라/],
    ['스카치블루', /스카치 ?블루/],
    ['문배주', /문배/],
    ['아그와', /아그와/],
    ['로쿠진', /로쿠/],
  ]) {
    const r = find(q);
    assert.ok([...names(r), ...brands(r)].some((n) => want.test(n)), `${q}: ${[...names(r), ...brands(r)].slice(0, 5)}`);
  }
  // 브랜드의 제품 줄까지 알아봄
  const honey = find('잭 다니엘 허니');
  assert.match(honey.brands[0].line, /허니/);
  assert.ok(honey.near.length, '같은 브랜드의 다른 제품');
});

test('상황·종류로 찾기: 뜻이 맞는 술만', () => {
  const all = (q, ok) => {
    const r = find(q);
    assert.ok(r.products.length >= 2, `${q}: ${r.products.length}개`);
    for (const p of r.products) assert.ok(ok(p), `${q} → ${p.name}`);
  };
  all('일본 위스키', (p) => p.cat === 'whisky' && p.country === '일본');
  all('무알콜 맥주', (p) => p.cat === 'beer' && p.abv < 1);
  all('3만원대 와인', (p) => p.cat === 'wine' && p.price[0] < 40000 && p.price[1] >= 30000);
  all('편의점 위스키', (p) => p.cat === 'whisky' && p.at?.includes('cvs'));
  all('버번', (p) => p.cat === 'whisky' && /버번|테네시/.test(p.sub));
  for (const q of ['선물', '하이볼', '삼겹살', '회', '생일', '입문 위스키', '스모키', '달콤한 와인', '도수 낮은', '막걸리', '사케', '고량주', '샴페인', '흑맥주', '코스트코'])
    assert.ok(find(q).products.length, q);
});

test('종류만 적으면 많이 찾는 술부터 (이름에 그 말이 있는 술이 앞서지 않게)', () => {
  for (const [q, want] of [['소주', /참이슬/], ['맥주', /카스/], ['위스키', /조니워커|발렌타인/], ['샴페인', /모엣/], ['버번', /짐 빔|메이커스|와일드/]]) assert.match(names(find(q))[0], want, q);
});

test('틀린 술을 보여 주지 않음: 다른 연수, 이름이 조금 겹치는 술, 술이 아닌 말', () => {
  // 목록에 없는 연수는 다른 연수를 "맞는 제품"으로 내놓지 않음
  assert.ok(!names(find('발렌타인 7년')).some((n) => /17년/.test(n)));
  assert.ok(!names(find('카스')).some((n) => /카스텔로|데블스|카스티/.test(n)));
  // 무알코올 와인은 목록에 없음 → 술이 든 와인 대신 무알코올 맥주를, "와인"을 뺐다고 알려 주면서
  const zero = find('무알콜 와인');
  assert.ok(zero.products.every((p) => p.abv === 0) && zero.ignored.includes('와인'));
  for (const q of ['asdf', 'ㅋㅋㅋ', '자동차', '노트북', '김치찌개', '', ' ', 'zzzz']) {
    const r = find(q);
    assert.equal(r.products.length + r.brands.length + r.near.length, 0, q);
  }
  // 브랜드만 적으면 다른 표기로 적어도 그 브랜드 제품이 모두, 연수까지 적으면 그 연수만
  assert.equal(find('맥켈란').products.length, find('맥캘란').products.length);
  assert.ok(find('맥캘란').products.length >= 4);
  assert.deepEqual(names(find('발베니 21')), ['발베니 21년 포트우드']);
  // 못 알아들은 말은 빼고 찾았다고 알려 줌
  assert.deepEqual(find('비비노 위스키').ignored, ['비비노']);
});

test('모든 제품과 브랜드는 자기 이름으로 찾아짐', () => {
  const lostP = PRODUCTS.filter((p) => !find(p.name.replace(/\s*\(.*\)/, '')).products.slice(0, 8).includes(p)).map((p) => p.name);
  assert.deepEqual(lostP, []);
  const lostB = BRANDS.filter((b) => {
    const r = find(b.ko.replace(/\s*\(.*\)/, ''));
    return !r.brands.some((x) => x.brand === b) && !r.products.length;
  }).map((b) => b.ko);
  assert.deepEqual(lostB, []);
});
