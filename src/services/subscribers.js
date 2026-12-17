'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const log = require('../utils/logger').child('Subscribers');

/**
 * @typedef {import('../types').Subscriber} Subscriber
 */

const SAVE_DEBOUNCE_MS = 500;

/**
 * Персистентное хранилище подписчиков на напоминания.
 * JSON-файл, атомарная запись (tmp + rename), дебаунс сохранений.
 *
 * @param {string} filePath — путь к subscribers.json
 */
function createSubscribersStore(filePath) {
  /** @type {Map<number, Subscriber>} */
  const map = new Map();
  /** @type {NodeJS.Timeout|null} */
  let saveTimer = null;
  /** @type {Promise<void>} */
  let lastWrite = Promise.resolve();

  async function init() {
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    if (!fs.existsSync(filePath)) {
      log.info('Файл подписчиков не найден — начинаем с пустого списка');
      return;
    }
    try {
      const raw = JSON.parse(await fsp.readFile(filePath, 'utf8'));
      for (const [id, sub] of Object.entries(raw)) {
        const userId = Number(id);
        if (!Number.isFinite(userId) || !sub || typeof sub.leadMs !== 'number') continue;
        map.set(userId, { leadMs: sub.leadMs, addedAt: sub.addedAt ?? Date.now() });
      }
      log.info(`Загружено подписчиков: ${map.size}`);
    } catch (err) {
      log.error(`Не удалось прочитать ${filePath}: ${/** @type {Error} */ (err).message}`);
    }
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      lastWrite = writeNow().catch((e) => log.error('Ошибка сохранения:', e));
    }, SAVE_DEBOUNCE_MS);
    saveTimer.unref?.();
  }

  async function writeNow() {
    /** @type {Record<string, Subscriber>} */
    const obj = {};
    for (const [id, sub] of map) obj[id] = sub;
    const tmp = `${filePath}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(obj, null, 2), 'utf8');
    await fsp.rename(tmp, filePath);
  }

  /** Дожидается завершения отложенной записи (для shutdown). */
  async function flush() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      lastWrite = writeNow().catch((e) => log.error('Ошибка сохранения:', e));
    }
    await lastWrite;
  }

  return {
    init,
    flush,
    /** @param {number} userId */
    get: (userId) => map.get(userId),
    /** @param {number} userId @param {Subscriber} sub */
    set(userId, sub) {
      map.set(userId, sub);
      scheduleSave();
    },
    /** @param {number} userId */
    remove(userId) {
      const existed = map.delete(userId);
      if (existed) scheduleSave();
      return existed;
    },
    /** @returns {IterableIterator<[number, Subscriber]>} */
    entries: () => map.entries(),
    get size() { return map.size; },
  };
}

module.exports = { createSubscribersStore };
