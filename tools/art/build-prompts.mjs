// Builds the prompt files for an image generator and the manifest the importer uses to cut sheets back into
// game images.   node tools/art/build-prompts.mjs
// Output: art/prompts/*.md (ready-to-paste prompts), art/manifest.json (which picture goes where).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, RACES } from '../../shared/cards.js';
import { cardFamilies } from '../../shared/families.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'art');
const subjects = JSON.parse(readFileSync(join(ROOT, 'tools/art/subjects.json'), 'utf8'));

// ---------- the common style: every picture must look like one set ----------
export const STYLE = [
  'Hand-painted dark Slavic fairy-tale illustration for a card game: an old witch grimoire mixed with Russian lubok woodcut prints.',
  'Bold clean silhouettes, confident thick ink outlines, simple flat shapes with soft painterly shading, visible parchment grain.',
  'Limited muted palette: soot black, bone ivory, rust red, moss green, tarnished gold, plus ONE accent colour for the magic effect.',
  'Night mood, warm candle and moon light, slightly eerie and mysterious but friendly enough for children 8+; no blood, no gore.',
  'Must read at thumbnail size: one main subject, big and clear, simple uncluttered background.',
  'No text, no letters, no numbers, no runes that look like letters, no card frame, no border, no watermark, no signature.',
].join(' ');

// Where things go on the card («Свиток» look): name on a strip at the top, icons in a column on the right.
const COMPOSITION = 'Tall portrait card. Main subject in the LEFT two thirds, facing right toward the action. The painting fills the whole picture edge to edge: no bars, no stripes, no frame, no border, no margin. The sky or background simply continues to the top and bottom edges, just a little simpler there (the name and caption are printed over them). Keep the right third less busy (game icons are drawn over it), but the magic effect may flow into it.';

// Compact versions for 8-card sheets: generators cap a prompt at ~3000 characters.
const STYLE_SHORT = 'Hand-painted dark Slavic fairy-tale card art, witch grimoire meets Russian lubok woodcut. Bold silhouettes, thick ink outlines, flat shapes, soft shading, parchment grain. Muted palette (soot black, bone ivory, rust red, moss green, tarnished gold) plus ONE accent colour for the magic. Night, candle and moon light, eerie but kid-friendly, no gore. One big clear subject, simple background. No text, letters, numbers, frames or borders.';
const COMPOSITION_SHORT = 'In each cell: the painting fills the cell edge to edge, NO bars, stripes, frame or border inside a cell; background continues to the top and bottom edges; subject in the left two thirds facing right; right third less busy.';
const PROMPT_LIMIT = 3000;

// The picture itself says what the card does: one colour and one recognisable action per effect family.
// Colours match the in-game icons, so a player learns «red bolt = damage, green glow = healing».
export const EFFECT_CUE = {
  dmg: { color: 'blood red and ember orange', cue: 'an attack in motion: a red-orange bolt, slash or fiery strike flying from the subject toward the right edge', short: 'a red-orange fiery bolt flying right' },
  coins: { color: 'warm gold', cue: 'a few gold coins glinting and spilling, warm golden light', short: 'gold coins spilling' },
  stash: { color: 'teal and gold', cue: 'gold coins sinking into dark teal water or a deep pouch, glimmering below the surface', short: 'gold coins sinking into teal water' },
  heal: { color: 'soft green', cue: 'a gentle green healing glow with small leaves and drops of living water rising', short: 'soft green glow with leaves and drops' },
  draw: { color: 'pale blue', cue: 'pale blue glowing pages or playing cards fluttering up around the subject', short: 'pale blue glowing cards fluttering up' },
  shield: { color: 'silver blue', cue: 'a translucent silver-blue round shield of light in front of the subject', short: 'silver-blue round shield of light' },
  ward: { color: 'ivory white', cue: 'a white protective ring of light with simple charm signs around the subject', short: 'white protective ring of light' },
  curse: { color: 'violet and black', cue: 'a sticky black-violet ink blot dripping, spreading to a target', short: 'black-violet ink blot dripping' },
  hex: { color: 'violet', cue: 'a violet spiral of evil-eye magic flying toward a target, a staring eye shape in the smoke', short: 'violet evil-eye spiral' },
  rot: { color: 'sickly yellow-green', cue: 'sickly yellow-green mist, mould and creeping rot spreading', short: 'sickly yellow-green rot mist' },
  thorns: { color: 'dark brown and red', cue: 'dark spiky thorns and brambles bristling around the subject', short: 'dark spiky brambles' },
  steal: { color: 'gold and shadow', cue: 'a shadowy hand snatching gold coins away', short: 'shadowy hand snatching coins' },
  loot: { color: 'amber', cue: 'grabbing a glowing card or bundle off a merchant cart', short: 'grabbing a glowing card off a cart' },
  summon: { color: 'lilac', cue: 'small ghostly lilac minions or spirits appearing beside the subject', short: 'little lilac ghost spirits' },
  destroy: { color: 'bright orange flame', cue: 'an old paper scrap burning to ash in bright orange flame', short: 'paper scrap burning in orange flame' },
  power: { color: 'angry red', cue: 'a red rage aura, clenched fists, veins of red light', short: 'red rage aura' },
  grow: { color: 'fresh green', cue: 'the subject visibly growing bigger, upward sprouting vines and rising arrows of light', short: 'subject growing, green vines rising' },
  echo: { color: 'pale cyan', cue: 'a ghostly pale-cyan duplicate afterimage repeating the last gesture', short: 'pale-cyan ghostly afterimage' },
  discount: { color: 'pale yellow-green', cue: 'a price tag being cut in half', short: 'price tag cut in half' },
};
// Background tint per race keeps a sheet harmonious and lets players spot a race at a glance.
const RACE_TINT = {
  human: 'deep night blue', elf: 'dark forest green', orc: 'smoky crimson', beast: 'rust and burnt orange', dwarf: 'ochre underground glow',
  fey: 'violet marsh mist', sea: 'dark teal water', bird: 'steel blue sky', dead: 'grey-violet graveyard fog', serpent: 'olive green', neutral: 'sepia brown',
};
const RARITY_CUE = { legendary: 'Legendary: majestic pose, faint golden halo backlight.', epic: 'Epic: dramatic lighting.', starter: 'Very simple starter item, humble.' };

function cueOf(d) {
  const fams = cardFamilies(d);
  if (d.type === 'curse') return 'Effect: a sticky black curse blot, nothing good.';
  if (!fams.length) return 'Effect: nothing happens — a dull empty grey puff.';
  const [a, b] = fams;
  const main = EFFECT_CUE[a];
  let t = `Effect (accent colour ${main.color}): ${main.cue}.`;
  if (b && b !== a) t += ` Smaller second effect: ${EFFECT_CUE[b].cue}.`;
  return t;
}
function cueShort(d) {
  const fams = cardFamilies(d);
  if (d.type === 'curse') return 'black curse blot';
  if (!fams.length) return 'dull empty grey puff';
  const [a, b] = fams;
  return EFFECT_CUE[a].short + (b && b !== a ? `, small ${EFFECT_CUE[b].short}` : '');
}
const RARITY_SHORT = { legendary: 'legendary, golden halo', epic: 'epic, dramatic light', starter: 'humble starter' };
function cardPromptShort(d, withTint) {
  const subj = subjects[d.id] || `${d.name} (Slavic folklore)`;
  const parts = [subj, `magic: ${cueShort(d)}`];
  if (withTint) parts.push(`bg ${RACE_TINT[d.race] || RACE_TINT.neutral}`);
  if (RARITY_SHORT[d.rarity]) parts.push(RARITY_SHORT[d.rarity]);
  return parts.join('; ') + '.';
}
function cardPrompt(d) {
  const subj = subjects[d.id] || `${d.name} (Slavic folklore)`;
  return `${subj}. Background tint: ${RACE_TINT[d.race] || RACE_TINT.neutral}. ${cueOf(d)} ${RARITY_CUE[d.rarity] || ''}`.trim();
}

// ---------- card sheets: 8 cards per image, grouped by race so one sheet has one palette ----------
const ORDER = ['neutral', 'human', 'elf', 'orc', 'beast', 'dwarf', 'fey', 'sea', 'bird', 'dead', 'serpent'];
const cards = [...CARDS].filter((d) => d.type !== 'event').sort((a, b) => ORDER.indexOf(a.race) - ORDER.indexOf(b.race));
const events = CARDS.filter((d) => d.type === 'event');
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const groups = [];
for (const race of ORDER) for (const part of chunk(cards.filter((d) => d.race === race), 8)) groups.push({ race, list: part });
for (const part of chunk(events, 8)) groups.push({ race: 'event', list: part });
// merge small leftovers of different races into shared sheets so nothing is wasted
const sheets = [];
let pending = [];
for (const g of groups) {
  if (g.list.length === 8) sheets.push(g.list);
  else pending.push(...g.list);
  while (pending.length >= 8) sheets.push(pending.splice(0, 8));
}
if (pending.length) sheets.push(pending);

const GRID = { cols: 4, rows: 2 };
function sheetPrompt(list) {
  const tints = new Set(list.map((d) => RACE_TINT[d.race] || RACE_TINT.neutral));
  const shared = tints.size === 1 ? [...tints][0] : null;
  const cells = list.map((d, i) => `${i + 1}. ${cardPromptShort(d, !shared)}`).join('\n');
  const empty = 8 - list.length;
  return [
    `ONE image: a grid of ${GRID.cols} columns × ${GRID.rows} rows = 8 separate card pictures, equal tall portrait cells, cells separated only by thin solid black gutter lines, no outer margin, nothing crossing a gutter.`,
    `Same style in every cell: ${STYLE_SHORT}`,
    COMPOSITION_SHORT,
    shared ? `Background tint of all cells: ${shared}.` : '',
    'Cells, left to right, top row first:',
    cells,
    empty ? `Cells ${list.length + 1}–8: plain dark empty parchment.` : '',
  ].filter(Boolean).join('\n');
}

// ---------- other assets ----------
const ICON_STYLE = 'Flat monochrome pictogram: pure ivory (#f3e2b8) shape on a pure black background, bold simple silhouette with thick strokes, centred with generous padding, readable at 16 px, no text, no outline frame, no gradient, no texture.';
const ICONS = {
  dmg: 'a short sword striking diagonally with a spark', coins: 'a round coin with a stamped mark', heal: 'a heart with a small leaf', shield: 'a round warrior shield',
  draw: 'two playing cards fanned out', curse: 'an ink blot with a drip', hex: 'an evil eye with spiral pupil', rot: 'a rotting mushroom skull',
  thorns: 'a thorny bramble branch', ward: 'a protective amulet with a ring', loot: 'a hand pulling a card from a cart', summon: 'a little ghost rising',
  stash: 'a coin falling into a pot of water', power: 'a raised clenched fist', grow: 'a sprout with an upward arrow', steal: 'a grabbing hand with a coin',
  echo: 'two overlapping sound arcs', destroy: 'a flame burning a paper scrap', discount: 'a price tag cut in half', wild: 'a swirling star of chaos',
  exec: 'an axe over a cracked skull', vamp: 'a fang with a drop', kill: 'a skull', t_choose: 'a crosshair target', t_all: 'three small figures',
  t_neighbors: 'arrows pointing left and right', t_strongest: 'a tall figure with an arrow up', t_weakest: 'a small figure with an arrow down', t_self: 'a figure pointing at itself',
  ally: 'two hands shaking', turn: 'an hourglass', first: 'a rising sun on the horizon', last: 'a waning crescent moon', chain: 'two chain links',
  held: 'a hand holding a card close', revenge: 'an angry face with a lightning bolt', per: 'a multiplication cross with small stacked cards',
};
const RACE_ICON = {
  human: 'a burning church candle', elf: 'a fir tree', orc: 'a horned devil head', beast: 'a howling wolf head', dwarf: 'a crossed pickaxe',
  fey: 'a spider web', sea: 'a curling wave', bird: 'a feather', dead: 'a skull', serpent: 'a coiled snake', neutral: 'an eight-pointed star',
};
const BACKGROUNDS = [
  { id: 'bg_night', size: '16:9', css: '.game.v3, .boot, .ai-bg', prop: 'background', fit: 'center bottom / cover', desc: 'a dark night pine forest under a big pale moon in the upper middle, tall black fir silhouettes framing both sides, a few warm fireflies, low silver mist on the ground, an empty mossy clearing in the lower middle. Moonlight cool blue-grey, fireflies the only warm accent. The lower half is darker and simpler (game cards are laid over it)' },
  { id: 'bg_shop', size: '16:9', css: '.game.v3.screen-shop', prop: 'background', fit: 'center bottom / cover', desc: 'a wandering merchant\'s night stall at the edge of a forest: a wide wooden counter under a faded red-and-ivory striped awning, warm oil lanterns hanging from the awning, shelves at the back with clay jars, herb bundles, small chests and dangling charms, dark forest behind. Warm amber lantern light as the accent. The counter top in the lower middle is empty, wide and plain (cards are placed on it)' },
  { id: 'bg_book', size: '16:9', css: '.game.v3.screen-play', prop: 'background', fit: 'center / cover', desc: 'a witch\'s hut interior at night, looking down at a heavy old oak table: a few melting candles at the corners, dried herbs and garlic hanging from smoky beams at the top edge, a mortar, bones and jars pushed to the sides. Warm candle-gold accent. The centre of the table is large, empty and plain bare wood: NO book, no open pages, no paper, no map there (the game draws its own spell book over it)' },
  { id: 'bg_arena', size: '16:9', css: '.game.v3.screen-circle', prop: 'background', fit: 'center bottom / cover', desc: 'a round forest clearing at night with a crackling campfire in the middle distance, old carved wooden idols with stern faces standing around the edge among dark trees, sparks rising, starry sky above. Firelight orange as the accent. No magic circle, no rays, no characters. The middle ground is empty, flat trodden earth (cards fly there)' },
  { id: 'bg_lobby', size: '16:9', css: '.screen.lobby::before', prop: 'background', fit: 'center bottom / cover', desc: 'a crooked old hut on giant chicken legs standing among dark twisted trees, warm yellow light in its small window, a winding footpath leading from the viewer to its door, a starry sky with a thin moon, a little smoke from the chimney. The hut\'s window is the warm accent; everything else is deep night blue' },
  { id: 'card_back', size: '3:4', css: '.card-back .cb-inner', prop: 'background', fit: 'center / cover', desc: 'the back of a playing card: a symmetrical ornament of an eight-pointed star inside a ring of folk-pattern leaves, ivory and tarnished gold lines on deep soot black, a thin repeated border pattern near the edges; perfectly symmetrical left-right and top-bottom, flat, no perspective, no shading on the background' },
];
const HEROES = [
  ['tank', 'Kuznets Bronebok, a broad bearded blacksmith in a leather apron with a hammer and an iron shield'],
  ['merchant', 'Kupchikha Serebryanka, a sly merchant woman in a fur-trimmed coat with a silver purse'],
  ['archer', 'Strelets Metkiy Glaz, a lean archer with a fur hat and a longbow, one eye squinting'],
  ['healer', 'Babka-znakharka, a kind old village herbalist with a basket of herbs and a small wooden spoon'],
  ['alchemist', 'a white-eyed Chud alchemist with bubbling flasks and copper goggles'],
  ['friend', 'Pobratim nechisti, a cheerful young man arm in arm with a small friendly forest spirit'],
];

// ---------- write everything ----------
mkdirSync(join(OUT, 'prompts'), { recursive: true });
mkdirSync(join(OUT, 'incoming'), { recursive: true });
if (!existsSync(join(OUT, 'incoming/.keep'))) writeFileSync(join(OUT, 'incoming/.keep'), '');

const manifest = { grid: GRID, sheets: [], icons: [], races: [], assets: [], heroes: [] };
let md = `# Карты: промпты листов по 8 картинок\n\nКаждый лист — одна генерация. Скопируй блок целиком в генератор, сохрани картинку как\n\`art/incoming/<имя листа>.png\` (например \`cards-01.png\`) и запусти импорт (см. art/README.md).\n\nФормат в промптах не указан — выбирай в генераторе. Лучше всего **4:3**: клетки 4×2 тогда почти 5:7 и при нарезке почти ничего не срежется.\n\n`;
sheets.forEach((list, i) => {
  const name = `cards-${String(i + 1).padStart(2, '0')}`;
  manifest.sheets.push({ name, kind: 'cards', cols: GRID.cols, rows: GRID.rows, aspect: '5:7', cells: list.map((d) => d.id) });
  md += `## ${name}\n\n${list.map((d, j) => `${j + 1}. **${d.name}** (\`${d.id}\`)`).join(' · ')}\n\n\`\`\`text\n${sheetPrompt(list)}\n\`\`\`\n\n`;
});
writeFileSync(join(OUT, 'prompts/cards-sheets.md'), md);
const tooLong = sheets.map((l, i) => [i + 1, sheetPrompt(l).length]).filter(([, n]) => n > PROMPT_LIMIT);
if (tooLong.length) console.warn(`! sheets over ${PROMPT_LIMIT} chars: ${tooLong.map(([i, n]) => `cards-${String(i).padStart(2, '0')} (${n})`).join(', ')} — shorten tools/art/subjects.json`);

let single = `# Карты: по одной картинке\n\nЕсли генератор плохо делает сетку — генерируй каждую карту отдельно (формат лучше 3:4)\nи сохраняй как \`art/incoming/card_<id>.png\`.\n\nОбщий стиль (добавь к каждому, если генератор не помнит контекст):\n\n\`\`\`text\n${STYLE}\n${COMPOSITION}\n\`\`\`\n\n`;
for (const d of [...cards, ...events]) single += `- **${d.name}** — \`card_${d.id}.png\`\n  \`\`\`text\n  ${cardPrompt(d)}\n  \`\`\`\n`;
writeFileSync(join(OUT, 'prompts/cards-single.md'), single);

// icons and race emblems: square cells, 4×2 per sheet
let am = `# Иконки, гербы рас, фоны и прочее\n\nСохраняй готовые картинки в \`art/incoming/\` под указанным именем и запускай импорт.\n\n## Иконки эффектов (листы 4×2)\n\nФормат в промптах не указан — для листов иконок и гербов лучше **16:9** (клетки почти квадратные).\n\nИконки рисуются слоновой костью на чёрном — импорт сам сделает чёрный прозрачным.\n\n`;
const iconSheet = (title, keys, descs, prefix, kind) => {
  chunk(keys, 8).forEach((part, i) => {
    const name = `${prefix}-${String(i + 1).padStart(2, '0')}`;
    manifest.sheets.push({ name, kind, cols: 4, rows: 2, aspect: '1:1', cells: part });
    const cells = part.map((k, j) => `${j + 1}. ${descs[k]}`).join('\n');
    am += `### ${name} — ${title}\n\n${part.map((k) => `\`${k}\``).join(' · ')}\n\n\`\`\`text\nCreate ONE image: a grid of 4 columns × 2 rows = 8 separate icons, equal cells, no gutters needed, pure black background everywhere.\n${ICON_STYLE}\nAll icons in one consistent set, same stroke weight.\nCells, left to right, top row first:\n${cells}${part.length < 8 ? `\nCells ${part.length + 1}–8: empty black.` : ''}\n\`\`\`\n\n`;
  });
};
iconSheet('эффекты и цели', Object.keys(ICONS), ICONS, 'icons', 'icons');
am += `## Гербы рас (для круглого значка в углу карты)\n\n`;
iconSheet('гербы рас', Object.keys(RACE_ICON), RACE_ICON, 'races', 'races');
const BG_STYLE = STYLE.replace('for a card game', 'for a card game background').replace('Must read at thumbnail size: one main subject, big and clear, simple uncluttered background.', 'A calm background painting: no characters in the foreground, darker toward the edges, low detail where the game interface sits.');
const BG_LAYOUT = 'Wide landscape scene that fills the whole picture edge to edge, no frame, no border, no vignette bars. Keep everything important in the central third: on a tall phone screen only the middle of the picture is visible, the sides simply continue the scene.';
const BACK_LAYOUT = 'The ornament fills the whole picture edge to edge and is centred; no card corners, no shadow, no table, nothing outside the card.';
am += `## Фоны и рубашка карты\n\nПо одной картинке, каждый промпт полный — копируй целиком. Формат выбирай сам: фоны — **16:9**, рубашка — **3:4**.\nФон на телефоне обрезается по бокам (виден в основном центр), поэтому всё важное в промпте просят держать в середине.\n\n`;
for (const b of BACKGROUNDS) {
  manifest.assets.push({ id: b.id, file: `${b.id}.png`, css: b.css, prop: b.prop, fit: b.fit });
  const layout = b.id === 'card_back' ? BACK_LAYOUT : BG_LAYOUT;
  am += `### \`${b.id}.png\` — ${b.size}\n\n\`\`\`text\n${BG_STYLE}\nScene: ${b.desc}.\n${layout}\n\`\`\`\n\n`;
}
am += `## Портреты героев (по желанию)\n\nПо одному, формат любой (лучше 1:1 или 3:4). Сохраняй как \`hero_<id>.png\`. Пока импорт только складывает их в\n\`public/img/gen/heroes/\` — в игру их ещё нужно подключить.\n\n`;
for (const [id, desc] of HEROES) {
  manifest.heroes.push({ id, file: `hero_${id}.png` });
  am += `- \`hero_${id}.png\`\n  \`\`\`text\n  Head-and-shoulders portrait, centred, plain dark background, ${desc}. ${STYLE}\n  \`\`\`\n`;
}
writeFileSync(join(OUT, 'prompts/assets.md'), am);

let style = `# Общий стиль и язык картинок\n\n## Стиль (вставляется во все промпты)\n\n\`\`\`text\n${STYLE}\n\`\`\`\n\n## Композиция карты (вид «Свиток»)\n\n\`\`\`text\n${COMPOSITION}\n\`\`\`\n\n## Картинка говорит, что делает карта\n\nУ каждого действия свой цвет и свой узнаваемый жест — те же цвета, что у значков в игре.\nГлавное действие карты рисуется крупно, второе — мелко.\n\n| Действие | Цвет | Что видно на картинке |\n|---|---|---|\n`;
const RU = { dmg: 'Урон', coins: 'Монеты', stash: 'Запас', heal: 'Лечение', draw: 'Добор', shield: 'Щит', ward: 'Оберег', curse: 'Порча', hex: 'Сглаз', rot: 'Гниль', thorns: 'Шипы', steal: 'Кража', loot: 'Добыча из лавки', summon: 'Призыв', destroy: 'Сжечь карту', power: 'Сила', grow: 'Рост', echo: 'Эхо', discount: 'Скидка' };
for (const [k, v] of Object.entries(EFFECT_CUE)) style += `| ${RU[k]} | ${v.color} | ${v.cue} |\n`;
style += `\n## Фон по расе\n\n| Раса | Тон фона |\n|---|---|\n${Object.entries(RACE_TINT).map(([k, v]) => `| ${RACES[k]?.name || k} | ${v} |`).join('\n')}\n`;
writeFileSync(join(OUT, 'prompts/00-style.md'), style);

writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
// the gallery page (public/dev/art.html) shows the sheets with what is already imported
writeFileSync(join(ROOT, 'public/dev/art-sheets.json'), JSON.stringify(manifest.sheets.map(({ name, kind, cells }) => ({ name, kind, cells }))));
console.log(`sheets: ${manifest.sheets.filter((s) => s.kind === 'cards').length} card sheets (${cards.length + events.length} cards), ${manifest.sheets.filter((s) => s.kind !== 'cards').length} icon sheets, ${manifest.assets.length} backgrounds, ${manifest.heroes.length} heroes`);
