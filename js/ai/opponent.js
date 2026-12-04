import { CONFIG } from '../config.js';
import { SPELL_BY_ID } from '../data/spells.js';
import { canCast } from '../engine/spells.js';
import { creaturePower, remainingToughness, findCreature } from '../engine/combat.js';
import { otherSide, isOnOwnHalf, distance } from '../engine/state.js';

// Simple utility AI: re-evaluates a few times per second with a bit of sloppiness
// so it reacts like a (beatable) human.
export function createAI(side, { thinkInterval = 0.4, sloppiness = 0.15 } = {}) {
  let timer = 0;
  let moveTarget = null;
  const homeX = side === 0 ? CONFIG.duelistStartX : CONFIG.width - CONFIG.duelistStartX;

  function tryCast(state, spellId, target) {
    const spell = SPELL_BY_ID[spellId];
    if (!canCast(state, side, spell, spell.target ? target : undefined)) return false;
    state.duelists[side].intent.cast = { spellId, target };
    return true;
  }

  function chooseMoveTarget(state, me, foe, enemies) {
    const ownCrystals = state.crystals
      .filter((c) => isOnOwnHalf(side, c.x))
      .sort((a, b) => distance(a, me) - distance(b, me));
    if (ownCrystals.length) return ownCrystals[0];

    // Risky grab: a crystal just across the line when the opponent is far away.
    const contested = state.crystals.find(
      (c) => Math.abs(c.x - CONFIG.width / 2) < 90 && distance(c, foe) > 260,
    );
    if (contested) return contested;

    const shard = state.shards.find((s) => isOnOwnHalf(side, s.x) && distance(s, me) < 260);
    if (shard) return shard;

    const weak = enemies.find(
      (c) => c.state !== 'fighting' && remainingToughness(c) <= 1 && distance(c, me) < 200,
    );
    if (weak) return { x: weak.x, y: weak.y };

    const avgY = enemies.length
      ? enemies.reduce((sum, c) => sum + c.y, 0) / enemies.length
      : CONFIG.height / 2;
    return { x: homeX, y: avgY };
  }

  function chooseCast(state, me, foe, enemies, mine) {
    if (me.casting) return;
    const foeTarget = { kind: 'duelist', side: foe.side };

    if (foe.life <= 3 && tryCast(state, 'firebolt', foeTarget)) return;

    const threats = enemies
      .filter((c) => c.state === 'attacking' || distance(c, me) < 180)
      .sort((a, b) => distance(a, me) - distance(b, me));
    for (const t of threats) {
      if (remainingToughness(t) <= 3 && (creaturePower(t) >= 2 || me.life <= 6)) {
        if (tryCast(state, 'firebolt', { kind: 'creature', id: t.id })) return;
      }
    }

    for (const c of mine) {
      if (c.state === 'fighting') {
        const fight = state.fights.find((f) => f.a === c.id || f.b === c.id);
        const opp = fight && findCreature(state, fight.a === c.id ? fight.b : fight.a);
        if (!opp) continue;
        const need = remainingToughness(opp);
        if (creaturePower(c) < need && creaturePower(c) + 3 >= need) {
          if (tryCast(state, 'reckless-rush', { kind: 'creature', id: c.id })) return;
        }
      } else if (c.state === 'attacking' && me.mana >= 4 && c.powerBonus === 0) {
        if (tryCast(state, 'reckless-rush', { kind: 'creature', id: c.id })) return;
      }
    }

    const nearlyFull = me.mana >= me.maxMana - 0.25;
    if (me.mana >= 6 && (enemies.length >= 3 || nearlyFull)) {
      if (tryCast(state, 'magma-titan')) return;
    }
    // Save up for the titan once we can afford it.
    if (me.maxMana >= 6 && !nearlyFull && state.rng() < 0.6) return;

    if (me.mana < Math.min(me.maxMana, 3) - 0.01) return;
    const foeHasFlyers = enemies.some((c) => c.flying);
    if (!foeHasFlyers && state.rng() < 0.5 && tryCast(state, 'goblin-skyrider')) return;
    if (tryCast(state, 'goblin-brute')) return;
    if (tryCast(state, 'goblin-raider')) return;

    if (nearlyFull && me.maxMana >= 5 && state.rng() < 0.3) tryCast(state, 'firebolt', foeTarget);
  }

  function think(state) {
    const me = state.duelists[side];
    const foe = state.duelists[otherSide(side)];
    const enemies = state.creatures.filter((c) => !c.dead && c.side !== side);
    const mine = state.creatures.filter((c) => !c.dead && c.side === side);
    moveTarget = chooseMoveTarget(state, me, foe, enemies);
    chooseCast(state, me, foe, enemies, mine);
  }

  return {
    update(state, dt) {
      if (state.over) return;
      const me = state.duelists[side];
      timer -= dt;
      if (timer <= 0) {
        timer = thinkInterval * (0.8 + state.rng() * 0.4);
        if (state.rng() >= sloppiness) think(state);
      }

      me.intent.moveX = 0;
      me.intent.moveY = 0;
      if (moveTarget) {
        const dx = moveTarget.x - me.x;
        const dy = moveTarget.y - me.y;
        if (Math.hypot(dx, dy) > 6) {
          me.intent.moveX = dx;
          me.intent.moveY = dy;
        }
      }
      // The engine only swings when something is in range.
      me.intent.attack = true;
    },
  };
}
