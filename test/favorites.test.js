// 찜 목록·최근 본 제품: id 배열 다루기
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRODUCTS } from '../public/js/content/index.js';
import { MAX_RECENT, cleanIds, pushRecent, toggleId } from '../public/js/lib/favorites.js';

test('찜 켜고 끄기: 새로 찜한 것이 맨 앞, 다시 누르면 빠짐', () => {
  let list = [];
  list = toggleId(list, 'balvenie-12');
  list = toggleId(list, 'jw-blue');
  assert.deepEqual(list, ['jw-blue', 'balvenie-12']);
  list = toggleId(list, 'balvenie-12');
  assert.deepEqual(list, ['jw-blue']);
});

test('최근 본 제품: 맨 앞으로, 중복 없이, 최대 개수까지', () => {
  let list = [];
  for (let i = 0; i < MAX_RECENT + 3; i++) list = pushRecent(list, `p${i}`);
  assert.equal(list.length, MAX_RECENT);
  assert.equal(list[0], `p${MAX_RECENT + 2}`);
  list = pushRecent(list, 'p5');
  assert.equal(list[0], 'p5');
  assert.equal(list.filter((x) => x === 'p5').length, 1);
});

test('저장된 값 정리: 목록에서 빠진 제품·이상한 값·중복은 버림', () => {
  const valid = new Set(PRODUCTS.map((p) => p.id));
  assert.deepEqual(cleanIds(['balvenie-12', 'nope', 3, null, 'balvenie-12', 'cass'], valid), ['balvenie-12', 'cass']);
  assert.deepEqual(cleanIds('balvenie-12', valid), []);
  assert.deepEqual(cleanIds(null, valid), []);
});
