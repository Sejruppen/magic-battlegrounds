import { SPELLS, SPELL_BY_ID } from '../data/spells.js';
import { autoTarget, canCast, isValidTarget } from '../engine/spells.js';
import { CONFIG } from '../config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const ATTACK_KEYS = new Set(['Space', 'KeyJ']);
const SPELL_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

// Converts keyboard/mouse input into intents for the player's duelist (side 0).
export function createInput(canvas, getState) {
  const held = new Set();
  const ui = { targeting: null, mouse: { x: -1, y: -1 } };
  let queuedCast = null;

  function toGame(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * CONFIG.width) / rect.width,
      y: ((e.clientY - rect.top) * CONFIG.height) / rect.height,
    };
  }

  function entityAt(state, p) {
    for (const c of state.creatures) {
      if (!c.dead && Math.hypot(c.x - p.x, c.y - p.y) <= CONFIG.creatureRadius + 8) {
        return { kind: 'creature', id: c.id };
      }
    }
    for (const d of state.duelists) {
      if (Math.hypot(d.x - p.x, d.y - p.y) <= CONFIG.duelistRadius + 8) {
        return { kind: 'duelist', side: d.side };
      }
    }
    return null;
  }

  function selectSpell(spellId) {
    const state = getState();
    const spell = SPELL_BY_ID[spellId];
    if (!state || !spell || !canCast(state, 0, spell)) return;
    if (!spell.target) {
      ui.targeting = null;
      queuedCast = { spellId };
      return;
    }
    if (ui.targeting === spellId) {
      const target = autoTarget(state, 0, spell);
      ui.targeting = null;
      if (target) queuedCast = { spellId, target };
      return;
    }
    ui.targeting = spellId;
  }

  function onKeyDown(e) {
    if (MOVE_KEYS[e.code] || ATTACK_KEYS.has(e.code)) {
      held.add(e.code);
      e.preventDefault();
      return;
    }
    const idx = SPELL_KEYS.indexOf(e.code);
    if (idx >= 0 && SPELLS[idx]) {
      selectSpell(SPELLS[idx].id);
      e.preventDefault();
    } else if (e.code === 'Escape') {
      ui.targeting = null;
    }
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onMouseDown(e) {
    const state = getState();
    if (!state) return;
    if (e.button === 2) {
      ui.targeting = null;
      return;
    }
    if (!ui.targeting) return;
    const spell = SPELL_BY_ID[ui.targeting];
    const target = entityAt(state, toGame(e));
    if (target && isValidTarget(state, 0, spell, target)) {
      queuedCast = { spellId: spell.id, target };
      ui.targeting = null;
    }
  }

  function onMouseMove(e) {
    ui.mouse = toGame(e);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    ui,
    selectSpell,
    reset() {
      held.clear();
      ui.targeting = null;
      queuedCast = null;
    },
    apply(state) {
      const intent = state.duelists[0].intent;
      let mx = 0;
      let my = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          mx += dir[0];
          my += dir[1];
        }
      }
      intent.moveX = Math.sign(mx);
      intent.moveY = Math.sign(my);
      intent.attack = [...ATTACK_KEYS].some((k) => held.has(k));
      if (queuedCast) {
        intent.cast = queuedCast;
        queuedCast = null;
      }
    },
  };
}
