import { CONFIG } from '../config.js';

// mulberry32: small seeded PRNG so games and tests are reproducible.
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDuelist(side) {
  return {
    side,
    x: side === 0 ? CONFIG.duelistStartX : CONFIG.width - CONFIG.duelistStartX,
    y: CONFIG.height / 2,
    life: CONFIG.startLife,
    mana: CONFIG.startMana,
    maxMana: CONFIG.startMaxMana,
    attackCooldown: 0,
    attackFlash: 0,
    hitFlash: 0,
    trespassTimer: 0,
    casting: null,
    intent: { moveX: 0, moveY: 0, attack: false, cast: null },
  };
}

export function createGameState({ seed = Date.now() } = {}) {
  return {
    time: 0,
    rng: createRng(seed),
    nextId: 1,
    duelists: [createDuelist(0), createDuelist(1)],
    creatures: [],
    fights: [],
    crystals: [],
    shards: [],
    events: [],
    crystalTimer: CONFIG.firstCrystalDelay,
    over: false,
    winner: null,
  };
}

export const otherSide = (side) => 1 - side;

export const isOnOwnHalf = (side, x) =>
  side === 0 ? x <= CONFIG.width / 2 : x >= CONFIG.width / 2;

export const spawnX = (side) =>
  side === 0 ? CONFIG.creatureSpawnX : CONFIG.width - CONFIG.creatureSpawnX;

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function emit(state, event) {
  state.events.push(event);
}
