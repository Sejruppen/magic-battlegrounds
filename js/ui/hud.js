import { SPELLS } from '../data/spells.js';
import { canCast } from '../engine/spells.js';

export function createHud(input) {
  const el = (id) => document.getElementById(id);
  const spellbar = el('spellbar');
  const buttons = SPELLS.map((spell, i) => {
    const btn = document.createElement('button');
    btn.className = 'spell';
    btn.type = 'button';
    btn.title = `${spell.name}${spell.text ? ` - ${spell.text}` : ''}`;
    const stats = spell.type === 'creature' ? `${spell.power}/${spell.toughness}` : 'Sorcery';
    btn.innerHTML = `
      <span class="spell-key">${i + 1}</span>
      <span class="spell-cost">${spell.cost}</span>
      <span class="spell-icon">${spell.icon}</span>
      <span class="spell-name">${spell.name}</span>
      <span class="spell-stats">${stats}</span>`;
    btn.addEventListener('click', () => input.selectSpell(spell.id));
    spellbar.appendChild(btn);
    return btn;
  });

  return {
    update(state) {
      const [me, foe] = state.duelists;
      el('player-life').textContent = Math.max(0, me.life);
      el('enemy-life').textContent = Math.max(0, foe.life);
      el('player-mana-text').textContent = `${Math.floor(me.mana)} / ${me.maxMana}`;
      el('enemy-mana-text').textContent = `${Math.floor(foe.mana)} / ${foe.maxMana}`;
      el('player-mana-fill').style.width = `${(me.mana / me.maxMana) * 100}%`;
      el('enemy-mana-fill').style.width = `${(foe.mana / foe.maxMana) * 100}%`;
      SPELLS.forEach((spell, i) => {
        buttons[i].disabled = !canCast(state, 0, spell);
        buttons[i].classList.toggle('targeting', input.ui.targeting === spell.id);
      });
    },
  };
}
