import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import { SPELL_BY_ID } from '../js/data/spells.js';
import { createGameState } from '../js/engine/state.js';
import { tick, pickUpCrystal } from '../js/engine/update.js';
import { summonCreature, startCast, canCast } from '../js/engine/spells.js';

const STEP = 1 / 60;

function run(state, seconds) {
  for (let t = 0; t < seconds; t += STEP) tick(state, STEP);
}

function freshState() {
  const state = createGameState({ seed: 42 });
  state.crystalTimer = Infinity;
  return state;
}

function place(c, x, y) {
  c.x = x;
  c.y = y;
  c.spawnX = x;
  c.spawnY = y;
}

test('a 2/2 kills a 1/1 and respawns without healing', () => {
  const state = freshState();
  const brute = summonCreature(state, 0, SPELL_BY_ID['goblin-brute']);
  const raider = summonCreature(state, 1, SPELL_BY_ID['goblin-raider']);
  place(brute, 400, 100);
  place(raider, 420, 100);
  brute.spawnX = 50;

  run(state, 1);

  assert.equal(state.creatures.includes(raider), false);
  assert.equal(brute.damage, 1);
  assert.equal(brute.x < 100, true, 'survivor returned toward its spawn');
  assert.equal(state.shards.length, 1);
});

test('flyers ignore ground creatures', () => {
  const state = freshState();
  const flyer = summonCreature(state, 0, SPELL_BY_ID['goblin-skyrider']);
  const brute = summonCreature(state, 1, SPELL_BY_ID['goblin-brute']);
  place(flyer, 400, 100);
  place(brute, 410, 100);

  run(state, 0.5);

  assert.equal(state.fights.length, 0);
  assert.equal(flyer.damage + brute.damage, 0);
});

test('a creature that reaches the enemy duelist hits it and respawns', () => {
  const state = freshState();
  const foe = state.duelists[1];
  const brute = summonCreature(state, 0, SPELL_BY_ID['goblin-brute']);
  place(brute, foe.x - 30, foe.y);
  brute.spawnX = 50;

  run(state, CONFIG.attackWindup + 0.1);

  assert.equal(foe.life, CONFIG.startLife - 2);
  assert.equal(brute.x < 100, true);
});

test('crystals raise max mana up to the cap', () => {
  const d = freshState().duelists[0];
  for (let i = 0; i < 20; i++) pickUpCrystal(d);
  assert.equal(d.maxMana, CONFIG.maxManaCap);
});

test('mana regenerates but never exceeds max', () => {
  const state = freshState();
  const d = state.duelists[0];
  d.mana = 0;
  run(state, 60);
  assert.equal(d.mana, d.maxMana);
});

test('spells cost mana and cannot be cast when unaffordable', () => {
  const state = freshState();
  const d = state.duelists[0];
  d.mana = 1;
  assert.equal(canCast(state, 0, SPELL_BY_ID['goblin-brute']), false);
  assert.equal(startCast(state, 0, 'goblin-raider'), true);
  assert.ok(d.mana < 1);
  assert.equal(canCast(state, 0, SPELL_BY_ID['goblin-raider']), false, 'busy casting');
});

test('firebolt damages the enemy duelist after its cast time', () => {
  const state = freshState();
  assert.equal(startCast(state, 0, 'firebolt', { kind: 'duelist', side: 1 }), true);
  run(state, 1);
  assert.equal(state.duelists[1].life, CONFIG.startLife - 3);
});

test('firebolt cannot target your own duelist', () => {
  const state = freshState();
  assert.equal(startCast(state, 0, 'firebolt', { kind: 'duelist', side: 0 }), false);
  assert.equal(state.duelists[0].mana, CONFIG.startMana);
});

test('magma titan damages every creature and both duelists on entering', () => {
  const state = freshState();
  const brute = summonCreature(state, 1, SPELL_BY_ID['goblin-brute']);
  const titan = summonCreature(state, 0, SPELL_BY_ID['magma-titan']);
  assert.equal(brute.dead, true);
  assert.equal(titan.damage, 2);
  assert.deepEqual(state.duelists.map((d) => d.life), [CONFIG.startLife - 2, CONFIG.startLife - 2]);
});

test('reckless rush pump ends when the creature respawns', () => {
  const state = freshState();
  state.duelists[0].mana = 5;
  const raider = summonCreature(state, 0, SPELL_BY_ID['goblin-raider']);
  assert.equal(startCast(state, 0, 'reckless-rush', { kind: 'creature', id: raider.id }), true);
  run(state, 0.5);
  assert.equal(raider.powerBonus, 3);

  const foe = state.duelists[1];
  place(raider, foe.x - 30, foe.y);
  raider.spawnX = 50;
  run(state, CONFIG.attackWindup + 0.1);
  assert.equal(foe.life, CONFIG.startLife - 4);
  assert.equal(raider.powerBonus, 0);
});

test('the game ends when a duelist reaches 0 life', () => {
  const state = freshState();
  state.duelists[1].life = 1;
  state.duelists[0].mana = 2;
  startCast(state, 0, 'firebolt', { kind: 'duelist', side: 1 });
  run(state, 1);
  assert.equal(state.over, true);
  assert.equal(state.winner, 0);
});
