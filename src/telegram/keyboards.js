'use strict';

/**
 * Inline-клавиатуры. Поле `style` у кнопок (Bot API 9.4) окрашивает кнопку:
 * 'primary' (синяя) / 'success' (зелёная) / 'danger' (красная).
 * Старые клиенты просто показывают обычную кнопку.
 */

/** Варианты «за сколько минут напоминать». */
const LEAD_OPTIONS_MIN = Object.freeze([5, 10, 15, 30]);

/** callback_data */
const CB = Object.freeze({
  REFRESH: 'refresh',
  LEAD_PREFIX: 'lead:',
  LEAD_OFF: 'lead:off',
});

/**
 * Клавиатура закреплённой карточки: мгновенное обновление + deep-link
 * в личку для настройки напоминаний.
 * @param {string} [botUsername]
 */
function trackerKeyboard(botUsername) {
  /** @type {object[]} */
  const row = [
    { text: '🔄 Обновить', callback_data: CB.REFRESH, style: 'primary' },
  ];
  if (botUsername) {
    row.push({ text: '🔔 Напоминать мне', url: `https://t.me/${botUsername}?start=notify` });
  }
  return { inline_keyboard: [row] };
}

/**
 * Клавиатура выбора lead-времени напоминаний (личные чаты).
 * @param {number|null} currentLeadMin — активный вариант помечается ✓
 */
function leadKeyboard(currentLeadMin) {
  const options = LEAD_OPTIONS_MIN.map((min) => ({
    text: `${currentLeadMin === min ? '✓ ' : ''}за ${min} мин`,
    callback_data: `${CB.LEAD_PREFIX}${min}`,
    ...(currentLeadMin === min ? { style: 'success' } : {}),
  }));
  return {
    inline_keyboard: [
      options.slice(0, 2),
      options.slice(2),
      [{ text: '🔕 Отключить напоминания', callback_data: CB.LEAD_OFF, style: 'danger' }],
    ],
  };
}

module.exports = { trackerKeyboard, leadKeyboard, LEAD_OPTIONS_MIN, CB };
