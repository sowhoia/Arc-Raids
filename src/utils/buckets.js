'use strict';

/**
 * Группировка предстоящих событий по времени старта.
 *
 * Единственная реализация бакетизации — используется и подписью
 * (formatters/caption), и рендером (render/sections/upcoming),
 * поэтому группировка на картинке и в тексте всегда совпадает.
 *
 * @typedef {import('../types').UpcomingEvent} UpcomingEvent
 */

/** Допуск группировки: события, начинающиеся в пределах этой дельты, — один бакет. */
const DEFAULT_TOLERANCE_MS = 60_000;

/**
 * Группирует отсортированные по startTime события в бакеты с допуском.
 * Вход должен быть отсортирован по возрастанию startTime (categorize это делает).
 *
 * @param {UpcomingEvent[]} events
 * @param {number} [toleranceMs]
 * @returns {{ startTime: number, items: UpcomingEvent[] }[]}
 */
function bucketizeByStartTime(events, toleranceMs = DEFAULT_TOLERANCE_MS) {
  /** @type {{ startTime: number, items: UpcomingEvent[] }[]} */
  const buckets = [];
  for (const e of events) {
    const last = buckets[buckets.length - 1];
    if (last && Math.abs(e.startTime - last.startTime) <= toleranceMs) {
      last.items.push(e);
    } else {
      buckets.push({ startTime: e.startTime, items: [e] });
    }
  }
  return buckets;
}

module.exports = { bucketizeByStartTime, DEFAULT_TOLERANCE_MS };
