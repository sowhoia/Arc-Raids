'use strict';

/**
 * Локализация названий событий.
 *
 * Актуально на Frozen Trail 2.0 (октябрь 2026). Легаси-события
 * (Prospecting Probes и т.п.) оставлены: ротация возвращает их сезонно.
 */
const EVENT_NAMES_RU = Object.freeze({
  // Классические
  'Night Raid': 'Ночной Рейд',
  'Electromagnetic Storm': 'ЭМ Шторм',
  'Matriarch': 'Матриарх',
  'Lush Blooms': 'Пышное Цветение',
  'Harvester': 'Жнец',
  'Prospecting Probes': 'Разведзонды',
  'Hidden Bunker': 'Скрытый Бункер',
  'Locked Gate': 'Запертые Врата',
  'Launch Tower Loot': 'Лут Пусковой Башни',
  // Обновления 2026 (Riven Tides)
  'Bird City': 'Птичий Город',
  'ARC Frigate': 'Фрегат АРК',
  'Beachcombing': 'Пляжный Поиск',
  'Husk Graveyard': 'Кладбище Корпусов',
  'Hurricane': 'Ураган',
  // Frozen Trail 2.0 (октябрь 2026)
  'Close Scrutiny': 'Пристальный Надзор',
  'Redirection': 'Перенаправление',
});

/**
 * Иконки-эмодзи: fallback, когда webp-иконка MetaForge недоступна
 * (офлайн-рендер, ошибка сети, smoke-тесты).
 */
const EVENT_ICONS = Object.freeze({
  'Night Raid': '🌙',
  'Electromagnetic Storm': '⚡',
  'Matriarch': '👑',
  'Lush Blooms': '🌸',
  'Harvester': '🔧',
  'Prospecting Probes': '📡',
  'Hidden Bunker': '🏚️',
  'Locked Gate': '🔒',
  'Launch Tower Loot': '🚀',
  'Bird City': '🐦',
  'ARC Frigate': '🚢',
  'Beachcombing': '🏖️',
  'Husk Graveyard': '☠️',
  'Hurricane': '🌀',
  'Close Scrutiny': '👁️',
  'Redirection': '🔀',
});

module.exports = { EVENT_NAMES_RU, EVENT_ICONS };
