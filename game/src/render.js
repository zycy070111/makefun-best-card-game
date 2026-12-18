// DOM rendering for Lanternfall. render(state, ui) paints the whole table from the
// engine state; main.js owns input and timing. Card faces are pure CSS + glyphs.

import { ABILITIES, SUITS } from './cards.js';
import { DIFFICULTIES, laneBreakdown, projectedDamage } from './engine.js';

const $ = (id) => document.getElementById(id);

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function inkOrbs(side) {
  let html = '<span class="ink-orbs">';
  const total = Math.max(side.maxInk, side.ink);
  for (let i = 0; i < total; i += 1) {
    const cls = i < side.ink ? (i >= side.maxInk ? 'orb bonus' : 'orb full') : 'orb';
    html += `<span class="${cls}"></span>`;
  }
  return html + '</span>';
}

function hudHtml(state, side, title) {
  const s = state[side];
  const pct = Math.max(0, Math.min(100, (s.life / s.maxLife) * 100));
  return `
    <div class="who"><span class="name">${esc(title)}</span>
      <span class="round">Round ${state.round} / ${state.maxRounds}</span></div>
    <div class="life-row">
      <div class="life-num">${Math.max(0, s.life)}<small> / ${s.maxLife} life</small></div>
      <div class="life-bar"><div class="life-fill" style="width:${pct}%"></div></div>
    </div>
    <div class="meta">
      <span>🏮 Lanterns <b>${s.lanterns}</b></span>
      <span>Ink <b>${s.ink}</b>${inkOrbs(s)}</span>
      ${s.ward ? `<span>🛡 Ward <b>${s.ward}</b></span>` : ''}
      <span>Hand <b>${s.hand.length}</b></span>
    </div>`;
}

export function cardHtml(card, { mini = false, foe = false, power = null, keyHint = null, extraClass = '', style = '' } = {}) {
  const suit = SUITS[card.suit];
  const ability = ABILITIES[card.ability];
  const shownPower = power ?? card.power;
  const powerClass = shownPower > card.power ? 'power boosted' : shownPower < card.power ? 'power weakened' : 'power';
  return `
  <article class="card ${card.suit} ${foe ? 'foe-card' : ''} ${extraClass}" style="${style}"
      data-uid="${card.uid}" aria-label="${esc(card.name)}, ${card.cost} Ink, ${shownPower} power, ${esc(ability.name)}">
    <div class="art"><span class="glyph">${esc(card.glyph)}</span></div>
    <div class="cost" title="Ink cost">${card.cost}</div>
    <div class="suit-chip">${suit.glyph} ${suit.name}</div>
    <div class="body">
      <div class="card-name">${esc(card.name)}</div>
      <div class="ability">${esc(ability.name)}</div>
      ${mini ? '' : `<div class="text">${esc(ability.text)}</div>`}
    </div>
    <div class="${powerClass}" title="Power">${shownPower}</div>
    ${keyHint ? `<div class="key-hint">${keyHint}</div>` : ''}
  </article>`;
}

function laneHtml(state, lane, laneIndex, ui) {
  const player = laneBreakdown(state, laneIndex, 'player');
  const ai = laneBreakdown(state, laneIndex, 'ai');
  const targetable = ui.targetableLanes.includes(laneIndex);
  const flash = ui.laneFlash[laneIndex] ? ` flash-${ui.laneFlash[laneIndex]}` : '';
  const slots = (side, breakdown) => {
    let html = '';
    breakdown.parts.forEach(({ card, power }) => {
      html += cardHtml(card, { mini: true, foe: side === 'ai', power });
    });
    for (let i = breakdown.parts.length; i < 2; i += 1) html += '<div class="slot-empty">✦</div>';
    return html;
  };
  const tags = [];
  if (ui.previewTotals && ui.previewTotals[laneIndex] !== undefined) {
    tags.push(`<span class="tag preview">→ ${ui.previewTotals[laneIndex]} here</span>`);
  }
  if (ai.resonance) tags.push('<span class="tag foe">Keeper Resonance +2</span>');
  if (player.resonance) tags.push('<span class="tag">Resonance +2</span>');
  if (player.pierce) tags.push(`<span class="tag">Pierce +${player.pierce}</span>`);
  if (ai.pierce) tags.push(`<span class="tag foe">Keeper Pierce +${ai.pierce}</span>`);
  const pCls = player.total > ai.total ? 'total winning' : player.total < ai.total ? 'total losing' : 'total';
  const aCls = ai.total > player.total ? 'total winning' : ai.total < player.total ? 'total losing' : 'total';
  return `
  <section class="lane ${lane.suit}${targetable ? ' targetable' : ''}${flash}" data-lane="${laneIndex}"
      aria-label="${esc(lane.name)}: Keeper ${ai.total}, you ${player.total}">
    <div class="lane-head">
      <div class="lane-name">${SUITS[lane.suit].glyph} ${esc(lane.name)}</div>
      <div class="lane-motto">${esc(lane.motto)} · ${SUITS[lane.suit].name} cards Attune here</div>
    </div>
    <div class="slots foe-slots">${slots('ai', ai)}</div>
    <div class="lane-score">
      <span class="${aCls}" title="Keeper's lane power">${ai.total}</span>
      <span class="vs">lane power</span>
      <span class="${pCls}" title="Your lane power">${player.total}</span>
    </div>
    <div class="lane-tags">${tags.join('')}</div>
    <div class="slots">${slots('player', player)}</div>
  </section>`;
}

function detailHtml(state, ui) {
  const card = ui.detailCard;
  if (!card) {
    return `<div class="empty"><strong>Inspect a card</strong><br>Hover or select a card in your hand to read it here. A selected card glows — then click a lane, or press Q, W or E.</div>`;
  }
  const suit = SUITS[card.suit];
  const ability = ABILITIES[card.ability];
  const afford = card.cost <= state.player.ink;
  return `
    <h3>${esc(card.name)}</h3>
    <div>${suit.glyph} ${suit.name} · <b>${card.cost} Ink</b> · <b>${card.power} power</b></div>
    <div style="margin-top:4px"><b>${esc(ability.name)}.</b> ${esc(ability.text)}</div>
    <div style="margin-top:4px">${afford ? 'Play it into the ' + suit.name + ' lane for Attunement (+1).' : '<span style="color:var(--danger)">Not enough Ink this round.</span>'}</div>
    <div class="flavor">“${esc(card.flavor)}”</div>`;
}

function projectionHtml(state) {
  if (state.phase === 'ai') return 'The Keeper is answering… watch which lanes he contests, and why.';
  if (state.phase === 'resolve') return 'The lanes resolve. Margins become damage.';
  if (state.phase === 'over') return esc(state.endReason);
  const p = projectedDamage(state);
  if (state.aiDone) {
    const p0 = projectedDamage(state);
    return `The Keeper has played — your answer is final. Lanes now: you lead <b class="good">${p0.playerLanes}</b>, Keeper leads <b class="bad">${p0.aiLanes}</b>.` +
      (p0.toAi ? ` He would take <b class="good">${p0.toAi} damage</b>.` : '') +
      (p0.toPlayer ? ` You would take <b class="bad">${p0.toPlayer} damage</b>.` : '');
  }
  const anyCards = state.lanes.some((l) => l.player.length || l.ai.length);
  if (!anyCards) {
    return `Round ${state.round}: you have <b class="good">${state.player.ink} Ink</b>. The Keeper plays after you, so leave him no easy flips.`;
  }
  const parts = [];
  parts.push(`Lanes now: you lead <b class="good">${p.playerLanes}</b>, Keeper leads <b class="bad">${p.aiLanes}</b>.`);
  if (p.toAi) parts.push(`Keeper would take <b class="good">${p.toAi} damage</b>.`);
  if (p.toPlayer) parts.push(`You would take <b class="bad">${p.toPlayer} damage</b>.`);
  if (!p.toAi && !p.toPlayer) parts.push('No damage either way yet.');
  return parts.join(' ');
}

export function render(state, ui) {
  const diff = DIFFICULTIES[state.difficulty];
  $('hud-ai').innerHTML = hudHtml(state, 'ai', `☾ Keeper (${diff.name.replace(' Keeper', '')})`);
  $('hud-player').innerHTML = hudHtml(state, 'player', '✦ You, Lamplighter');
  $('projection').innerHTML = projectionHtml(state);

  $('opp-label').innerHTML = `
    <div class="keeper-name">The Keeper</div>
    <div class="keeper-mood">${esc(ui.keeperMood)}</div>`;
  const aiHand = state.ai.hand;
  $('opp-hand').innerHTML = aiHand.map((_, i) => {
    const mid = (aiHand.length - 1) / 2;
    return `<div class="card-back" style="--tilt:${(i - mid) * 4}deg;--lift:${Math.abs(i - mid) * 3}px"></div>`;
  }).join('') || '<div class="keeper-mood" style="align-self:center">empty hand</div>';
  $('opp-deck').innerHTML = `<div class="pile">☾</div>Keeper deck<br><b>${state.ai.deck.length}</b> cards`;
  $('player-deck').innerHTML = `<div class="pile">✦</div>Your deck<br><b>${state.player.deck.length}</b> cards`;

  $('lanes').innerHTML = state.lanes.map((lane, i) => laneHtml(state, lane, i, ui)).join('');

  const hand = state.player.hand;
  $('player-hand').innerHTML = hand.map((card, i) => {
    const mid = (hand.length - 1) / 2;
    const classes = [
      i === state.selected ? 'selected' : '',
      card.cost > state.player.ink ? 'unaffordable' : '',
    ].join(' ');
    return cardHtml(card, {
      keyHint: i + 1, extraClass: classes,
      style: `--tilt:${(i - mid) * 3.2}deg;--deal-delay:${i * 0.05}s;z-index:${i === state.selected ? 7 : i + 1}`,
    }).replace('<article', `<article data-hand="${i}" tabindex="0" role="button" draggable="true"`);
  }).join('') || '<div style="color:var(--muted);align-self:center">Your hand is empty — end the turn.</div>';

  $('detail').innerHTML = detailHtml(state, ui);

  const logEl = $('log');
  logEl.innerHTML = state.log.map((e) => `<li class="${e.kind}">${esc(e.text)}</li>`).join('');
  logEl.scrollTop = logEl.scrollHeight;

  $('btn-end').disabled = !(state.screen === 'play' && state.phase === 'player');
  $('btn-undo').disabled = !(state.screen === 'play' && state.phase === 'player' && state.history.length);
  $('btn-end').innerHTML = state.phase === 'ai'
    ? 'Keeper is playing…'
    : state.phase === 'resolve' ? 'Resolving lanes…' : 'End turn <kbd>Enter</kbd>';
}

export function showBanner(text, ms = 1400) {
  const el = $('banner');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => el.classList.remove('show'), ms);
}

export function floater(text, kind, anchorEl) {
  const rect = anchorEl?.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `floater ${kind}`;
  el.textContent = text;
  el.style.left = `${rect ? rect.left + rect.width / 2 : window.innerWidth / 2}px`;
  el.style.top = `${rect ? rect.top + 10 : window.innerHeight / 3}px`;
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

export function makeSky() {
  const sky = $('sky');
  let html = '';
  for (let i = 0; i < 42; i += 1) {
    const size = 4 + Math.random() * 14;
    html += `<span class="mote" style="left:${Math.random() * 100}%;bottom:-30px;width:${size}px;height:${size}px;animation-duration:${9 + Math.random() * 14}s;animation-delay:${-Math.random() * 16}s"></span>`;
  }
  sky.innerHTML = html;
}
