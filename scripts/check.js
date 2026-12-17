'use strict';

/**
 * Минимальный test-harness без внешних зависимостей.
 * Покрывает чистые функции: time, categorize, buckets, richText, caption,
 * telegram/errors, subscribers, jsonFile, конфиг локализаций.
 *
 *   $ npm run check
 */

process.env.BOT_TOKEN = process.env.BOT_TOKEN || 'check-token';
process.env.CHAT_ID   = process.env.CHAT_ID   || '0';
process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'error';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { formatHMSLong } = require('../src/utils/time');
const { bucketizeByStartTime, DEFAULT_TOLERANCE_MS } = require('../src/utils/buckets');
const { readJsonFile, writeJsonFile } = require('../src/utils/jsonFile');
const { categorizeEvents } = require('../src/api/categorize');
const { createRichText, DT_FORMAT } = require('../src/telegram/richText');
const { generateCaption } = require('../src/formatters/caption');
const { classifyTelegramError } = require('../src/telegram/errors');
const { createSubscribersStore } = require('../src/services/subscribers');
const { MAP_COLORS, MAP_NAMES_RU } = require('../src/config/maps');
const { EVENT_NAMES_RU, EVENT_ICONS } = require('../src/config/events');

let passed = 0;
let failed = 0;

/**
 * @param {string} name
 * @param {() => void|Promise<void>} fn
 */
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error(`    ${err && err.message ? err.message : err}`);
  }
}

async function run() {
  console.log('[check] starting…\n');

  // ── time ──────────────────────────────────────────
  await test('formatHMSLong(0) === "00:00"', () => {
    assert.equal(formatHMSLong(0), '00:00');
  });
  await test('formatHMSLong(65000) === "01:05"', () => {
    assert.equal(formatHMSLong(65000), '01:05');
  });
  await test('formatHMSLong(3661000) === "01:01:01"', () => {
    assert.equal(formatHMSLong(3661000), '01:01:01');
  });
  await test('formatHMSLong(NaN) → "00:00" (defensive)', () => {
    assert.equal(formatHMSLong(NaN), '00:00');
  });

  // ── categorize ────────────────────────────────────
  await test('categorizeEvents([]) → пустые current/upcoming', () => {
    const r = categorizeEvents([]);
    assert.deepEqual(r.current, []);
    assert.deepEqual(r.upcoming, []);
  });

  await test('categorizeEvents корректно делит события по now', () => {
    const NOW = 1_000_000_000_000;
    const events = [
      { name: 'A', map: 'Dam',       startTime: NOW - 60_000, endTime: NOW + 60_000 }, // active
      { name: 'B', map: 'Spaceport', startTime: NOW + 5_000,  endTime: NOW + 65_000 }, // upcoming
      { name: 'C', map: 'Dam',       startTime: NOW - 200_000, endTime: NOW - 100_000 }, // past, отбрасывается
    ];
    const r = categorizeEvents(events, NOW);
    assert.equal(r.current.length, 1);
    assert.equal(r.current[0].name, 'A');
    assert.equal(r.current[0].timeLeft, 60_000);
    assert.equal(r.upcoming.length, 1);
    assert.equal(r.upcoming[0].name, 'B');
    assert.equal(r.upcoming[0].timeUntil, 5_000);
  });

  await test('categorizeEvents отбрасывает невалидные записи', () => {
    const NOW = 1_000_000_000_000;
    const events = [
      null,
      { name: 'X' },                                                         // нет времени
      { name: 'Y', map: 'Dam', startTime: 'oops', endTime: NOW + 1000 },     // не число
      { name: 'Z', map: 'Dam', startTime: NOW + 1000, endTime: NOW + 500 },  // end < start
      { name: 'OK', map: 'Dam', startTime: NOW + 1000, endTime: NOW + 5000 },
    ];
    const r = categorizeEvents(/** @type {any} */ (events), NOW);
    assert.equal(r.current.length, 0);
    assert.equal(r.upcoming.length, 1);
    assert.equal(r.upcoming[0].name, 'OK');
  });

  await test('categorizeEvents дедуплицирует одинаковые события', () => {
    const NOW = 1_000_000_000_000;
    const dup = { name: 'ARC Frigate', map: 'Dam', startTime: NOW + 1000, endTime: NOW + 5000 };
    const r = categorizeEvents([dup, { ...dup }, { ...dup, startTime: NOW + 2000 }], NOW);
    assert.equal(r.upcoming.length, 2, 'дубликат name+map+startTime должен быть отброшен');
  });

  // ── buckets ───────────────────────────────────────
  await test('bucketizeByStartTime группирует в пределах допуска', () => {
    const T = 1_000_000_000_000;
    const mk = (dt) => ({ name: 'A', map: 'Dam', startTime: T + dt, endTime: T + dt + 1000, timeUntil: dt });
    const buckets = bucketizeByStartTime([mk(0), mk(DEFAULT_TOLERANCE_MS), mk(DEFAULT_TOLERANCE_MS + 1), mk(10 * 60_000)]);
    assert.equal(buckets.length, 3);
    assert.equal(buckets[0].items.length, 2);
    assert.equal(buckets[0].startTime, T);
    assert.equal(buckets[2].items.length, 1);
  });

  await test('bucketizeByStartTime на пустом входе → []', () => {
    assert.deepEqual(bucketizeByStartTime([]), []);
  });

  // ── jsonFile ──────────────────────────────────────
  await test('jsonFile: roundtrip write → read, ENOENT → fallback', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-json-'));
    const file = path.join(dir, 'state.json');
    try {
      await writeJsonFile(file, { chatId: -100123, messageId: 42 });
      assert.deepEqual(await readJsonFile(file, null), { chatId: -100123, messageId: 42 });
      assert.deepEqual(await readJsonFile(path.join(dir, 'missing.json'), 'fb'), 'fb');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  // ── конфиг локализаций (обновление Frozen Trail 2.0) ──
  await test('карты Riven Tides и Pendola Pass локализованы и раскрашены', () => {
    assert.equal(MAP_NAMES_RU['Riven Tides'], 'Расколотые Приливы');
    assert.equal(MAP_NAMES_RU['Pendola Pass'], 'Перевал Пендола');
    assert.match(MAP_COLORS['Riven Tides'], /^#[0-9A-F]{6}$/i);
    assert.match(MAP_COLORS['Pendola Pass'], /^#[0-9A-F]{6}$/i);
    // каждая карта обязана иметь и имя, и цвет
    for (const map of Object.keys(MAP_NAMES_RU)) {
      assert.ok(MAP_COLORS[map], `нет цвета для ${map}`);
    }
  });

  await test('новые события 2026 локализованы с иконками-fallback', () => {
    const NEW_EVENTS = ['Bird City', 'ARC Frigate', 'Beachcombing', 'Husk Graveyard', 'Hurricane', 'Close Scrutiny', 'Redirection'];
    for (const name of NEW_EVENTS) {
      assert.ok(EVENT_NAMES_RU[name], `нет RU-имени для ${name}`);
      assert.ok(EVENT_ICONS[name], `нет эмодзи-fallback для ${name}`);
    }
    for (const name of Object.keys(EVENT_NAMES_RU)) {
      assert.ok(EVENT_ICONS[name], `нет эмодзи-fallback для ${name}`);
    }
  });

  // ── richText ──────────────────────────────────────
  await test('richText: offsets в UTF-16 code units (эмодзи = 2 юнита)', () => {
    const rt = createRichText();
    rt.text('📍 ').bold('Дамба'); // 📍 — суррогатная пара, offset должен быть 3
    const { text, entities } = rt.build();
    assert.equal(entities.length, 1);
    assert.equal(entities[0].type, 'bold');
    assert.equal(entities[0].offset, 3);
    assert.equal(entities[0].length, 5);
    assert.equal(text.slice(3, 8), 'Дамба');
  });

  await test('richText: date_time entity несёт unix_time (секунды) и формат', () => {
    const rt = createRichText();
    const ms = 1_781_000_000_123;
    rt.text('старт ').dateTime('19:05 МСК', ms, DT_FORMAT.TIME);
    const { text, entities } = rt.build();
    const dt = entities.find((e) => e.type === 'date_time');
    assert.ok(dt, 'нет date_time entity');
    assert.equal(dt.unix_time, Math.floor(ms / 1000));
    assert.equal(dt.date_time_format, 't');
    assert.equal(text.slice(dt.offset, dt.offset + dt.length), '19:05 МСК');
  });

  await test('richText: пустая строка не создаёт entity', () => {
    const { entities } = createRichText().bold('').text('x').build();
    assert.equal(entities.length, 0);
  });

  // ── caption ───────────────────────────────────────
  await test('generateCaption возвращает {text, entities} с "ARC RAIDERS"', () => {
    const out = generateCaption([], [], { now: Date.UTC(2026, 0, 1) });
    assert.equal(typeof out.text, 'string');
    assert.ok(Array.isArray(out.entities));
    assert.match(out.text, /ARC RAIDERS/);
  });

  await test('generateCaption без активных содержит "Нет активных рейдов"', () => {
    const out = generateCaption([], [], { now: Date.UTC(2026, 0, 1) });
    assert.match(out.text, /Нет активных рейдов/);
  });

  await test('generateCaption: все entities укладываются в текст, есть date_time', () => {
    const NOW = Date.UTC(2026, 3, 24, 5, 37, 30);
    const current = [{ name: 'Night Raid', map: 'Dam', startTime: NOW - 60_000, endTime: NOW + 90_000, timeLeft: 90_000 }];
    const upcoming = [{ name: 'Matriarch', map: 'Spaceport', startTime: NOW + 600_000, endTime: NOW + 1_200_000, timeUntil: 600_000 }];
    const { text, entities } = generateCaption(current, upcoming, { now: NOW });
    for (const e of entities) {
      assert.ok(e.offset >= 0 && e.offset + e.length <= text.length, `entity ${e.type} вне текста`);
    }
    const dts = entities.filter((e) => e.type === 'date_time');
    assert.ok(dts.length >= 3, `ожидалось >=3 date_time, получено ${dts.length}`); // конец активного, старт бакета, «обновлено»
    assert.ok(text.length <= 1024, 'подпись длиннее лимита Telegram');
  });

  // ── telegram/errors ───────────────────────────────
  await test('classifyTelegramError "message is not modified" → not_modified', () => {
    const cls = classifyTelegramError({ description: 'Bad Request: message is not modified', code: 400 });
    assert.equal(cls.kind, 'not_modified');
  });

  await test('classifyTelegramError 429 + retry_after → flood_wait', () => {
    const cls = classifyTelegramError({
      code: 429,
      description: 'Too Many Requests: flood control exceeded',
      parameters: { retry_after: 7 },
    });
    assert.equal(cls.kind, 'flood_wait');
    assert.equal(cls.retryAfter, 7);
  });

  await test('classifyTelegramError ECONNRESET → network', () => {
    const cls = classifyTelegramError({ code: 'ECONNRESET', message: 'reset' });
    assert.equal(cls.kind, 'network');
  });

  await test('classifyTelegramError migrate_to_chat_id → migrate', () => {
    const cls = classifyTelegramError({
      code: 400,
      description: 'Bad Request: group chat was upgraded to a supergroup chat',
      parameters: { migrate_to_chat_id: -100987 },
    });
    assert.equal(cls.kind, 'migrate');
    assert.equal(cls.migrateToChatId, -100987);
  });

  // ── subscribers ───────────────────────────────────
  await test('subscribers: roundtrip set → flush → повторная загрузка', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-check-'));
    const file = path.join(dir, 'subscribers.json');
    try {
      const store = createSubscribersStore(file);
      await store.init();
      store.set(42, { leadMs: 600_000, addedAt: 123 });
      store.set(43, { leadMs: 300_000, addedAt: 124 });
      store.remove(43);
      await store.flush();

      const reloaded = createSubscribersStore(file);
      await reloaded.init();
      assert.equal(reloaded.size, 1);
      assert.deepEqual(reloaded.get(42), { leadMs: 600_000, addedAt: 123 });
      assert.equal(reloaded.get(43), undefined);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  console.log(`\n[check] ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error('[check] fatal:', err);
  process.exit(1);
});
