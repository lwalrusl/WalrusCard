import { parseArgs } from 'node:util';
import { pool, q } from '../server/db.js';
import { summarizeBalance } from '../server/balance.js';

const MODES = ['all', 'pvp', 'mixed', 'bots'];
const CONTROLS = ['human', 'assisted', 'bot', 'all'];
const SMALL_SAMPLE = 20;

async function* savedMatches(since, until) {
  let after = 0;
  for (;;) {
    const { rows } = await q(`SELECT id, balance FROM games
      WHERE balance IS NOT NULL AND id > $1 AND ended_at < $3::timestamptz
        AND ($2::timestamptz IS NULL OR ended_at >= $2::timestamptz)
      ORDER BY id LIMIT 250`, [after, since, until]);
    if (!rows.length) return;
    for (const row of rows) yield row.balance;
    after = rows.at(-1).id;
  }
}

const percent = (rate) => rate === null ? '—' : `${(rate * 100).toFixed(1)}%`;
const decimal = (n) => n === null ? '—' : n.toFixed(1);
const sampleRate = (rate, n) => n > 0 && n < SMALL_SAMPLE ? `${percent(rate)} *` : percent(rate);
const byWinRate = (games, rate) => (a, b) => Number(b[games] >= SMALL_SAMPLE) - Number(a[games] >= SMALL_SAMPLE)
  || b[rate] - a[rate] || b[games] - a[games];

function printReport(report, limit) {
  console.log(`Партий ${report.matches}, результатов игроков ${report.playerGames}, общий винрейт ${percent(report.winRate)}.`);
  if (!report.matches) { console.log('Завершённых партий со статистикой под этот фильтр пока нет.'); return; }
  console.log(`* Меньше ${SMALL_SAMPLE} результатов в выборке. Достаточные выборки показаны первыми.`);

  console.log('\nПокупки карт');
  console.table([...report.cards].filter((c) => c.bought || c.offered)
    .sort((a, b) => b.bought - a.bought || b.offered - a.offered).slice(0, limit).map((c) => ({
      'Карта': c.name, 'Покупок': c.bought, 'В продаже': c.offered || '—', 'По карману': c.affordable || (c.offered ? 0 : '—'),
      'Покупают': sampleRate(c.buyRate, c.affordable), 'Средняя цена': decimal(c.averagePrice), 'Средний раунд': decimal(c.averagePurchaseRound),
    })));

  console.log('\nКарты и победы');
  console.table([...report.cards].filter((c) => c.deckGames || c.playedGames || c.buyerGames)
    .sort(byWinRate('deckGames', 'deckWinRate')).slice(0, limit).map((c) => ({
      'Карта': c.name, 'В колоде на финише': c.deckGames, 'Побед с картой': c.deckWins, 'Винрейт с картой': sampleRate(c.deckWinRate, c.deckGames),
      'Партий с розыгрышем': c.playedGames, 'Винрейт при розыгрыше': sampleRate(c.playedWinRate, c.playedGames),
      'Партий с покупкой': c.buyerGames, 'Винрейт при покупке': sampleRate(c.buyerWinRate, c.buyerGames),
    })));

  console.log('\nГерои и победы');
  console.table([...report.heroes].sort(byWinRate('games', 'winRate')).map((h) => ({
    'Герой': h.name, 'Партий': h.games, 'Побед': h.wins, 'Винрейт': sampleRate(h.winRate, h.games),
  })));
}

try {
  const { values } = parseArgs({ options: {
    mode: { type: 'string', default: 'all' }, players: { type: 'string', default: 'human' },
    seats: { type: 'string' }, since: { type: 'string' }, limit: { type: 'string', default: '20' },
    json: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log(`node tools/balance.js [--mode all|pvp|mixed|bots] [--players human|assisted|bot|all]
  [--seats 2–5] [--since YYYY-MM-DD] [--limit N] [--json]

По умолчанию учитываются результаты людей, чьи действия полностью сделаны вручную.
Дата начала включается с полуночи UTC. JSON содержит все карты и героев без лимита.`);
  } else {
    const { mode, players: control } = values;
    const seatCount = values.seats === undefined ? undefined : Number(values.seats);
    const limit = Number(values.limit);
    const since = values.since === undefined ? null : new Date(`${values.since}T00:00:00Z`);
    if (!MODES.includes(mode)) throw new Error(`--mode принимает ${MODES.join(', ')}`);
    if (!CONTROLS.includes(control)) throw new Error(`--players принимает ${CONTROLS.join(', ')}`);
    if (seatCount !== undefined && (!Number.isInteger(seatCount) || seatCount < 2 || seatCount > 5)) throw new Error('--seats принимает целое число от 2 до 5');
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('--limit принимает положительное целое число');
    if (since && (!Number.isFinite(since.getTime()) || since.toISOString().slice(0, 10) !== values.since)) throw new Error('--since принимает дату в формате YYYY-MM-DD');

    const filters = { mode, control, ...(seatCount ? { seatCount } : {}), ...(values.since ? { since: values.since } : {}) };
    const report = await summarizeBalance(savedMatches(since, new Date()), filters);
    if (values.json) console.log(JSON.stringify({ filters, ...report }, null, 2));
    else printReport(report, limit);
  }
} catch (error) {
  console.error(`Отчёт не сформирован. ${error.message || error.code || error}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
