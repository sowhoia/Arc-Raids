'use strict';

/**
 * Форматирует длительность в коротком виде:
 *  - >= 1 часа → "Hч MMм"
 *  - иначе    → "MM:SS"
 * @param {number} ms
 * @returns {string}
 */
function formatHMS(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}ч ${String(m).padStart(2, '0')}м`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Форматирует длительность в длинном виде:
 *  - >= 1 часа → "HH:MM:SS"
 *  - иначе    → "MM:SS"
 * @param {number} ms
 * @returns {string}
 */
function formatHMSLong(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

const MSK_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const MSK_HHMM_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Возвращает время по МСК в формате HH:MM:SS.
 * @param {Date} [date]
 * @returns {string}
 */
function formatMSK(date = new Date()) {
  return MSK_FORMATTER.format(date);
}

/**
 * Возвращает время по МСК в формате HH:MM (без секунд).
 * @param {Date|number} dateOrMs
 * @returns {string}
 */
function formatHHMM_MSK(dateOrMs) {
  const d = typeof dateOrMs === 'number' ? new Date(dateOrMs) : dateOrMs;
  return MSK_HHMM_FORMATTER.format(d);
}

module.exports = { formatHMS, formatHMSLong, formatMSK, formatHHMM_MSK };
