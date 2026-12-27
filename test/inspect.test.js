'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { describe, S2V } = require('../lib/inspect');

test('что меняет мод: тип, герой и предмет по пути внутри VPK', () => {
  const m = describe('models/heroes_wip/gigawatt/gigawatt.vmdl_c');
  assert.deepEqual([m.type, m.hero, m.name], ['model', 'Seven', 'gigawatt']);
  assert.equal(describe('models/props_gameplay/soul_orb.vmdl_c').thing, 'soul');
  assert.equal(describe('models/props_gameplay/idol_urn.vmdl_c').thing, 'urn');
  assert.equal(describe('materials/x/money_bag_color.vtex_c').type, 'texture');
  assert.equal(describe('sounds/vo/familiar/hi.vsnd_c').hero, 'Rem');
});

test('конвертер моделей закреплён контрольной суммой', () => {
  for (const s of Object.values(S2V)) assert.match(s.sha256, /^[0-9a-f]{64}$/);
});
