// What a card mainly does, grouped into effect families. Used by the client (aura + big sign on the picture
// when icons are hidden) and by tools/art/build-prompts.mjs (the colour-coded effect drawn in generated art).
export const OP_FAMILY = {
  dmg: 'dmg', dmgPerRace: 'dmg', dmgPerCard: 'dmg', dmgAll: 'dmg', breakShields: 'dmg',
  coins: 'coins', coinsPerRace: 'coins', coinsAll: 'coins', gainWildAll: 'coins', stash: 'stash', stashAll: 'stash',
  heal: 'heal', healAll: 'heal', draw: 'draw', drawAll: 'draw', shield: 'shield', ward: 'ward', wardAll: 'ward',
  curse: 'curse', curseAll: 'curse', hex: 'hex', hexAll: 'hex', rot: 'rot', rotAll: 'rot', rotTop: 'rot',
  thorns: 'thorns', thornsAll: 'thorns', steal: 'steal', taxAll: 'steal', loot: 'loot', lootAll: 'loot',
  summon: 'summon', summonAll: 'summon', destroy: 'destroy', power: 'power', powerAll: 'power', powerReset: 'power',
  grow: 'grow', echo: 'echo', discount: 'discount', saleAll: 'discount',
};
export const FAMILY_ORDER = ['dmg', 'summon', 'heal', 'steal', 'rot', 'hex', 'curse', 'draw', 'shield', 'ward', 'thorns', 'destroy', 'loot', 'power', 'grow', 'echo', 'stash', 'discount', 'coins'];
export const FAMILY_COLOR = {
  dmg: '#d0452f', coins: '#e3b450', stash: '#3fa6c0', heal: '#56a84f', draw: '#6a8fd0', shield: '#a9b6c4', ward: '#efe6cc',
  curse: '#8a4bb4', hex: '#b45ad0', rot: '#9aad3c', thorns: '#b07a42', steal: '#d09a3c', loot: '#c08848', summon: '#9a7ae0',
  destroy: '#f07a24', power: '#e0403a', grow: '#74c050', echo: '#94cce4', discount: '#cfd06a',
};
export function cardFamilies(d) {
  const ops = [...d.fx, ...d.turn, ...d.first, ...d.last, ...d.chain, ...d.held].map((e) => OP_FAMILY[e.op]).filter(Boolean);
  const set = [...new Set(ops)].sort((a, b) => FAMILY_ORDER.indexOf(a) - FAMILY_ORDER.indexOf(b));
  return set;
}
