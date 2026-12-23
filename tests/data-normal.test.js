'use strict';
// 계산이 오래 걸려 방향별로 파일을 나눴다(파일끼리는 동시에 실행된다)
const test = require('node:test');
const assert = require('node:assert/strict');
const { compute } = require('../tools/build.js');
const data = require('../data/solutions.json');

test('저장된 데이터가 탐색 코드의 결과와 같다 (normal)', () => {
  assert.deepEqual(data.normal, compute(false));
});
