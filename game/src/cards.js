// Lanternfall card pool. Every name, suit and ability here is original to this game.
// Suits: ember, tide and root. Each lane on the table belongs to one suit; a card played
// into its own suit's lane is Attuned (+1 power), and two cards of one suit on the same
// side of a lane resonate (+2 lane power). Abilities are resolved by engine.js.

export const SUITS = {
  ember: { id: 'ember', name: 'Ember', glyph: '◆', color: '#ff7a45', soft: '#ffd9c4' },
  tide: { id: 'tide', name: 'Tide', glyph: '☾', color: '#4cc9f0', soft: '#d3f2fd' },
  root: { id: 'root', name: 'Root', glyph: '❧', color: '#7bd88a', soft: '#dcf7e0' },
};

export const LANES = [
  { id: 'ember', name: 'Ember Lane', suit: 'ember', motto: 'Where sparks argue' },
  { id: 'tide', name: 'Tide Lane', suit: 'tide', motto: 'Where moons pull' },
  { id: 'root', name: 'Root Lane', suit: 'root', motto: 'Where old things hold' },
];

export const ABILITIES = {
  surge: { name: 'Surge', text: 'Draw a card when played.' },
  mend: { name: 'Mend', text: 'Restore 2 life when played.' },
  pierce: { name: 'Pierce', text: 'If this lane is won, deal +2 damage.' },
  ward: { name: 'Ward', text: 'Gain 2 Ward: block 2 damage this round.' },
  echo: { name: 'Echo', text: '+2 power while an ally shares its lane.' },
  bloom: { name: 'Bloom', text: 'Gain 1 Ink when played.' },
  hex: { name: 'Hex', text: 'Weaken the strongest foe here by 2.' },
  kindling: { name: 'Kindling', text: '+3 power if played while behind here.' },
  none: { name: 'Steadfast', text: 'No trick. Just weight.' },
};

// id, name, suit, cost (Ink), power, ability, copies in each deck, art glyph, flavour line.
const DEFS = [
  ['cinder-imp', 'Cinder Imp', 'ember', 1, 2, 'kindling', 2, '♨', 'Small, rude, flammable.'],
  ['paper-kite', 'Paper Kite', 'tide', 1, 2, 'surge', 2, '✈', 'It carries messages nobody sent.'],
  ['moss-button', 'Moss Button', 'root', 1, 3, 'none', 2, '✿', 'Sewn onto the oldest coat in the wood.'],
  ['lantern-moth', 'Lantern Moth', 'ember', 2, 3, 'bloom', 2, '✦', 'It mistakes every light for home.'],
  ['brine-sprite', 'Brine Sprite', 'tide', 2, 3, 'hex', 2, '≈', 'It salts the soup of its enemies.'],
  ['hedge-knight', 'Hedge Knight', 'root', 2, 4, 'ward', 2, '♞', 'His shield is a garden gate.'],
  ['ash-violinist', 'Ash Violinist', 'ember', 3, 5, 'echo', 2, '♪', 'She plays duets with her own smoke.'],
  ['moon-abbess', 'Moon Abbess', 'tide', 3, 4, 'mend', 2, '☽', 'Her prayers arrive with the tide.'],
  ['briar-witch', 'Briar Witch', 'root', 3, 5, 'hex', 1, '♣', 'She trades thorns for secrets.'],
  ['forge-bishop', 'Forge Bishop', 'ember', 4, 6, 'pierce', 1, '♜', 'Every sermon ends with a hammer.'],
  ['undertow-choir', 'Undertow Choir', 'tide', 4, 6, 'echo', 1, '♫', 'You hear them only while sinking.'],
  ['elder-tortoise', 'Elder Tortoise', 'root', 4, 7, 'ward', 1, '⬢', 'It remembers when the river was young.'],
  ['comet-herald', 'Comet Herald', 'ember', 5, 8, 'pierce', 1, '☄', 'Bad news, delivered beautifully.'],
  ['drowned-queen', 'The Drowned Queen', 'tide', 5, 8, 'surge', 1, '♛', 'Her crown is full of seawater.'],
  ['heartwood-giant', 'Heartwood Giant', 'root', 5, 9, 'none', 1, '♣', 'The forest, standing up to look.'],
  ['spark-fox', 'Spark Fox', 'ember', 2, 4, 'none', 1, '✧', 'Nine tails, all of them lit.'],
  ['tidepool-oracle', 'Tidepool Oracle', 'tide', 3, 5, 'bloom', 1, '◎', 'She reads futures in leftover sea.'],
  ['acorn-saint', 'Acorn Saint', 'root', 2, 3, 'mend', 1, '✚', 'Patron of small beginnings.'],
];

export const CARD_DEFS = DEFS.map(([id, name, suit, cost, power, ability, copies, glyph, flavor]) => ({
  id, name, suit, cost, power, ability, copies, glyph, flavor,
}));

export function defById(id) {
  return CARD_DEFS.find((d) => d.id === id);
}

/** A fresh, unshuffled deck list of card definitions (26 cards). */
export function deckList() {
  const list = [];
  for (const def of CARD_DEFS) for (let i = 0; i < def.copies; i += 1) list.push(def);
  return list;
}
