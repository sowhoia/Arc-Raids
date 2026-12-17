'use strict';

/**
 * Цветовая кодировка карт для рендера.
 *
 * Riven Tides — водная карта (тил, 2026): побережье и приливы.
 * Pendola Pass — снежный перевал из Frozen Trail 2.0 (октябрь 2026):
 * холодный ледяной тон, крупнейшая карта игры.
 */
const MAP_COLORS = Object.freeze({
  'Dam': '#4A90D9',
  'Stella Montis': '#9B59B6',
  'Blue Gate': '#27AE60',
  'Spaceport': '#E67E22',
  'Buried City': '#E74C3C',
  'Riven Tides': '#1ABC9C',
  'Pendola Pass': '#85C1E9',
});

/** Локализация названий карт. */
const MAP_NAMES_RU = Object.freeze({
  'Dam': 'Дамба',
  'Stella Montis': 'Стелла Монтис',
  'Blue Gate': 'Синие Врата',
  'Spaceport': 'Космопорт',
  'Buried City': 'Погребённый Город',
  'Riven Tides': 'Расколотые Приливы',
  'Pendola Pass': 'Перевал Пендола',
});

module.exports = { MAP_COLORS, MAP_NAMES_RU };
