'use strict';

const config = require('../config');
const { classifyTelegramError } = require('../telegram/errors');
const { createRichText, DT_FORMAT } = require('../telegram/richText');
const { formatHMS, formatHHMM_MSK } = require('../utils/time');
const log = require('../utils/logger').child('Notifier');

/**
 * @typedef {import('telegraf').Telegram} Telegram
 * @typedef {import('../types').UpcomingEvent} UpcomingEvent
 * @typedef {ReturnType<import('./subscribers').createSubscribersStore>} SubscribersStore
 */

/**
 * message_effect_id — эффект при доставке (только личные чаты, Bot API 7.4).
 * Идентификаторы фиксированы на стороне Telegram.
 */
const EFFECT_FIRE = '5104841245755180586';

/** Пауза между личными сообщениями, чтобы не упереться в глобальный лимит. */
const SEND_GAP_MS = 60;

/** Отправленные напоминания старше этого срока вычищаются из dedupe-набора. */
const SENT_TTL_MS = 2 * 60 * 60_000;

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @param {string} key */
const eventName = (key) => config.EVENT_NAMES_RU[key] || key;
/** @param {string} key */
const mapName = (key) => config.MAP_NAMES_RU[key] || key;
/** @param {string} key */
const eventIcon = (key) => config.EVENT_ICONS[key] || '⚔️';

/**
 * Личное напоминание: «рейд начнётся через N мин».
 * Время старта — date_time entity в локальном часовом поясе получателя.
 * @param {UpcomingEvent} e
 * @param {number} now
 */
function buildReminder(e, now) {
  const until = Math.max(0, e.startTime - now);
  const rt = createRichText();
  rt.bold('🔔 Скоро рейд').nl(2);
  rt.text(`${eventIcon(e.name)} `).bold(eventName(e.name)).nl();
  rt.text(`📍 ${mapName(e.map)}`).nl(2);
  rt.text('Старт ');
  rt.dateTime(`в ${formatHHMM_MSK(e.startTime)} МСК`, e.startTime, DT_FORMAT.RELATIVE);
  rt.text(' (').code(formatHMS(until)).text(')');
  return rt.build();
}

/**
 * Сервис напоминаний: на каждом тике сверяет предстоящие события
 * с подписками и рассылает личные сообщения за leadMs до старта.
 *
 * @param {Telegram} tg
 * @param {SubscribersStore} store
 */
function createNotifier(tg, store) {
  /** @type {Map<string, number>} — ключ напоминания → startTime (для очистки) */
  const sent = new Map();
  let draining = false;
  /** @type {Array<{ userId: number, event: UpcomingEvent, now: number }>} */
  const queue = [];

  /** @param {number} now */
  function prune(now) {
    for (const [key, startTime] of sent) {
      if (startTime < now - SENT_TTL_MS) sent.delete(key);
    }
  }

  /**
   * Неблокирующая проверка: собирает свежие напоминания в очередь
   * и запускает фоновую рассылку.
   * @param {UpcomingEvent[]} upcoming
   * @param {number} now
   */
  function check(upcoming, now) {
    if (store.size === 0 || upcoming.length === 0) return;
    prune(now);

    for (const [userId, sub] of store.entries()) {
      for (const e of upcoming) {
        const until = e.startTime - now;
        if (until <= 0 || until > sub.leadMs) continue;
        const key = `${userId}:${e.name}:${e.map}:${e.startTime}`;
        if (sent.has(key)) continue;
        sent.set(key, e.startTime);
        queue.push({ userId, event: e, now });
      }
    }

    if (queue.length > 0 && !draining) {
      draining = true;
      drain().catch((err) => log.error('Ошибка рассылки:', err)).finally(() => { draining = false; });
    }
  }

  async function drain() {
    while (queue.length > 0) {
      const item = /** @type {NonNullable<typeof queue[0]>} */ (queue.shift());
      await sendReminder(item.userId, item.event, item.now);
      if (queue.length > 0) await sleep(SEND_GAP_MS);
    }
  }

  /**
   * @param {number} userId
   * @param {UpcomingEvent} e
   * @param {number} now
   */
  async function sendReminder(userId, e, now) {
    const { text, entities } = buildReminder(e, now);
    const base = { entities, link_preview_options: { is_disabled: true } };
    try {
      await tg.sendMessage(userId, text, { ...base, message_effect_id: EFFECT_FIRE });
      log.debug(`Напоминание → ${userId}: ${e.name}`);
    } catch (err) {
      const cls = classifyTelegramError(err);
      if (cls.kind === 'forbidden') {
        // Пользователь заблокировал бота — снимаем подписку.
        store.remove(userId);
        log.info(`Пользователь ${userId} недоступен (${cls.message}) — отписан`);
        return;
      }
      if (cls.kind === 'bad_request') {
        // На случай изменения набора эффектов — повторяем без эффекта.
        try {
          await tg.sendMessage(userId, text, base);
          return;
        } catch { /* отчитаемся ниже общим логом */ }
      }
      log.warn(`Не доставлено ${userId} (${cls.kind}): ${cls.message}`);
    }
  }

  return { check };
}

module.exports = { createNotifier };
