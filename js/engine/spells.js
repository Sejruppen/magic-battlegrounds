import { CONFIG } from '../config.js';
import { SPELL_BY_ID } from '../data/spells.js';
import { emit, otherSide, spawnX, distance, clamp } from './state.js';
import { damageCreature, damageDuelist, findCreature } from './combat.js';

export const castTime = (spell) => CONFIG.castTimeBase + CONFIG.castTimePerMana * spell.cost;

export function isValidTarget(state, side, spell, target) {
  if (!spell.target) return true;
  if (!target) return false;
  if (spell.target === 'enemy') {
    if (target.kind === 'duelist') return target.side === otherSide(side);
    const c = target.kind === 'creature' && findCreature(state, target.id);
    return !!c && c.side !== side;
  }
  if (spell.target === 'own-creature') {
    const c = target.kind === 'creature' && findCreature(state, target.id);
    return !!c && c.side === side;
  }
  return false;
}

// Spell is affordable and (for targeted spells) has at least one legal target.
export function canCast(state, side, spell, target) {
  const d = state.duelists[side];
  if (state.over || d.casting || d.mana < spell.cost) return false;
  if (target !== undefined) return isValidTarget(state, side, spell, target);
  if (spell.target === 'own-creature') return state.creatures.some((c) => !c.dead && c.side === side);
  return true;
}

// Default target when the player double-taps a hotkey (and used by the AI).
export function autoTarget(state, side, spell) {
  const me = state.duelists[side];
  const foe = state.duelists[otherSide(side)];
  if (spell.target === 'enemy') {
    let best = null;
    let bestDist = 220;
    for (const c of state.creatures) {
      if (c.dead || c.side === side) continue;
      const dist = distance(c, me);
      if (dist < bestDist) {
        best = c;
        bestDist = dist;
      }
    }
    return best ? { kind: 'creature', id: best.id } : { kind: 'duelist', side: foe.side };
  }
  if (spell.target === 'own-creature') {
    let best = null;
    let bestDist = Infinity;
    for (const c of state.creatures) {
      if (c.dead || c.side !== side) continue;
      const dist = distance(c, foe);
      if (dist < bestDist) {
        best = c;
        bestDist = dist;
      }
    }
    return best ? { kind: 'creature', id: best.id } : null;
  }
  return null;
}

export function startCast(state, side, spellId, target) {
  const spell = SPELL_BY_ID[spellId];
  if (!spell) return false;
  const d = state.duelists[side];
  if (!canCast(state, side, spell, spell.target ? (target ?? null) : undefined)) return false;
  d.mana -= spell.cost;
  const total = castTime(spell);
  d.casting = { spellId, target: target ?? null, remaining: total, total };
  emit(state, { type: 'cast-start', side, spellId });
  return true;
}

export function updateCasting(state, d, dt) {
  if (!d.casting) return;
  d.casting.remaining -= dt;
  if (d.casting.remaining > 0) return;
  const { spellId, target } = d.casting;
  d.casting = null;
  resolveSpell(state, d.side, SPELL_BY_ID[spellId], target);
}

export function summonCreature(state, side, spell) {
  const d = state.duelists[side];
  const r = CONFIG.creatureRadius;
  const c = {
    id: state.nextId++,
    side,
    spellId: spell.id,
    name: spell.name,
    icon: spell.icon,
    power: spell.power,
    toughness: spell.toughness,
    damage: 0,
    powerBonus: 0,
    flying: spell.keywords.includes('flying'),
    haste: spell.keywords.includes('haste'),
    tempHaste: false,
    spawnX: spawnX(side),
    spawnY: clamp(d.y, r, CONFIG.height - r),
    x: 0,
    y: 0,
    state: 'walking',
    attackTimer: 0,
    dead: false,
  };
  c.x = c.spawnX;
  c.y = c.spawnY;
  state.creatures.push(c);
  emit(state, { type: 'summon', x: c.x, y: c.y, side });
  if (spell.onEnter) applyOnEnter(state, c, spell.onEnter);
  return c;
}

function applyOnEnter(state, creature, effect) {
  if (effect.type === 'damageAll') {
    emit(state, { type: 'shockwave', x: creature.x, y: creature.y });
    for (const c of [...state.creatures]) damageCreature(state, c, effect.amount);
    for (const d of state.duelists) damageDuelist(state, d, effect.amount);
  }
}

function resolveTarget(state, target) {
  if (target.kind === 'duelist') return { duelist: state.duelists[target.side] };
  return { creature: findCreature(state, target.id) };
}

export function resolveSpell(state, side, spell, target) {
  if (spell.type === 'creature') {
    summonCreature(state, side, spell);
    return;
  }
  if (!isValidTarget(state, side, spell, target)) {
    const d = state.duelists[side];
    emit(state, { type: 'fizzle', x: d.x, y: d.y });
    return;
  }
  const { duelist, creature } = resolveTarget(state, target);
  const effect = spell.effect;
  if (effect.type === 'damage') {
    const at = duelist ?? creature;
    emit(state, { type: 'bolt', from: state.duelists[side], x: at.x, y: at.y });
    if (duelist) damageDuelist(state, duelist, effect.amount);
    else damageCreature(state, creature, effect.amount);
  } else if (effect.type === 'pump' && creature) {
    creature.powerBonus += effect.power;
    if (effect.haste) creature.tempHaste = true;
    emit(state, { type: 'pump', x: creature.x, y: creature.y });
  }
}
