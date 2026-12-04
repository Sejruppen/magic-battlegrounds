import { CONFIG } from '../config.js';
import { emit, otherSide, distance } from './state.js';

export const creaturePower = (c) => Math.max(0, c.power + c.powerBonus);
export const remainingToughness = (c) => c.toughness - c.damage;
export const creatureSpeed = (c) =>
  c.haste || c.tempHaste ? CONFIG.hasteSpeed : CONFIG.creatureSpeed;

// Flyers and ground creatures ignore each other; duelists can hit both.
export const canInteract = (a, b) => a.flying === b.flying;

export const findCreature = (state, id) =>
  state.creatures.find((c) => c.id === id && !c.dead);

export function damageCreature(state, c, amount) {
  if (c.dead || amount <= 0) return;
  c.damage += amount;
  emit(state, { type: 'damage', x: c.x, y: c.y, amount });
  if (c.damage >= c.toughness) killCreature(state, c);
}

export function killCreature(state, c) {
  if (c.dead) return;
  c.dead = true;
  state.shards.push({ id: state.nextId++, x: c.x, y: c.y, age: 0 });
  emit(state, { type: 'death', x: c.x, y: c.y, side: c.side });
}

export function damageDuelist(state, d, amount) {
  if (amount <= 0) return;
  d.life -= amount;
  d.hitFlash = 0.25;
  emit(state, { type: 'damage', x: d.x, y: d.y - 10, amount, duelist: true });
}

// Survivors go back to their spawn point; damage stays, "until respawn" buffs end.
export function respawn(c) {
  c.x = c.spawnX;
  c.y = c.spawnY;
  c.state = 'walking';
  c.attackTimer = 0;
  c.powerBonus = 0;
  c.tempHaste = false;
}

function endFight(fight, a, b) {
  fight.done = true;
  for (const c of [a, b]) if (c && !c.dead) respawn(c);
}

function updateFights(state, dt) {
  for (const fight of state.fights) {
    const a = findCreature(state, fight.a);
    const b = findCreature(state, fight.b);
    if (!a || !b) {
      endFight(fight, a, b);
      continue;
    }
    fight.timer -= dt;
    if (fight.timer > 0) continue;
    const pa = creaturePower(a);
    const pb = creaturePower(b);
    damageCreature(state, b, pa);
    damageCreature(state, a, pb);
    if (a.dead || b.dead || (pa === 0 && pb === 0)) endFight(fight, a, b);
    else fight.timer = CONFIG.fightInterval;
  }
  state.fights = state.fights.filter((f) => !f.done);
}

function findEngageTarget(state, c) {
  const range = CONFIG.creatureRadius * 2 + CONFIG.reachPadding;
  let best = null;
  let bestDist = Infinity;
  for (const o of state.creatures) {
    if (o.dead || o.side === c.side || o.state === 'fighting') continue;
    if (!canInteract(c, o)) continue;
    const dist = distance(c, o);
    if (dist <= range && dist < bestDist) {
      best = o;
      bestDist = dist;
    }
  }
  return best;
}

function startFight(state, a, b) {
  a.state = 'fighting';
  b.state = 'fighting';
  a.attackTimer = 0;
  b.attackTimer = 0;
  state.fights.push({ id: state.nextId++, a: a.id, b: b.id, timer: CONFIG.fightFirstHit });
}

function separate(state) {
  const min = CONFIG.creatureRadius * 2;
  const walkers = state.creatures.filter((c) => !c.dead && c.state === 'walking');
  for (let i = 0; i < walkers.length; i++) {
    for (let j = i + 1; j < walkers.length; j++) {
      const a = walkers[i];
      const b = walkers[j];
      if (a.side !== b.side || a.flying !== b.flying) continue;
      const dist = distance(a, b);
      if (dist >= min) continue;
      const push = (min - dist) / 2;
      const dir = a.y <= b.y ? -1 : 1;
      a.y = Math.max(CONFIG.creatureRadius, Math.min(CONFIG.height - CONFIG.creatureRadius, a.y + dir * push));
      b.y = Math.max(CONFIG.creatureRadius, Math.min(CONFIG.height - CONFIG.creatureRadius, b.y - dir * push));
    }
  }
}

export function updateCreatures(state, dt) {
  updateFights(state, dt);
  const reach = CONFIG.creatureRadius + CONFIG.duelistRadius + CONFIG.reachPadding;

  for (const c of state.creatures) {
    if (c.dead || c.state === 'fighting') continue;

    const opponent = findEngageTarget(state, c);
    if (opponent) {
      startFight(state, c, opponent);
      continue;
    }

    const foe = state.duelists[otherSide(c.side)];
    const dist = distance(c, foe);

    if (c.state === 'attacking') {
      if (dist <= reach * 1.6) {
        c.attackTimer -= dt;
        if (c.attackTimer <= 0) {
          damageDuelist(state, foe, creaturePower(c));
          respawn(c);
        }
        continue;
      }
      c.state = 'walking';
    }

    if (dist <= reach) {
      c.state = 'attacking';
      c.attackTimer = CONFIG.attackWindup;
      continue;
    }

    const step = Math.min(creatureSpeed(c) * dt, dist - reach);
    c.x += ((foe.x - c.x) / dist) * step;
    c.y += ((foe.y - c.y) / dist) * step;
  }

  separate(state);
  state.creatures = state.creatures.filter((c) => !c.dead);
}
