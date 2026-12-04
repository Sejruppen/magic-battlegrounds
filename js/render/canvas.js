import { CONFIG } from '../config.js';
import { SPELL_BY_ID } from '../data/spells.js';
import { isValidTarget } from '../engine/spells.js';
import { creaturePower, remainingToughness } from '../engine/combat.js';

const SIDE_COLORS = ['#ff8c3a', '#c0213f'];
const FLY_OFFSET = 12;

export function createRenderer(ctx) {
  const floaters = [];
  const flashes = [];

  function consumeEvents(state) {
    for (const ev of state.events) {
      switch (ev.type) {
        case 'damage':
          floaters.push({ text: `-${ev.amount}`, x: ev.x, y: ev.y - 14, color: ev.duelist ? '#ffe066' : '#ff6b6b', age: 0, life: 0.9 });
          break;
        case 'crystal':
          floaters.push({ text: '+1 max mana', x: ev.x, y: ev.y - 10, color: '#ff9f9f', age: 0, life: 1.2 });
          break;
        case 'shard':
          floaters.push({ text: `+${CONFIG.shardMana} mana`, x: ev.x, y: ev.y - 10, color: '#ffb3b3', age: 0, life: 1 });
          break;
        case 'fizzle':
          floaters.push({ text: 'fizzled', x: ev.x, y: ev.y - 30, color: '#aaa', age: 0, life: 1 });
          break;
        case 'death':
          flashes.push({ kind: 'poof', x: ev.x, y: ev.y, age: 0, life: 0.4 });
          break;
        case 'shockwave':
          flashes.push({ kind: 'shockwave', x: ev.x, y: ev.y, age: 0, life: 0.7 });
          break;
        case 'bolt':
          flashes.push({ kind: 'bolt', fx: ev.from.x, fy: ev.from.y, x: ev.x, y: ev.y, age: 0, life: 0.3 });
          break;
        case 'pump':
          floaters.push({ text: '+3/+0', x: ev.x, y: ev.y - 20, color: '#ffd23f', age: 0, life: 1 });
          break;
        default:
          break;
      }
    }
    state.events.length = 0;
  }

  function drawArena() {
    const { width: w, height: h } = CONFIG;
    ctx.fillStyle = '#2a1612';
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = '#1f1014';
    ctx.fillRect(w / 2, 0, w / 2, h);
    ctx.strokeStyle = 'rgba(255, 180, 120, 0.35)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawCrystals(state, t) {
    for (const c of state.crystals) {
      const s = 9 + Math.sin(t * 4 + c.id) * 1.5;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.shadowColor = '#ff3b3b';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.4);
      ctx.lineTo(s, 0);
      ctx.lineTo(0, s * 1.4);
      ctx.lineTo(-s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const s of state.shards) {
      const fade = Math.min(1, (CONFIG.shardLifetime - s.age) / 2);
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#ff8080';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawCreature(c) {
    const r = CONFIG.creatureRadius;
    const y = c.flying ? c.y - FLY_OFFSET : c.y;
    if (c.flying) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 6, r * 0.8, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = SIDE_COLORS[c.side];
    ctx.strokeStyle = c.powerBonus > 0 ? '#ffd23f' : '#1a0a0a';
    ctx.lineWidth = c.powerBonus > 0 ? 3 : 2;
    ctx.beginPath();
    ctx.arc(c.x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (c.state === 'attacking') {
      const p = 1 - Math.max(0, c.attackTimer) / CONFIG.attackWindup;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
    }

    ctx.font = '16px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.icon, c.x, y + 1);

    const rem = remainingToughness(c);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = rem < c.toughness ? '#ff8f8f' : '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    const label = `${creaturePower(c)}/${rem}`;
    ctx.strokeText(label, c.x, y + r + 8);
    ctx.fillText(label, c.x, y + r + 8);
  }

  function drawFights(state, t) {
    for (const f of state.fights) {
      const a = state.creatures.find((c) => c.id === f.a);
      const b = state.creatures.find((c) => c.id === f.b);
      if (!a || !b) continue;
      const off = a.flying ? FLY_OFFSET : 0;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - off;
      ctx.fillStyle = `rgba(255, 230, 120, ${0.5 + Math.sin(t * 20) * 0.3})`;
      ctx.font = '14px serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚔️', mx, my);
    }
  }

  function drawDuelist(d, label) {
    const r = CONFIG.duelistRadius;
    if (d.attackFlash > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${d.attackFlash / 0.15})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(d.x, d.y, CONFIG.duelistAttackRange, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = d.hitFlash > 0 ? '#fff' : SIDE_COLORS[d.side];
    ctx.strokeStyle = '#ffd9a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🧙', d.x, d.y + 1);

    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    const text = `${label} ❤ ${Math.max(0, d.life)}`;
    ctx.strokeText(text, d.x, d.y - r - 12);
    ctx.fillText(text, d.x, d.y - r - 12);

    if (d.casting) {
      const p = 1 - d.casting.remaining / d.casting.total;
      const w = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(d.x - w / 2, d.y + r + 6, w, 6);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(d.x - w / 2, d.y + r + 6, w * p, 6);
      ctx.font = '14px serif';
      ctx.fillText(SPELL_BY_ID[d.casting.spellId].icon, d.x + w / 2 + 10, d.y + r + 9);
    }
  }

  function drawTargeting(state, ui) {
    if (!ui.targeting) return;
    const spell = SPELL_BY_ID[ui.targeting];
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    for (const c of state.creatures) {
      if (!isValidTarget(state, 0, spell, { kind: 'creature', id: c.id })) continue;
      ctx.beginPath();
      ctx.arc(c.x, c.flying ? c.y - FLY_OFFSET : c.y, CONFIG.creatureRadius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const d of state.duelists) {
      if (!isValidTarget(state, 0, spell, { kind: 'duelist', side: d.side })) continue;
      ctx.beginPath();
      ctx.arc(d.x, d.y, CONFIG.duelistRadius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'center';
    ctx.fillText(`${spell.icon} ${spell.name}: click a target (press again = auto, Esc = cancel)`, CONFIG.width / 2, 20);
  }

  function drawEffects(dt) {
    for (const f of flashes) {
      f.age += dt;
      const p = f.age / f.life;
      if (f.kind === 'poof') {
        ctx.fillStyle = `rgba(200,200,200,${1 - p})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8 + p * 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.kind === 'shockwave') {
        ctx.strokeStyle = `rgba(255,120,40,${1 - p})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(f.x, f.y, p * CONFIG.width, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'bolt') {
        ctx.strokeStyle = `rgba(255,170,50,${1 - p})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(f.fx, f.fy);
        ctx.lineTo(f.x, f.y);
        ctx.stroke();
      }
    }
    remove(flashes);

    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of floaters) {
      f.age += dt;
      const p = f.age / f.life;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y - p * 24);
      ctx.fillText(f.text, f.x, f.y - p * 24);
    }
    ctx.globalAlpha = 1;
    remove(floaters);
  }

  function remove(list) {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].age >= list[i].life) list.splice(i, 1);
  }

  return {
    reset() {
      floaters.length = 0;
      flashes.length = 0;
    },
    draw(state, ui, dt) {
      consumeEvents(state);
      const t = state.time;
      drawArena();
      drawCrystals(state, t);
      const ground = state.creatures.filter((c) => !c.flying);
      const air = state.creatures.filter((c) => c.flying);
      ground.forEach(drawCreature);
      drawDuelist(state.duelists[0], 'You');
      drawDuelist(state.duelists[1], 'AI');
      air.forEach(drawCreature);
      drawFights(state, t);
      drawTargeting(state, ui);
      drawEffects(dt);
    },
  };
}
