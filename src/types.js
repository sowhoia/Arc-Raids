'use strict';

/**
 * Централизованные JSDoc typedef'ы для всего проекта.
 * Файл не экспортирует ничего runtime — только источник типов.
 *
 * Использование:
 *   /** @typedef {import('../types').RaidEvent} RaidEvent *\/
 */

/**
 * Сырой объект события, возвращаемый MetaForge API.
 * @typedef {Object} RaidEvent
 * @property {string} name           — внутренний ключ события (Night Raid и т.п.)
 * @property {string} map            — внутренний ключ карты (Dam, Spaceport...)
 * @property {number} startTime      — epoch ms начала
 * @property {number} endTime        — epoch ms конца
 * @property {string} [icon]         — URL webp-иконки события (static.metaforge.app)
 */

/**
 * Событие, признанное активным «прямо сейчас».
 * @typedef {RaidEvent & { timeLeft: number }} ActiveEvent
 */

/**
 * Событие, ожидаемое в будущем.
 * @typedef {RaidEvent & { timeUntil: number }} UpcomingEvent
 */

/**
 * Результат сортировки событий относительно текущего момента.
 * @typedef {Object} CategorizedEvents
 * @property {ActiveEvent[]}   current
 * @property {UpcomingEvent[]} upcoming
 */

/**
 * Единый «момент времени», прокидываемый сверху вниз через рендер,
 * чтобы все таймеры на одной картинке были когерентны.
 * @typedef {{ now: number }} RenderContext
 */

/**
 * Классификация ошибки Telegram Bot API.
 * @typedef {'not_modified'|'not_found'|'rate_limit'|'flood_wait'|'forbidden'|'bad_request'|'migrate'|'network'|'unknown'} TelegramErrorKind
 *
 * @typedef {Object} ClassifiedTelegramError
 * @property {TelegramErrorKind} kind
 * @property {string}            message
 * @property {number}            [code]
 * @property {number}            [retryAfter]       — секунды (для flood_wait/rate_limit)
 * @property {number}            [migrateToChatId]  — новый chat_id (для migrate)
 */

/**
 * Одна entity Telegram-разметки (подмножество MessageEntity, которое отправляет бот).
 * @typedef {Object} RichEntity
 * @property {string} type              — bold / italic / code / date_time / …
 * @property {number} offset            — смещение в UTF-16 code units
 * @property {number} length            — длина в UTF-16 code units
 * @property {number} [unix_time]       — для date_time: момент времени, epoch seconds
 * @property {string} [date_time_format] — для date_time: r|w?[dD]?[tT]?
 */

/**
 * Готовый rich-текст: текст + entities (отправляется без parse_mode).
 * @typedef {Object} RichText
 * @property {string}       text
 * @property {RichEntity[]} entities
 */

/**
 * Подписчик на напоминания о рейдах (личные сообщения).
 * @typedef {Object} Subscriber
 * @property {number} leadMs   — за сколько миллисекунд до старта напоминать
 * @property {number} addedAt  — epoch ms создания/обновления подписки
 */

module.exports = {};
