'use strict';

/**
 * @typedef {import('../types').ActiveEvent}   ActiveEvent
 * @typedef {import('../types').UpcomingEvent} UpcomingEvent
 * @typedef {import('../types').RichText}      RichText
 */

const config = require('../config');
const { formatHMSLong, formatMSK, formatHHMM_MSK } = require('../utils/time');
const { bucketizeByStartTime } = require('../utils/buckets');
const { CAPTION_UPCOMING_CAP } = require('../render/thresholds');
const { createRichText, DT_FORMAT } = require('../telegram/richText');

const NBSP = ' ';
const SEP = '──────────────';

/** @param {string} key */
const eventName = (key) => config.EVENT_NAMES_RU[key] || key;
/** @param {string} key */
const mapName = (key) => config.MAP_NAMES_RU[key] || key;
/** @param {string} key */
const eventIcon = (key) => config.EVENT_ICONS[key] || '⚔️';

/**
 * Формирует подпись как пару { text, entities } (без parse_mode).
 *
 * Времена начала/конца рейдов и штамп «обновлено» отправляются
 * `date_time`-entities (Bot API 9.5): каждый зритель видит их в своём
 * локальном часовом поясе. Текст-подложка — время МСК, его увидят
 * только устаревшие клиенты.
 *
 * @param {ActiveEvent[]} current
 * @param {UpcomingEvent[]} upcoming
 * @param {{ now?: number }} [opts]
 * @returns {RichText}
 */
function generateCaption(current, upcoming, opts = {}) {
  const now = opts.now ?? Date.now();
  const safeCurrent = Array.isArray(current) ? current : [];
  const safeUpcoming = Array.isArray(upcoming) ? upcoming : [];

  const rt = createRichText();

  rt.bold('⚔️ ARC RAIDERS').nl();
  rt.code(SEP).nl(2);

  // ── Сейчас ──
  rt.bold('🟢 СЕЙЧАС').nl();
  if (safeCurrent.length === 0) {
    rt.italic('Нет активных рейдов сейчас').nl();
  } else {
    for (const e of safeCurrent) {
      const end = e.endTime ?? now;
      const left = Math.max(0, end - now);
      rt.text(`${eventIcon(e.name)} `).bold(eventName(e.name)).nl();
      rt.text(`   📍${NBSP}${mapName(e.map)} · ⏳${NBSP}`).code(formatHMSLong(left));
      rt.text(' · до ').dateTime(`${formatHHMM_MSK(end)}${NBSP}МСК`, end, DT_FORMAT.TIME).nl();
    }
  }

  // ── Далее ──
  const upcomingCapped = safeUpcoming.slice(0, CAPTION_UPCOMING_CAP);
  if (upcomingCapped.length > 0) {
    rt.nl().bold('🟡 ДАЛЕЕ').nl();

    // Тот же bucketize, что и в рендере: группировка в тексте и на
    // картинке совпадает (допуск DEFAULT_TOLERANCE_MS).
    const buckets = bucketizeByStartTime(upcomingCapped);
    buckets.forEach((b, idx) => {
      if (idx > 0) rt.nl();
      const until = Math.max(0, b.startTime - now);
      rt.italic('через').text(' ').code(formatHMSLong(until));
      rt.text(' · ').dateTime(`${formatHHMM_MSK(b.startTime)}${NBSP}МСК`, b.startTime, DT_FORMAT.TIME).nl();
      for (const e of b.items) {
        rt.text(`${eventIcon(e.name)} ${eventName(e.name)} · 📍${NBSP}${mapName(e.map)}`).nl();
      }
    });
  }

  rt.nl().code(SEP).nl();
  rt.italic('обновлено').text(' ');
  rt.dateTime(`${formatMSK(new Date(now))}${NBSP}МСК`, now, DT_FORMAT.TIME_LONG);
  rt.text(' · ').italic('metaforge.app');

  return rt.build();
}

module.exports = { generateCaption };
