'use strict';

/**
 * Smoke-рендер bento-изображений: 4 сценария → PNG в корне репозитория.
 * Не требует токенов и сети — генерирует синтетические события.
 */

process.env.BOT_TOKEN = process.env.BOT_TOKEN || 'smoke-token';
process.env.CHAT_ID = process.env.CHAT_ID || '0';
process.env.LOG_LEVEL = 'warn';

const fs = require('fs');
const path = require('path');
const { generateRaidImage } = require('../src/render/image');

const NOW = Date.UTC(2026, 3, 24, 5, 37, 30);

/** Создаёт активное событие. */
function active(name, map, startMinAgo, endMinAhead) {
  return {
    name, map,
    startTime: NOW - startMinAgo * 60_000,
    endTime: NOW + endMinAhead * 60_000,
  };
}
/** Создаёт предстоящее событие. */
function up(name, map, inMin) {
  return {
    name, map,
    startTime: NOW + inMin * 60_000,
    endTime: NOW + (inMin + 60) * 60_000,
  };
}

const SCENARIOS = [
  {
    file: 'test_render_1_active.png',
    current: [active('Night Raid', 'Dam', 120, 83)],
    upcoming: [
      up('Lush Blooms', 'Stella Montis', 12),
      up('Matriarch', 'Dam', 12),
      up('Harvester', 'Blue Gate', 105),
      up('Hidden Bunker', 'Spaceport', 105),
    ],
  },
  {
    file: 'test_render_4_active.png',
    current: [
      active('Night Raid', 'Dam', 120, 83),
      active('Electromagnetic Storm', 'Spaceport', 30, 4),
      active('Matriarch', 'Stella Montis', 10, 47),
      active('Harvester', 'Blue Gate', 70, 30),
    ],
    upcoming: [
      up('Lush Blooms', 'Stella Montis', 8),
      up('Hidden Bunker', 'Spaceport', 8),
      up('Locked Gate', 'Dam', 75),
      up('Prospecting Probes', 'Buried City', 75),
      up('Launch Tower Loot', 'Buried City', 75),
      up('Night Raid', 'Spaceport', 180),
      up('Matriarch', 'Dam', 180),
      up('Electromagnetic Storm', 'Blue Gate', 240),
    ],
  },
  {
    file: 'test_render_only_upcoming.png',
    current: [],
    upcoming: [
      up('Lush Blooms', 'Stella Montis', 5),
      up('Matriarch', 'Dam', 5),
      up('Harvester', 'Blue Gate', 70),
      up('Hidden Bunker', 'Spaceport', 130),
      up('Locked Gate', 'Dam', 130),
      up('Prospecting Probes', 'Buried City', 250),
    ],
  },
  {
    file: 'test_render_full.png',
    current: [
      active('Night Raid', 'Dam', 120, 83),
      active('Electromagnetic Storm', 'Spaceport', 30, 4),
      active('Matriarch', 'Stella Montis', 10, 47),
      active('Harvester', 'Blue Gate', 70, 30),
      active('Lush Blooms', 'Buried City', 5, 55),
    ],
    upcoming: [
      up('Hidden Bunker', 'Spaceport', 6),
      up('Locked Gate', 'Dam', 6),
      up('Prospecting Probes', 'Buried City', 60),
      up('Launch Tower Loot', 'Buried City', 60),
      up('Night Raid', 'Spaceport', 60),
      up('Matriarch', 'Dam', 60),
      up('Electromagnetic Storm', 'Blue Gate', 180),
      up('Lush Blooms', 'Stella Montis', 180),
      up('Harvester', 'Dam', 180),
      up('Hidden Bunker', 'Buried City', 320),
      up('Locked Gate', 'Spaceport', 320),
      up('Prospecting Probes', 'Stella Montis', 320),
    ],
  },
  {
    // Контент Frozen Trail 2.0 (октябрь 2026): новые карты и события.
    file: 'test_render_frozen_trail.png',
    current: [
      active('ARC Frigate', 'Pendola Pass', 25, 95),
      active('Husk Graveyard', 'Riven Tides', 40, 3),
      active('Redirection', 'Spaceport', 10, 110),
    ],
    upcoming: [
      up('Bird City', 'Buried City', 7),
      up('Beachcombing', 'Riven Tides', 7),
      up('Close Scrutiny', 'Pendola Pass', 7),
      up('Hurricane', 'Dam', 65),
      up('ARC Frigate', 'Stella Montis', 65),
      up('Night Raid', 'Pendola Pass', 65),
      up('Husk Graveyard', 'Spaceport', 200),
      up('Matriarch', 'Riven Tides', 200),
    ],
  },
];

(async () => {
  console.log(`[smoke-image] Рендер ${SCENARIOS.length} сценариев…`);
  for (const sc of SCENARIOS) {
    const t0 = Date.now();
    const buf = await generateRaidImage(sc.current, sc.upcoming, { now: NOW });
    const out = path.join(process.cwd(), sc.file);
    fs.writeFileSync(out, buf);
    const kb = (buf.length / 1024).toFixed(1);
    console.log(`  ✓ ${sc.file.padEnd(34)} ${kb.padStart(7)} KB · ${Date.now() - t0}ms`);
  }
  console.log('[smoke-image] OK');
})().catch((err) => {
  console.error('[smoke-image] FAIL:', err);
  process.exit(1);
});
