// Lanternfall rules engine: game state, card play, lane scoring, the Keeper's AI and
// round resolution. No DOM in here, so the same code drives the page, the screenshot
// staging scenes and the headless rule tests.

import { LANES, deckList, defById } from './cards.js';

export const MAX_ROUNDS = 8;
export const LANE_CAPACITY = 2;
export const HAND_LIMIT = 7;
export const LANE_DAMAGE_CAP = 6;
export const SWEEP_BONUS = 3;

export const DIFFICULTIES = {
  calm: { id: 'calm', name: 'Calm Keeper', aiLife: 15, threshold: 2.2, blurb: 'A gentle first duel. The Keeper holds back.' },
  sharp: { id: 'sharp', name: 'Sharp Keeper', aiLife: 17, threshold: 1.0, blurb: 'An even duel. The Keeper contests every lane.' },
  ruthless: { id: 'ruthless', name: 'Ruthless Keeper', aiLife: 19, threshold: 0.35, blurb: 'The Keeper spends everything and hunts lethal.' },
};

let uidCounter = 1;

function nextRandom(state) {
  // mulberry32, with the state kept inside the game object so undo snapshots stay exact.
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffled(state, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function makeCard(def) {
  return { ...def, uid: uidCounter++, weakened: 0, bonus: 0 };
}

function makeSide(state, life) {
  return {
    life, maxLife: life, lanterns: 0, ink: 0, maxInk: 0, ward: 0,
    deck: shuffled(state, deckList()).map(makeCard), hand: [], discard: [],
  };
}

export function createGame(seed = 1, difficulty = 'sharp') {
  const diff = DIFFICULTIES[difficulty] ?? DIFFICULTIES.sharp;
  const state = {
    screen: 'title', phase: 'player', difficulty: diff.id,
    round: 1, maxRounds: MAX_ROUNDS, rngState: (seed >>> 0) || 1,
    player: null, ai: null,
    lanes: LANES.map((lane) => ({ ...lane, player: [], ai: [] })),
    selected: null, log: [], banner: '', history: [], resolution: null,
    stats: { dealt: 0, taken: 0, lanesWon: 0, lanesLost: 0, bestMargin: 0, cardsPlayed: 0, combos: 0, sweeps: 0 },
    endReason: '',
  };
  state.player = makeSide(state, 20);
  state.ai = makeSide(state, diff.aiLife);
  draw(state, 'player', 5);
  draw(state, 'ai', 5);
  startRound(state, true);
  log(state, 'The Keeper lights three lanes. Win them, and the light is yours.', 'story');
  return state;
}

export function log(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function inkForRound(round) {
  return Math.min(2 + round, 7);
}

export function startRound(state, first = false) {
  // The first move alternates each round: answering second is powerful, so both
  // duelists take turns holding that advantage.
  state.firstSide = state.round % 2 === 1 ? 'player' : 'ai';
  state.aiDone = false;
  state.phase = state.firstSide;
  state.selected = null;
  state.resolution = null;
  for (const lane of state.lanes) { lane.player = []; lane.ai = []; }
  for (const side of ['player', 'ai']) {
    const s = state[side];
    s.maxInk = inkForRound(state.round);
    s.ink = s.maxInk;
    s.ward = 0;
    if (!first) draw(state, side, 2);
  }
  state.history = [];
}

export function draw(state, side, count) {
  const s = state[side];
  let drawn = 0;
  for (let i = 0; i < count; i += 1) {
    if (s.hand.length >= HAND_LIMIT || s.deck.length === 0) break;
    s.hand.push(s.deck.pop());
    drawn += 1;
  }
  return drawn;
}

/** Effective power of one card on the table, with every modifier the rules give it. */
export function cardPower(state, laneIndex, side, card) {
  const lane = state.lanes[laneIndex];
  let power = Math.max(0, card.power - card.weakened) + card.bonus;
  if (card.suit === lane.suit) power += 1; // Attunement
  if (card.ability === 'echo' && lane[side].length > 1) power += 2; // Echo
  return power;
}

export function laneBreakdown(state, laneIndex, side) {
  const lane = state.lanes[laneIndex];
  const cards = lane[side];
  const parts = cards.map((card) => ({ card, power: cardPower(state, laneIndex, side, card) }));
  const resonance = cards.length > 1 && cards[0].suit === cards[1].suit ? 2 : 0;
  const total = parts.reduce((sum, p) => sum + p.power, 0) + resonance;
  const pierce = cards.filter((c) => c.ability === 'pierce').length * 2;
  return { parts, resonance, total, pierce };
}

export function laneTotals(state, laneIndex) {
  return {
    player: laneBreakdown(state, laneIndex, 'player'),
    ai: laneBreakdown(state, laneIndex, 'ai'),
  };
}

export function canPlay(state, side, handIndex, laneIndex) {
  const s = state[side];
  const card = s.hand[handIndex];
  if (!card) return { ok: false, why: 'No such card.' };
  if (card.cost > s.ink) return { ok: false, why: `Needs ${card.cost} Ink, you have ${s.ink}.` };
  if (state.lanes[laneIndex][side].length >= LANE_CAPACITY) return { ok: false, why: 'That side of the lane is full.' };
  return { ok: true };
}

function snapshot(state) {
  const { history, ...rest } = state;
  return JSON.stringify(rest);
}

export function undo(state) {
  const prev = state.history.pop();
  if (!prev) return false;
  const history = state.history;
  Object.assign(state, JSON.parse(prev));
  state.history = history;
  log(state, 'You take the card back. The Keeper pretends not to notice.', 'player');
  return true;
}

/**
 * Play a card from a hand into a lane. Returns a list of human-readable events.
 * `record` pushes an undo snapshot first (player plays only).
 */
export function playCard(state, side, handIndex, laneIndex, { record = false } = {}) {
  const check = canPlay(state, side, handIndex, laneIndex);
  if (!check.ok) return { ok: false, why: check.why, events: [] };
  if (record) state.history.push(snapshot(state));

  const s = state[side];
  const foe = side === 'player' ? 'ai' : 'player';
  const lane = state.lanes[laneIndex];
  const [card] = s.hand.splice(handIndex, 1);
  s.ink -= card.cost;

  const before = laneTotals(state, laneIndex);
  const behind = before[side].total < before[foe].total;
  lane[side].push(card);
  const events = [];
  const who = side === 'player' ? 'You play' : 'Keeper plays';
  events.push(`${who} ${card.name} (${card.cost} Ink, ${card.power} power) into the ${lane.name}.`);

  if (card.suit === lane.suit) events.push(`${card.name} is Attuned here: +1 power.`);
  if (lane[side].length === 2 && lane[side][0].suit === lane[side][1].suit) {
    events.push(`Resonance! Two ${card.suit} cards share the lane: +2 power.`);
    if (side === 'player') state.stats.combos += 1;
  }
  if (card.ability === 'echo' && lane[side].length > 1) events.push(`${card.name} Echoes its ally: +2 power.`);

  switch (card.ability) {
    case 'surge': {
      const n = draw(state, side, 1);
      events.push(n ? `${card.name} Surges: ${side === 'player' ? 'you draw' : 'the Keeper draws'} a card.` : `${card.name} Surges, but the hand is full.`);
      break;
    }
    case 'mend': {
      const healed = Math.min(2, s.maxLife - s.life);
      s.life += healed;
      events.push(`${card.name} Mends ${healed} life.`);
      break;
    }
    case 'ward':
      s.ward += 2;
      events.push(`${card.name} raises a Ward of 2.`);
      break;
    case 'bloom':
      s.ink = Math.min(s.ink + 1, s.maxInk + 2);
      events.push(`${card.name} Blooms: +1 Ink (now ${s.ink}).`);
      break;
    case 'hex': {
      const foes = lane[foe];
      if (foes.length) {
        const target = foes.reduce((best, c, i) =>
          (cardPower(state, laneIndex, foe, c) > cardPower(state, laneIndex, foe, foes[best]) ? i : best), 0);
        foes[target].weakened += 2;
        events.push(`${card.name} Hexes ${foes[target].name}: -2 power.`);
      } else {
        events.push(`${card.name}'s Hex finds no foe in the lane.`);
      }
      break;
    }
    case 'kindling':
      if (behind) {
        card.bonus += 3;
        events.push(`${card.name} catches Kindling from behind: +3 power.`);
        if (side === 'player') state.stats.combos += 1;
      }
      break;
    case 'pierce':
      events.push(`${card.name} will Pierce for +2 if the lane falls.`);
      break;
    default:
      break;
  }

  if (side === 'player') state.stats.cardsPlayed += 1;
  for (const e of events) log(state, e, side);
  state.selected = null;
  return { ok: true, card, events };
}

/** Expected damage each side would take if the round resolved right now. */
export function projectedDamage(state) {
  let toPlayer = 0;
  let toAi = 0;
  let playerLanes = 0;
  let aiLanes = 0;
  state.lanes.forEach((lane, i) => {
    const t = laneTotals(state, i);
    const margin = t.player.total - t.ai.total;
    if (margin > 0) { toAi += Math.min(margin, LANE_DAMAGE_CAP) + t.player.pierce; playerLanes += 1; }
    if (margin < 0) { toPlayer += Math.min(-margin, LANE_DAMAGE_CAP) + t.ai.pierce; aiLanes += 1; }
  });
  if (playerLanes === 3) toAi += SWEEP_BONUS;
  if (aiLanes === 3) toPlayer += SWEEP_BONUS;
  toPlayer = Math.max(0, toPlayer - state.player.ward);
  toAi = Math.max(0, toAi - state.ai.ward);
  return { toPlayer, toAi, playerLanes, aiLanes };
}

function cloneForSim(state) {
  const { history, log: _log, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}

/**
 * The Keeper's brain: try every affordable card in every open lane on a cloned state,
 * score the swing in projected damage and lanterns, then explain the winning idea in
 * plain words so its choices read as intent, not noise. Returns null to pass.
 */
export function aiChooseMove(state) {
  const diff = DIFFICULTIES[state.difficulty];
  const before = projectedDamage(state);
  const netBefore = before.toPlayer - before.toAi + (before.aiLanes - before.playerLanes) * 1.6;
  let best = null;

  state.ai.hand.forEach((card, handIndex) => {
    if (card.cost > state.ai.ink) return;
    state.lanes.forEach((lane, laneIndex) => {
      if (lane.ai.length >= LANE_CAPACITY) return;
      const sim = cloneForSim(state);
      sim.log = [];
      sim.history = [];
      const laneBefore = laneTotals(sim, laneIndex);
      const result = playCard(sim, 'ai', handIndex, laneIndex);
      if (!result.ok) return;
      const after = projectedDamage(sim);
      const netAfter = after.toPlayer - after.toAi + (after.aiLanes - after.playerLanes) * 1.6;
      let score = (netAfter - netBefore) * 2.2;

      // Ability value that projected damage does not see yet.
      if (card.ability === 'surge') score += 1.1;
      if (card.ability === 'mend') score += state.ai.life <= state.ai.maxLife - 4 ? 1.6 : 0.3;
      if (card.ability === 'ward') score += before.toAi > 0 ? 1.2 : 0.4;
      if (card.ability === 'bloom') score += 0.7;
      // Ink efficiency, and don't throw the crown jewels away in round one.
      score -= card.cost * 0.5;
      if (state.round <= 2 && card.cost >= 5) score -= 2.2;
      // Overkill is waste: piling onto a lane already won by a lot scores less.
      const marginBefore = laneBefore.ai.total - laneBefore.player.total;
      if (marginBefore >= 4) score -= 1.8;
      // Lethal, or stopping the player's lethal, dwarfs everything else.
      if (after.toPlayer >= state.player.life && before.toPlayer < state.player.life) score += 30;
      if (before.toAi >= state.ai.life && after.toAi < state.ai.life) score += 25;
      // A sweep is a story the Keeper loves to tell.
      if (after.aiLanes === 3 && before.aiLanes < 3) score += 3;

      const reasons = [];
      const laneAfter = laneTotals(sim, laneIndex);
      if (laneBefore.ai.total <= laneBefore.player.total && laneAfter.ai.total > laneAfter.player.total) {
        reasons.push(`to flip the ${lane.name}`);
      } else if (laneBefore.player.total > laneBefore.ai.total) {
        reasons.push(`to blunt your lead in the ${lane.name}`);
      } else if (after.aiLanes === 3) {
        reasons.push('hunting a Lantern Sweep');
      }
      if (lane.ai.length === 1 && lane.ai[0].suit === card.suit) reasons.push('for Resonance');
      else if (card.suit === lane.suit) reasons.push('Attuned to its lane');
      if (card.ability === 'surge') reasons.push('to draw deeper');
      if (card.ability === 'mend' && state.ai.life < state.ai.maxLife) reasons.push('to mend its wounds');
      if (card.ability === 'ward' && before.toAi > 0) reasons.push('behind a Ward');
      if (card.ability === 'hex' && lane.player.length) reasons.push('to Hex your strongest card there');
      if (!reasons.length) reasons.push('pressing its advantage');

      if (!best || score > best.score) {
        best = { handIndex, laneIndex, score, cardName: card.name, reason: reasons[0] };
      }
    });
  });

  if (!best || best.score < diff.threshold) return null;
  return best;
}

/** Resolve all three lanes, apply damage, and report what happened lane by lane. */
export function resolveRound(state) {
  const report = { lanes: [], toPlayer: 0, toAi: 0, sweep: null };
  let playerLanes = 0;
  let aiLanes = 0;

  state.lanes.forEach((lane, i) => {
    const t = laneTotals(state, i);
    const margin = t.player.total - t.ai.total;
    const entry = {
      lane: lane.name, playerTotal: t.player.total, aiTotal: t.ai.total,
      winner: margin > 0 ? 'player' : margin < 0 ? 'ai' : 'tie', damage: 0, pierce: 0,
    };
    if (margin > 0) {
      entry.damage = Math.min(margin, LANE_DAMAGE_CAP);
      entry.pierce = t.player.pierce;
      report.toAi += entry.damage + entry.pierce;
      playerLanes += 1;
      state.player.lanterns += 1;
      state.stats.lanesWon += 1;
      state.stats.bestMargin = Math.max(state.stats.bestMargin, margin);
    } else if (margin < 0) {
      entry.damage = Math.min(-margin, LANE_DAMAGE_CAP);
      entry.pierce = t.ai.pierce;
      report.toPlayer += entry.damage + entry.pierce;
      aiLanes += 1;
      state.ai.lanterns += 1;
      state.stats.lanesLost += 1;
    }
    report.lanes.push(entry);
  });

  if (playerLanes === 3) { report.toAi += SWEEP_BONUS; report.sweep = 'player'; state.stats.sweeps += 1; }
  if (aiLanes === 3) { report.toPlayer += SWEEP_BONUS; report.sweep = 'ai'; }

  const blockedByPlayer = Math.min(state.player.ward, report.toPlayer);
  const blockedByAi = Math.min(state.ai.ward, report.toAi);
  report.blockedByPlayer = blockedByPlayer;
  report.blockedByAi = blockedByAi;
  report.toPlayer -= blockedByPlayer;
  report.toAi -= blockedByAi;

  state.player.life -= report.toPlayer;
  state.ai.life -= report.toAi;
  state.stats.dealt += report.toAi;
  state.stats.taken += report.toPlayer;
  state.resolution = report;

  for (const entry of report.lanes) {
    if (entry.winner === 'tie') log(state, `${entry.lane}: ${entry.playerTotal} to ${entry.aiTotal}. The lane stays dark.`, 'resolve');
    else {
      const winner = entry.winner === 'player' ? 'You take' : 'Keeper takes';
      log(state, `${entry.lane}: ${entry.playerTotal} to ${entry.aiTotal}. ${winner} it for ${entry.damage}${entry.pierce ? ` +${entry.pierce} Pierce` : ''} damage.`, 'resolve');
    }
  }
  if (report.sweep) log(state, report.sweep === 'player'
    ? `Lantern Sweep! All three lanes burn for you: +${SWEEP_BONUS} damage.`
    : `The Keeper sweeps all three lanes: +${SWEEP_BONUS} damage.`, 'resolve');
  if (blockedByPlayer) log(state, `Your Ward blocks ${blockedByPlayer} damage.`, 'resolve');
  if (blockedByAi) log(state, `The Keeper's Ward blocks ${blockedByAi} damage.`, 'resolve');

  // The table clears; played cards go to their discard piles.
  for (const lane of state.lanes) {
    state.player.discard.push(...lane.player);
    state.ai.discard.push(...lane.ai);
  }
  return report;
}

/** After a resolution: is the duel over? Sets screen/endReason and returns true if so. */
export function checkEnd(state) {
  const p = state.player;
  const a = state.ai;
  if (a.life <= 0 && p.life > 0) return finish(state, 'win', 'The Keeper\'s last lantern gutters out.');
  if (p.life <= 0 && a.life > 0) return finish(state, 'loss', 'Your light goes out, and the Keeper keeps the dark.');
  if (p.life <= 0 && a.life <= 0) {
    return p.lanterns >= a.lanterns
      ? finish(state, 'win', 'Both lights fall — but yours lit more lanes on the way down.')
      : finish(state, 'loss', 'Both lights fall, and the Keeper lit more lanes.');
  }
  if (state.round >= state.maxRounds) {
    if (p.life !== a.life) {
      return p.life > a.life
        ? finish(state, 'win', `Eight rounds burn down. Your light stands taller, ${p.life} to ${a.life}.`)
        : finish(state, 'loss', `Eight rounds burn down. The Keeper's light stands taller, ${a.life} to ${p.life}.`);
    }
    if (p.lanterns !== a.lanterns) {
      return p.lanterns > a.lanterns
        ? finish(state, 'win', 'Equal life, but you lit more lanterns across the duel.')
        : finish(state, 'loss', 'Equal life, but the Keeper lit more lanterns.');
    }
    return finish(state, 'loss', 'Perfectly even — and the Keeper keeps ties. The dark stays his.');
  }
  return false;
}

function finish(state, screen, reason) {
  state.screen = screen;
  state.phase = 'over';
  state.endReason = reason;
  log(state, reason, 'story');
  return true;
}

export function advanceRound(state) {
  state.round += 1;
  startRound(state);
  log(state, `Round ${state.round} of ${state.maxRounds}. Ink refills to ${state.player.maxInk}.`, 'story');
}

/** Put a named card straight into a hand (screenshot staging and tests). */
export function giveCard(state, side, defId) {
  const card = makeCard(defById(defId));
  state[side].hand.push(card);
  return card;
}
