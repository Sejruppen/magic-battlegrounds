import { CONFIG } from '../config.js';
import { emit, otherSide, isOnOwnHalf, distance, clamp } from './state.js';
import { damageCreature, damageDuelist, updateCreatures } from './combat.js';
import { startCast, updateCasting } from './spells.js';

function findMeleeTarget(state, d) {
  const range = CONFIG.duelistAttackRange;
  let best = null;
  let bestDist = Infinity;
  // Duelists can't interfere with creatures already locked in a creature fight.
  for (const c of state.creatures) {
    if (c.dead || c.side === d.side || c.state === 'fighting') continue;
    const dist = distance(c, d);
    if (dist <= range && dist < bestDist) {
      best = { creature: c };
      bestDist = dist;
    }
  }
  if (best) return best;
  const foe = state.duelists[otherSide(d.side)];
  return distance(foe, d) <= range ? { duelist: foe } : null;
}

function updateDuelist(state, d, dt) {
  const { intent } = d;
  const r = CONFIG.duelistRadius;

  const len = Math.hypot(intent.moveX, intent.moveY);
  if (len > 0) {
    const step = (CONFIG.duelistSpeed * dt) / Math.max(1, len);
    d.x = clamp(d.x + intent.moveX * step, r, CONFIG.width - r);
    d.y = clamp(d.y + intent.moveY * step, r, CONFIG.height - r);
  }

  d.attackCooldown = Math.max(0, d.attackCooldown - dt);
  d.attackFlash = Math.max(0, d.attackFlash - dt);
  d.hitFlash = Math.max(0, d.hitFlash - dt);

  if (intent.attack && d.attackCooldown === 0) {
    const target = findMeleeTarget(state, d);
    if (target) {
      d.attackCooldown = CONFIG.duelistAttackCooldown;
      d.attackFlash = 0.15;
      if (target.creature) damageCreature(state, target.creature, CONFIG.duelistAttackDamage);
      else damageDuelist(state, target.duelist, CONFIG.duelistAttackDamage);
    }
  }
  intent.attack = false;

  if (intent.cast) {
    startCast(state, d.side, intent.cast.spellId, intent.cast.target);
    intent.cast = null;
  }
  updateCasting(state, d, dt);

  if (isOnOwnHalf(d.side, d.x)) {
    d.trespassTimer = 0;
  } else {
    d.trespassTimer += dt;
    if (d.trespassTimer >= CONFIG.trespassInterval) {
      d.trespassTimer -= CONFIG.trespassInterval;
      damageDuelist(state, d, CONFIG.trespassDamage);
    }
  }

  const regen = CONFIG.manaRegenBase + CONFIG.manaRegenPerMax * d.maxMana;
  d.mana = Math.min(d.maxMana, d.mana + regen * dt);
}

function randomPointInHalf(state, side) {
  const margin = 60;
  const half = CONFIG.width / 2;
  const x = margin + state.rng() * (half - margin * 2);
  return {
    x: side === 0 ? x : CONFIG.width - x,
    y: margin + state.rng() * (CONFIG.height - margin * 2),
  };
}

export function pickUpCrystal(d) {
  if (d.maxMana < CONFIG.maxManaCap) {
    d.maxMana += 1;
    d.mana = Math.min(d.maxMana, d.mana + 1);
  } else {
    d.mana = Math.min(d.maxMana, d.mana + 2);
  }
}

function updatePickups(state, dt) {
  state.crystalTimer -= dt;
  if (state.crystalTimer <= 0) {
    state.crystalTimer += CONFIG.crystalInterval;
    for (const side of [0, 1]) {
      const onHalf = state.crystals.filter((c) => isOnOwnHalf(side, c.x)).length;
      if (onHalf < CONFIG.maxCrystalsPerHalf) {
        state.crystals.push({ id: state.nextId++, ...randomPointInHalf(state, side) });
      }
    }
  }

  const reach = CONFIG.duelistRadius + CONFIG.pickupRadius;
  for (const d of state.duelists) {
    state.crystals = state.crystals.filter((c) => {
      if (distance(c, d) > reach) return true;
      pickUpCrystal(d);
      emit(state, { type: 'crystal', x: c.x, y: c.y, side: d.side });
      return false;
    });
    state.shards = state.shards.filter((s) => {
      if (distance(s, d) > reach) return true;
      d.mana = Math.min(d.maxMana, d.mana + CONFIG.shardMana);
      emit(state, { type: 'shard', x: s.x, y: s.y, side: d.side });
      return false;
    });
  }

  for (const s of state.shards) s.age += dt;
  state.shards = state.shards.filter((s) => s.age < CONFIG.shardLifetime);
}

function checkWinner(state) {
  const dead = state.duelists.filter((d) => d.life <= 0);
  if (dead.length === 0) return;
  state.over = true;
  state.winner = dead.length === 2 ? null : otherSide(dead[0].side);
  emit(state, { type: 'game-over', winner: state.winner });
}

export function tick(state, dt) {
  if (state.over) return;
  state.time += dt;
  for (const d of state.duelists) updateDuelist(state, d, dt);
  updatePickups(state, dt);
  updateCreatures(state, dt);
  checkWinner(state);
}
