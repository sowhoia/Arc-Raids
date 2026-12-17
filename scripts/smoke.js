'use strict';

/**
 * Smoke-тест форматтера подписи.
 * Использует синтетические данные, не выполняет сетевые запросы и не рендерит изображение.
 */

process.env.BOT_TOKEN = process.env.BOT_TOKEN || 'smoke-token';
process.env.CHAT_ID = process.env.CHAT_ID || '0';
process.env.LOG_LEVEL = 'warn';

const { generateCaption } = require('../src/formatters/caption');

const NOW = Date.UTC(2026, 3, 24, 5, 37, 30);

const ACTIVE = [
  { name: 'Night Raid',            map: 'Dam',          startTime: NOW - 2 * 60 * 60 * 1000, endTime: NOW + 1 * 3_600_000 + 23 * 60_000 },
  { name: 'Electromagnetic Storm', map: 'Spaceport',    startTime: NOW - 30 * 60_000,        endTime: NOW + 4 * 60_000 + 21 * 1000 },
];

const UPCOMING = [
  { name: 'Lush Blooms',        map: 'Stella Montis', startTime: NOW + 12 * 60_000 + 30_000, endTime: NOW + 60 * 60_000 },
  { name: 'Matriarch',          map: 'Dam',           startTime: NOW + 12 * 60_000 + 30_000, endTime: NOW + 60 * 60_000 },
  { name: 'Harvester',          map: 'Blue Gate',     startTime: NOW + 1 * 3_600_000 + 45 * 60_000, endTime: NOW + 3 * 3_600_000 },
  { name: 'Prospecting Probes', map: 'Buried City',   startTime: NOW + 2 * 3_600_000 + 10 * 60_000, endTime: NOW + 4 * 3_600_000 },
  { name: 'Hidden Bunker',      map: 'Spaceport',     startTime: NOW + 2 * 3_600_000 + 10 * 60_000, endTime: NOW + 4 * 3_600_000 },
  { name: 'Locked Gate',        map: 'Dam',           startTime: NOW + 5 * 3_600_000,               endTime: NOW + 7 * 3_600_000 },
  { name: 'Launch Tower Loot',  map: 'Buried City',   startTime: NOW + 9 * 3_600_000,               endTime: NOW + 11 * 3_600_000 }, // должен быть отброшен (cap = 6)
];

function withTimeLeft(arr) {
  return arr.map((e) => ({ ...e, timeLeft: e.endTime - NOW }));
}
function withTimeUntil(arr) {
  return arr.map((e) => ({ ...e, timeUntil: e.startTime - NOW }));
}

function divider(title) {
  console.log('\n' + '═'.repeat(60));
  console.log('  ' + title);
  console.log('═'.repeat(60));
}

/**
 * Печатает текст подписи и сводку по entities
 * (сами entities Telegram применяет на своей стороне).
 * @param {import('../src/types').RichText} rich
 */
function dump(rich) {
  console.log(rich.text);
  const byType = rich.entities.reduce((acc, e) => {
    acc[e.type] = (acc[e.type] ?? 0) + 1;
    return acc;
  }, /** @type {Record<string, number>} */ ({}));
  const summary = Object.entries(byType).map(([t, n]) => `${t}×${n}`).join(', ');
  console.log(`\n— entities: ${rich.entities.length} (${summary}) · длина: ${rich.text.length}/1024`);
}

divider('CASE 1 — 2 активных, 6 предстоящих в 3 бакетах');
dump(generateCaption(withTimeLeft(ACTIVE), withTimeUntil(UPCOMING), { now: NOW }));

divider('CASE 2 — 0 активных, есть предстоящие');
dump(generateCaption([], withTimeUntil(UPCOMING), { now: NOW }));

divider('CASE 3 — нет ни активных, ни предстоящих');
dump(generateCaption([], [], { now: NOW }));

console.log('\n[smoke] OK');
process.exit(0);
