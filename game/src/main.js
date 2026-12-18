// Lanternfall entry point: input (mouse, keyboard, drag), turn flow with the Keeper's
// animated reply, lane resolution theatre, overlays, and the ?shot= staging scenes
// used for screenshots (each stages a real position through the engine, then freezes).

import {
  advanceRound, aiChooseMove, canPlay, checkEnd, createGame, giveCard,
  laneBreakdown, log, playCard, resolveRound, undo,
} from './engine.js';
import { floater, makeSky, render, showBanner } from './render.js';
import { sfx, soundEnabled, toggleSound } from './audio.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const baseSeed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

let difficulty = 'sharp';
let state = createGame(baseSeed, difficulty);
let gameToken = 0;
const ui = { detailCard: null, targetableLanes: [], laneFlash: {}, keeperMood: 'He is polishing a lantern and watching you.' };

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, shot ? 0 : ms));

function keeperMood() {
  if (state.phase === 'ai') return 'He plays slowly, so you can read every intention.';
  if (state.ai.life <= 5) return 'His light is guttering. He knows it.';
  if (state.player.life <= 5) return 'He can smell your lantern smoke.';
  if (state.player.lanterns > state.ai.lanterns) return 'You have lit more lanes. He dislikes that.';
  if (state.round >= 7) return 'The last rounds. Every Ink matters now.';
  return 'He is polishing a lantern and watching you.';
}

function paint() {
  ui.keeperMood = keeperMood();
  ui.targetableLanes = [];
  ui.previewTotals = {};
  if (state.screen === 'play' && state.phase === 'player' && state.selected !== null) {
    state.lanes.forEach((_, i) => {
      if (!canPlay(state, 'player', state.selected, i).ok) return;
      ui.targetableLanes.push(i);
      // Preview the lane total if the selected card lands here, combos included,
      // by playing it on a throwaway clone of the state.
      const sim = JSON.parse(JSON.stringify({ ...state, history: [], log: [] }));
      if (playCard(sim, 'player', state.selected, i).ok) {
        ui.previewTotals[i] = laneBreakdown(sim, i, 'player').total;
      }
    });
  }
  render(state, ui);
  $('status').textContent = `Round ${state.round}. Your life ${Math.max(0, state.player.life)}, Keeper life ${Math.max(0, state.ai.life)}. ${state.log.at(-1)?.text ?? ''}`;
}

function selectCard(index) {
  if (state.screen !== 'play' || state.phase !== 'player') return;
  if (index < 0 || index >= state.player.hand.length) return;
  state.selected = state.selected === index ? null : index;
  ui.detailCard = state.selected === null ? ui.detailCard : state.player.hand[index];
  sfx.select();
  paint();
}

function tryPlay(handIndex, laneIndex) {
  if (state.screen !== 'play' || state.phase !== 'player') return;
  const card = state.player.hand[handIndex];
  const result = playCard(state, 'player', handIndex, laneIndex, { record: true });
  if (!result.ok) {
    sfx.denied();
    showBanner(result.why, 1100);
    return;
  }
  if (result.events.some((e) => e.includes('Resonance') || e.includes('Echoes') || e.includes('Kindling'))) sfx.combo();
  else sfx.play();
  if (card.ability === 'mend') sfx.heal();
  ui.detailCard = card;
  paint();
}

async function aiTurn(token, opening = false) {
  state.phase = 'ai';
  state.selected = null;
  log(state, opening
    ? 'The Keeper opens this round. Watch, then answer.'
    : 'You lower your hand. The Keeper answers.', 'story');
  sfx.turn();
  paint();
  await wait(650);
  let guard = 0;
  while (token === gameToken && guard < 8) {
    guard += 1;
    const move = aiChooseMove(state);
    if (!move) break;
    log(state, `The Keeper reaches for ${move.cardName} — ${move.reason}.`, 'ai');
    paint();
    await wait(720);
    if (token !== gameToken) return false;
    const result = playCard(state, 'ai', move.handIndex, move.laneIndex);
    if (!result.ok) break;
    sfx.aiPlay();
    paint();
    await wait(620);
  }
  if (token !== gameToken) return false;
  state.aiDone = true;
  log(state, opening
    ? 'The Keeper folds his hands. Your answer is final this round.'
    : 'The Keeper folds his hands. The lanes decide.', 'ai');
  paint();
  await wait(600);
  return token === gameToken;
}

async function endTurn() {
  if (state.screen !== 'play' || state.phase !== 'player') return;
  const token = gameToken;
  state.selected = null;
  if (!state.aiDone) {
    if (!(await aiTurn(token))) return;
  }
  if (token !== gameToken) return;
  await resolveTheatre(token);
}

async function resolveTheatre(token) {
  state.phase = 'resolve';
  const report = resolveRound(state);
  paint();
  for (let i = 0; i < report.lanes.length; i += 1) {
    const entry = report.lanes[i];
    if (entry.winner !== 'tie') {
      ui.laneFlash[i] = entry.winner === 'player' ? 'win' : 'lose';
      showBanner(`${entry.lane}: ${entry.playerTotal} – ${entry.aiTotal}`, 950);
      sfx.damage();
      paint();
      await wait(980);
      ui.laneFlash[i] = null;
      if (token !== gameToken) return;
    }
  }
  if (report.sweep) {
    showBanner(report.sweep === 'player' ? '✦ Lantern Sweep! ✦' : 'The Keeper sweeps the lanes…', 1500);
    if (report.sweep === 'player') sfx.combo();
    await wait(1100);
  }
  if (report.toAi) floater(`−${report.toAi} life`, 'good', $('hud-ai'));
  if (report.toPlayer) floater(`−${report.toPlayer} life`, 'hurt', $('hud-player'));
  paint();
  await wait(750);
  if (token !== gameToken) return;

  if (checkEnd(state)) {
    paint();
    showEnd();
    return;
  }
  advanceRound(state);
  if (state.phase === 'ai') {
    showBanner(`Round ${state.round} — the Keeper opens`, 1300);
    paint();
    await wait(900);
    if (token !== gameToken) return;
    if (!(await aiTurn(token, true))) return;
    state.phase = 'player';
    state.history = [];
    showBanner('Your answer', 1000);
    paint();
  } else {
    showBanner(`Round ${state.round} — you open`, 1100);
    sfx.turn();
    paint();
  }
}

function showEnd() {
  const won = state.screen === 'win';
  $('end-eyebrow').textContent = won ? 'the lanes are yours' : 'the dark keeps its keeper';
  $('end-title').textContent = won ? 'Victory' : 'Defeat';
  $('end-reason').textContent = state.endReason;
  const s = state.stats;
  const chips = [
    [s.dealt, 'damage dealt'], [s.lanesWon, 'lanterns lit'],
    [s.bestMargin, 'best lane margin'], [s.combos, 'combos struck'],
    [s.sweeps, 'lantern sweeps'], [`${Math.max(0, state.player.life)} – ${Math.max(0, state.ai.life)}`, 'final life'],
  ];
  $('end-stats').innerHTML = chips.map(([v, label]) =>
    `<div class="stat-chip"><b>${v}</b><span>${label}</span></div>`).join('');
  $('end-screen').classList.remove('hidden');
  if (won) sfx.win(); else sfx.loss();
}

function newGame() {
  gameToken += 1;
  state = createGame(Math.floor(Math.random() * 4294967296), difficulty);
  state.screen = 'play';
  ui.detailCard = null;
  ui.laneFlash = {};
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  $('help-screen').classList.add('hidden');
  showBanner('Round 1 — light the lanes', 1400);
  sfx.combo();
  paint();
}

/* ---------------- input ---------------- */

document.addEventListener('click', (event) => {
  const diffBtn = event.target.closest('[data-difficulty]');
  if (diffBtn) {
    difficulty = diffBtn.dataset.difficulty;
    document.querySelectorAll('[data-difficulty]').forEach((b) =>
      b.classList.toggle('chosen', b === diffBtn));
    sfx.select();
    return;
  }
  const handCard = event.target.closest('[data-hand]');
  if (handCard) { selectCard(Number(handCard.dataset.hand)); return; }
  const lane = event.target.closest('[data-lane]');
  if (lane && state.selected !== null) { tryPlay(state.selected, Number(lane.dataset.lane)); return; }
});

document.addEventListener('dblclick', (event) => {
  const handCard = event.target.closest('[data-hand]');
  if (!handCard) return;
  const index = Number(handCard.dataset.hand);
  const card = state.player.hand[index];
  if (!card) return;
  // Double-click plays straight into the card's attuned lane, or the first open lane.
  const attuned = state.lanes.findIndex((l) => l.suit === card.suit);
  const order = [attuned, 0, 1, 2].filter((v, i, a) => a.indexOf(v) === i);
  const laneIndex = order.find((i) => canPlay(state, 'player', index, i).ok);
  if (laneIndex !== undefined) tryPlay(index, laneIndex);
});

document.addEventListener('mouseover', (event) => {
  const handCard = event.target.closest('[data-hand]');
  if (!handCard) return;
  const card = state.player.hand[Number(handCard.dataset.hand)];
  if (card && ui.detailCard?.uid !== card.uid) {
    ui.detailCard = card;
    paint();
  }
});

let dragIndex = null;
document.addEventListener('dragstart', (event) => {
  const handCard = event.target.closest('[data-hand]');
  if (handCard) {
    dragIndex = Number(handCard.dataset.hand);
    state.selected = dragIndex;
    paint();
  }
});
document.addEventListener('dragover', (event) => {
  if (event.target.closest('[data-lane]')) event.preventDefault();
});
document.addEventListener('drop', (event) => {
  const lane = event.target.closest('[data-lane]');
  if (lane && dragIndex !== null) {
    event.preventDefault();
    tryPlay(dragIndex, Number(lane.dataset.lane));
    dragIndex = null;
  }
});

$('btn-start').addEventListener('click', (e) => { e.currentTarget.blur(); newGame(); });
$('btn-again').addEventListener('click', (e) => { e.currentTarget.blur(); newGame(); });
$('btn-end').addEventListener('click', (e) => { e.currentTarget.blur(); endTurn(); });
$('btn-undo').addEventListener('click', (e) => {
  e.currentTarget.blur();
  if (state.phase === 'player' && undo(state)) { sfx.select(); paint(); }
});
$('btn-help').addEventListener('click', (e) => { e.currentTarget.blur(); toggleHelp(); });
$('btn-close-help').addEventListener('click', (e) => { e.currentTarget.blur(); toggleHelp(false); });
$('btn-sound').addEventListener('click', (e) => { e.currentTarget.blur(); toggleSoundUi(); });

function toggleHelp(force) {
  const el = $('help-screen');
  const show = force ?? el.classList.contains('hidden');
  el.classList.toggle('hidden', !show);
}

function toggleSoundUi() {
  const on = toggleSound();
  $('btn-sound').innerHTML = `Sound ${on ? 'on' : 'off'} <kbd>M</kbd>`;
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') { toggleHelp(); return; }
  if (key === 'escape') { toggleHelp(false); state.selected = null; paint(); return; }
  if (key === 'm') { toggleSoundUi(); return; }
  if (!$('help-screen').classList.contains('hidden')) return;

  if (state.screen === 'title') {
    if (key === 'enter' || key === ' ') { event.preventDefault(); newGame(); }
    if (key === '1') document.querySelector('[data-difficulty="calm"]').click();
    if (key === '2') document.querySelector('[data-difficulty="sharp"]').click();
    if (key === '3') document.querySelector('[data-difficulty="ruthless"]').click();
    return;
  }
  if (state.screen === 'win' || state.screen === 'loss') {
    if (key === 'r' || key === 'enter') newGame();
    return;
  }
  if (state.phase !== 'player') return;

  if (/^[1-7]$/.test(key)) selectCard(Number(key) - 1);
  else if (key === 'arrowright' || key === 'arrowleft') {
    event.preventDefault();
    const n = state.player.hand.length;
    if (!n) return;
    const dir = key === 'arrowright' ? 1 : -1;
    const next = state.selected === null ? 0 : (state.selected + dir + n) % n;
    state.selected = next;
    ui.detailCard = state.player.hand[next];
    sfx.select();
    paint();
  } else if (['q', 'w', 'e'].includes(key)) {
    if (state.selected !== null) tryPlay(state.selected, 'qwe'.indexOf(key));
  } else if (key === 'enter') {
    event.preventDefault();
    endTurn();
  } else if (key === 'u') {
    if (undo(state)) { sfx.select(); paint(); }
  }
});

/* ---------------- screenshot staging ----------------
   ?shot=title|table|win|loss stages a real position through the engine (cards are
   played with playCard, so combos, Hex and Resonance all fire for real), then the
   settled frame is captured. Normal play never takes this path. */

function stageTable() {
  state = createGame(baseSeed, 'sharp');
  state.screen = 'play';
  state.round = 4;
  state.player.hand = [];
  state.ai.hand = [];
  state.player.ink = 99; state.player.maxInk = 6;
  state.ai.ink = 99; state.ai.maxInk = 6;
  state.player.lanterns = 4;
  state.ai.lanterns = 3;

  const put = (side, defId, laneIndex) => {
    giveCard(state, side, defId);
    playCard(state, side, state[side].hand.length - 1, laneIndex);
  };
  put('player', 'ash-violinist', 0);   // Ember, attuned, Echo waiting for an ally
  put('player', 'spark-fox', 0);       // Ember pair: Resonance + Echo fires
  put('player', 'moon-abbess', 1);     // Tide, attuned, Mend
  put('player', 'briar-witch', 2);     // Root, attuned, Hex finds no foe yet
  put('ai', 'undertow-choir', 1);      // Tide, attuned
  put('ai', 'brine-sprite', 1);        // Tide pair: Resonance, Hexes the Abbess
  put('ai', 'hedge-knight', 2);        // Root, attuned, Ward

  for (const id of ['comet-herald', 'tidepool-oracle', 'cinder-imp', 'elder-tortoise']) giveCard(state, 'player', id);
  for (const id of ['forge-bishop', 'paper-kite', 'moss-button', 'lantern-moth']) giveCard(state, 'ai', id);

  state.player.life = 13;
  state.ai.life = 11;
  state.player.ink = 3;
  state.ai.ink = 2;
  state.phase = 'player';
  state.firstSide = 'ai';
  state.aiDone = true;
  state.selected = 1; // Tidepool Oracle, affordable, glowing
  ui.detailCard = state.player.hand[1];
  log(state, 'Round 4 of 8. Ink refills to 6.', 'story');
  log(state, 'Your Ember lane resonates at 15. The Keeper is contesting the Tide.', 'story');
}

function stageShot(name) {
  document.body.classList.add('shot-mode');
  if (name === 'title') {
    state = createGame(baseSeed, 'sharp');
    paint();
  } else if (name === 'table') {
    stageTable();
    $('title-screen').classList.add('hidden');
    paint();
  } else if (name === 'win' || name === 'loss') {
    stageTable();
    $('title-screen').classList.add('hidden');
    if (name === 'win') {
      state.ai.life = 0; state.player.life = 9;
      state.player.lanterns = 9; state.ai.lanterns = 5;
      state.stats = { dealt: 19, taken: 9, lanesWon: 9, lanesLost: 5, bestMargin: 7, cardsPlayed: 14, combos: 5, sweeps: 1 };
      state.screen = 'win';
      state.endReason = 'The Keeper\'s last lantern gutters out. The three lanes burn for you.';
    } else {
      state.player.life = 0; state.ai.life = 7;
      state.player.lanterns = 4; state.ai.lanterns = 10;
      state.stats = { dealt: 11, taken: 18, lanesWon: 4, lanesLost: 10, bestMargin: 5, cardsPlayed: 13, combos: 3, sweeps: 0 };
      state.screen = 'loss';
      state.endReason = 'Your light goes out, and the Keeper keeps the dark.';
    }
    state.phase = 'over';
    state.selected = null;
    paint();
    showEnd();
  } else {
    paint();
  }
  let frames = 0;
  const settle = () => {
    frames += 1;
    if (frames < 3) requestAnimationFrame(settle);
    else window.__shotReady = true;
  };
  requestAnimationFrame(settle);
}

makeSky();
if (shot) stageShot(shot);
else paint();
