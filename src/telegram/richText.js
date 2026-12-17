'use strict';

/**
 * Билдер rich-текста для Telegram Bot API: собирает пару { text, entities }
 * с корректными UTF-16 offset/length (строки JS уже в UTF-16, поэтому
 * `String.prototype.length` даёт ровно то, что ожидает Telegram).
 *
 * Зачем не parse_mode: типы `date_time`, `custom_emoji`, `spoiler` и др.
 * невыразимы в HTML/Markdown — их можно передать только явным массивом
 * entities. Поэтому подпись собирается программно.
 *
 * Ключевая фишка — `date_time` entity (Bot API 9.5): клиент заменяет
 * подложенный текст датой/временем в ЛОКАЛЬНОМ часовом поясе зрителя.
 * Формат: `r|w?[dD]?[tT]?` — r: относительное время («через 5 мин»),
 * w: день недели, d/D: короткая/длинная дата, t/T: короткое/длинное время.
 * Пустой формат — текст показывается как есть (наш fallback для
 * старых клиентов).
 *
 * @typedef {import('../types').RichText} RichText
 */

/** Форматы date_time entity. */
const DT_FORMAT = Object.freeze({
  RELATIVE: 'r',
  TIME: 't',
  TIME_LONG: 'T',
  DATE: 'd',
  DATE_LONG: 'D',
  WEEKDAY_TIME: 'wt',
});

function createRichText() {
  /** @type {string[]} */
  const parts = [];
  /** @type {import('../types').RichEntity[]} */
  const entities = [];
  let length = 0; // текущая длина в UTF-16 code units

  /** @param {string} s */
  const push = (s) => {
    parts.push(s);
    length += s.length;
  };

  /**
   * @param {string} type
   * @param {string} s
   * @param {Record<string, unknown>} [extra]
   */
  const pushEntity = (type, s, extra) => {
    if (!s) return api;
    entities.push({ type, offset: length, length: s.length, ...extra });
    push(s);
    return api;
  };

  const api = {
    /** Обычный текст без разметки. @param {string} s */
    text(s) { push(String(s)); return api; },
    /** @param {string} s */
    bold(s) { return pushEntity('bold', String(s)); },
    /** @param {string} s */
    italic(s) { return pushEntity('italic', String(s)); },
    /** Моноширинный inline-код. @param {string} s */
    code(s) { return pushEntity('code', String(s)); },
    /** Перенос строки (n штук). @param {number} [n] */
    nl(n = 1) { push('\n'.repeat(n)); return api; },
    /**
     * Дата/время, локализуемые клиентом зрителя (Bot API 9.5).
     * @param {string} fallback — текст для клиентов без поддержки (например, время МСК)
     * @param {number} unixMs   — момент времени, epoch ms
     * @param {string} [format] — см. DT_FORMAT, по умолчанию короткое время
     */
    dateTime(fallback, unixMs, format = DT_FORMAT.TIME) {
      return pushEntity('date_time', String(fallback), {
        unix_time: Math.floor(unixMs / 1000),
        date_time_format: format,
      });
    },
    /** Текущая длина текста в UTF-16 code units. */
    get length() { return length; },
    /** @returns {RichText} */
    build() {
      return { text: parts.join(''), entities: entities.slice() };
    },
  };

  return api;
}

module.exports = { createRichText, DT_FORMAT };
