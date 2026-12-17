'use strict';

/**
 * Сервис иконок событий.
 *
 * MetaForge отдаёт для каждого события webp-бейдж (static.metaforge.app).
 * Рендер использует их вместо эмодзи: иконки скачиваются один раз,
 * нормализуются в PNG 128px (sharp) и складываются на диск; в памяти
 * держатся декодированные Image для canvas.
 *
 * Отказоустойчивость: любая ошибка сети/декодирования не ломает рендер —
 * секции получают undefined и откатываются на эмодзи из EVENT_ICONS.
 * Неудачная загрузка ретраится не чаще, чем раз в RETRY_BACKOFF_MS.
 *
 * @typedef {import('../types').RaidEvent} RaidEvent
 */

const { createHash } = require('node:crypto');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { loadImage } = require('@napi-rs/canvas');
const sharp = require('sharp');
const log = require('../utils/logger').child('Icons');

/** Целевой размер нормализованного PNG-бейджа. */
const ICON_SIZE_PX = 128;
/** Файл кеша старше этого срока ревалидируется повторным скачиванием. */
const REVALIDATE_AFTER_MS = 7 * 24 * 60 * 60_000;
/** Минимальная пауза между ретраями упавшей загрузки. */
const RETRY_BACKOFF_MS = 5 * 60_000;
const FETCH_TIMEOUT_MS = 10_000;

/**
 * Стабильное имя файла кеша из URL: basename + короткий хвост-хеш URL,
 * чтобы смена контента по тому же имени не путалась со старым файлом.
 * @param {string} url
 */
function cacheFileName(url) {
  const base = path.basename(new URL(url).pathname).replace(/\.[a-z0-9]+$/i, '') || 'icon';
  const tail = createHash('md5').update(url).digest('hex').slice(0, 8);
  return `${base}.${tail}.png`;
}

/**
 * @param {string} dir — каталог дискового кеша (DATA_DIR/icons)
 */
function createIconService(dir) {
  /**
   * @typedef {Object} IconEntry
   * @property {string}                          url
   * @property {import('@napi-rs/canvas').Image|null} image  — null после неудачной загрузки
   * @property {number}                          failUntil — epoch ms, до которого ретраи запрещены
   */
  /** @type {Map<string, IconEntry>} */
  const entries = new Map();
  /** @type {Set<string>} — url загрузок in flight (дедуп параллельных prepare) */
  const inFlight = new Set();

  let dirReady = null;
  const ensureDir = () => {
    if (!dirReady) {
      dirReady = fsp.mkdir(dir, { recursive: true }).catch((err) => {
        dirReady = null; // не мемоизируем отказ: следующий prepare ретраит
        throw err;
      });
    }
    return dirReady;
  };

  /**
   * Скачивает webp, нормализует в PNG и кладёт в кеш атомарно.
   * @param {string} url
   * @param {string} file
   */
  async function download(url, file) {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = Buffer.from(await res.arrayBuffer());
    if (raw.length === 0) throw new Error('пустой ответ');
    const png = await sharp(raw)
      .resize(ICON_SIZE_PX, ICON_SIZE_PX, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const tmp = `${file}.tmp`;
    await fsp.writeFile(tmp, png);
    await fsp.rename(tmp, file);
  }

  /**
   * Загружает иконку события: диск-кеш → сеть → декодирование.
   * @param {string} name
   * @param {string} url
   */
  async function load(name, url) {
    const file = path.join(dir, cacheFileName(url));
    try {
      await ensureDir();
      let stat = await fsp.stat(file).catch(() => null);
      const isStale = !stat || Date.now() - stat.mtimeMs > REVALIDATE_AFTER_MS;
      if (isStale) {
        try {
          await download(url, file);
          stat = await fsp.stat(file);
        } catch (err) {
          // Сеть лежит, но устаревшая копия на диске есть — лучше она, чем эмодзи.
          if (!stat) throw err;
          log.warn(`Иконка «${name}»: не удалось обновить (${/** @type {Error} */ (err).message}), использую кеш`);
        }
      }
      const image = await loadImage(await fsp.readFile(file));
      entries.set(name, { url, image, failUntil: 0 });
    } catch (err) {
      entries.set(name, { url, image: null, failUntil: Date.now() + RETRY_BACKOFF_MS });
      log.warn(`Иконка «${name}» недоступна (${/** @type {Error} */ (err).message}) — эмодзи-fallback`);
    }
  }

  /**
   * Готовит иконки для набора событий. Дешёвая операция после первого
   * прохода: всё закешировано — мгновенный выход.
   * @param {RaidEvent[]} events
   */
  async function prepare(events) {
    if (!Array.isArray(events)) return;
    /** @type {Promise<void>[]} */
    const jobs = [];
    for (const e of events) {
      if (!e || typeof e.icon !== 'string' || !e.icon.startsWith('http')) continue;
      const existing = entries.get(e.name);
      if (existing) {
        // URL изменился (новый сезон) — перезаливаем; недавняя ошибка — ждём бэкофф.
        if (existing.url === e.url && !(existing.image === null && Date.now() >= existing.failUntil)) continue;
      }
      const key = `${e.name}|${e.icon}`;
      if (inFlight.has(key)) continue;
      inFlight.add(key);
      jobs.push(load(e.name, e.icon).finally(() => inFlight.delete(key)));
    }
    if (jobs.length > 0) await Promise.all(jobs);
  }

  /**
   * Декодированная иконка события или undefined (секция откатится на эмодзи).
   * @param {string} name
   */
  function get(name) {
    return entries.get(name)?.image ?? undefined;
  }

  return { prepare, get };
}

module.exports = { createIconService };
