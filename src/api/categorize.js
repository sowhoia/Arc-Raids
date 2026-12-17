'use strict';

/**
 * @typedef {import('../types').RaidEvent}         RaidEvent
 * @typedef {import('../types').ActiveEvent}       ActiveEvent
 * @typedef {import('../types').UpcomingEvent}     UpcomingEvent
 * @typedef {import('../types').CategorizedEvents} CategorizedEvents
 */

const { RENDER_UPCOMING_CAP } = require('../render/thresholds');

/**
 * Возвращает true для записи с валидными числовыми startTime/endTime
 * и непустым именем.
 * @param {unknown} e
 * @returns {e is RaidEvent}
 */
function isValid(e) {
  if (!e || typeof e !== 'object') return false;
  const r = /** @type {Record<string, unknown>} */ (e);
  return (
    typeof r.name === 'string' && r.name !== '' &&
    typeof r.startTime === 'number' && Number.isFinite(r.startTime) &&
    typeof r.endTime === 'number'   && Number.isFinite(r.endTime) &&
    r.endTime > r.startTime
  );
}

/**
 * Делит события на активные и предстоящие.
 *
 * Дубликаты (одно и то же событие с тем же startTime — глюк API или
 * наложение окон расписания) отбрасываются: ключ name+map+startTime.
 * Список предстоящих обрезается до RENDER_UPCOMING_CAP. Невалидные
 * записи молча пропускаются.
 *
 * @param {RaidEvent[]} events
 * @param {number} [now]
 * @returns {CategorizedEvents}
 */
function categorizeEvents(events, now = Date.now()) {
  /** @type {ActiveEvent[]} */
  const current = [];
  /** @type {UpcomingEvent[]} */
  const upcoming = [];
  if (!Array.isArray(events)) return { current, upcoming };

  /** @type {Set<string>} */
  const seen = new Set();
  for (const event of events) {
    if (!isValid(event)) continue;
    const key = `${event.name}|${event.map}|${event.startTime}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (event.startTime <= now && event.endTime > now) {
      current.push({ ...event, timeLeft: event.endTime - now });
    } else if (event.startTime > now) {
      upcoming.push({ ...event, timeUntil: event.startTime - now });
    }
  }

  current.sort((a, b) => a.endTime - b.endTime);
  upcoming.sort((a, b) => a.startTime - b.startTime);

  return { current, upcoming: upcoming.slice(0, RENDER_UPCOMING_CAP) };
}

module.exports = { categorizeEvents };
