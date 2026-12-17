'use strict';

/**
 * HTTP-клиент расписания рейдов MetaForge.
 *
 * Native fetch (Node >= 18) + stale-while-revalidate кеш + дедупликация
 * параллельных запросов + ретраи только транзиентных ошибок.
 * Никогда не бросает, если в кеше есть хоть какие-то данные.
 */

const config = require('../config');
const log = require('../utils/logger').child('API');

/**
 * @typedef {import('../types').RaidEvent} RaidEvent
 */

const STALE_MS = config.API_REFRESH_INTERVAL * 60_000;
const RETRY_DELAYS = Object.freeze([250, 750]);
const FETCH_TIMEOUT_MS = 10_000;
const TRANSIENT_HTTP_STATUSES = new Set([408, 425, 500, 502, 503, 504]);
const USER_AGENT = 'ARC-Raiders-TG-Bot/3.0';

/** @type {RaidEvent[]|null} */
let cache = null;
let lastFetch = 0;
/** @type {Promise<RaidEvent[]>|null} */
let inFlight = null;

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Транзиентная ли ошибка (сетевой сбой / таймаут / 5xx) — имеет смысл ретрая.
 * @param {unknown} err
 */
function isTransient(err) {
  if (!err || typeof err !== 'object') return false;
  const e = /** @type {{ name?: string, status?: number }} */ (err);
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return true;
  if (e.name === 'TypeError') return true; // fetch: сеть недоступна
  return typeof e.status === 'number' && TRANSIENT_HTTP_STATUSES.has(e.status);
}

/**
 * Один HTTP-запрос с валидацией формы ответа.
 * @returns {Promise<RaidEvent[]>}
 */
async function requestOnce() {
  const res = await fetch(config.API_URL, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    const err = /** @type {Error & { status?: number }} */ (new Error(`HTTP ${res.status}`));
    err.status = res.status;
    throw err;
  }
  const body = await res.json();
  const data = body?.data;
  if (!Array.isArray(data)) throw new Error('Невалидный ответ API: ожидался массив data.data');
  return data;
}

/**
 * Сетевой запрос с ретраями транзиентных сбоев.
 * @returns {Promise<RaidEvent[]>}
 */
async function doFetch() {
  let lastErr;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    try {
      return await requestOnce();
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_DELAYS.length && isTransient(err)) {
        const delay = RETRY_DELAYS[attempt];
        log.warn(`Попытка ${attempt + 1} провалилась (${/** @type {Error} */ (err).message}), повтор через ${delay}мс`);
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Stale-while-revalidate: свежий кеш отдаётся сразу, фоновый рефетч
 * обновляет его; параллельные вызовы ждут один и тот же запрос.
 * @param {boolean} [force] — игнорировать свежесть кеша
 * @returns {Promise<RaidEvent[]>}
 */
async function fetchEvents(force = false) {
  if (cache && !force && Date.now() - lastFetch < STALE_MS) return cache;
  if (inFlight) {
    // force-вызывающий не ждёт устаревший кеш, а присоединяется к рефетчу.
    return force && cache ? inFlight : (cache ?? inFlight);
  }

  const fetching = doFetch()
    .then((data) => {
      cache = data;
      lastFetch = Date.now();
      log.info(`Получено ${data.length} событий`);
      return data;
    })
    .catch((err) => {
      log.warn(`Ошибка обновления API: ${err?.message ?? err}`);
      if (cache) return cache;
      throw err;
    })
    .finally(() => { inFlight = null; });
  inFlight = fetching;

  // Пока есть хоть что показать — не блокируем вызывающего рефетчем.
  if (cache && !force) {
    fetching.catch(() => {}); // подавляем unhandled rejection
    return cache;
  }
  return fetching;
}

module.exports = { fetchEvents };
