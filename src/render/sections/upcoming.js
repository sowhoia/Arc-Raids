'use strict';

/**
 * @typedef {import('../../types').UpcomingEvent} UpcomingEvent
 * @typedef {(name: string) => import('@napi-rs/canvas').Image|undefined} IconGetter
 */

const { COLORS, TYPO, fontOf, RADIUS } = require('../theme');
const {
  drawCard, drawPill, drawTrackedText, drawTabularText, drawHairline,
  drawEventBadge, rgba, drawSectionLabel, fitText, measureTracked, measurePill,
} = require('../primitives');

const MAPS = require('../../config/maps');
const EVENTS = require('../../config/events');
const { formatHMSLong } = require('../../utils/time');
const { bucketizeByStartTime } = require('../../utils/buckets');
const { SOON_TIME_MS, RENDER_UPCOMING_CAP } = require('../thresholds');

const SECTION_LABEL_H = 28;
const SECTION_LABEL_GAP = 8;
const TILES_PER_ROW = 4;
const TILE_GAP = 14;
const TILE_H = 96;
const BUCKET_HEADER_H = 32;
const BUCKET_GAP = 18;

/**
 * Размечает бакеты в строки тайлов и считает суммарную высоту.
 * @param {UpcomingEvent[]} items
 * @returns {{height:number, buckets:{startTime:number,items:UpcomingEvent[],rows:number}[]}}
 */
function layoutUpcoming(items) {
  const limited = items.slice(0, RENDER_UPCOMING_CAP);
  const buckets = bucketizeByStartTime(limited).map((b) => ({
    ...b,
    rows: Math.ceil(b.items.length / TILES_PER_ROW),
  }));
  let h = 0;
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    h += BUCKET_HEADER_H + b.rows * TILE_H + (b.rows - 1) * TILE_GAP;
    if (i < buckets.length - 1) h += BUCKET_GAP;
  }
  return { height: h, buckets };
}

/**
 * Высота секции "ДАЛЕЕ".
 * @param {UpcomingEvent[]} upcoming
 */
function upcomingSectionHeight(upcoming) {
  if (!upcoming || upcoming.length === 0) return 0;
  return SECTION_LABEL_H + SECTION_LABEL_GAP + layoutUpcoming(upcoming).height;
}

/**
 * Рисует одиночный тайл предстоящего события.
 * @param {CanvasRenderingContext2D} ctx
 * @param {IconGetter} icons
 */
function drawTile(ctx, x, y, w, h, e, now, icons) {
  const mapColor = MAPS.MAP_COLORS[e.map] || COLORS.info;
  const timeUntil = Math.max(0, e.startTime - now);
  const isSoon = timeUntil < SOON_TIME_MS;

  drawCard(ctx, {
    x, y, w, h,
    radius: RADIUS.tile,
    glowColor: mapColor,
    glowAlpha: 0.06,
  });

  // Левая иконка-панель с бейджем события
  const iconBox = 60;
  const ipx = 12;
  const iconX = x + ipx;
  const iconY = y + (h - iconBox) / 2;

  ctx.fillStyle = rgba(mapColor, 0.10);
  ctx.beginPath();
  ctx.roundRect(iconX, iconY, iconBox, iconBox, 12);
  ctx.fill();
  ctx.strokeStyle = rgba(mapColor, 0.22);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(iconX + 0.5, iconY + 0.5, iconBox - 1, iconBox - 1, 12);
  ctx.stroke();

  const badgePad = 9;
  drawEventBadge(ctx, {
    x: iconX + badgePad,
    y: iconY + badgePad,
    size: iconBox - badgePad * 2,
    icon: icons(e.name),
    emoji: EVENTS.EVENT_ICONS[e.name] || '⚔️',
  });

  // Текстовый блок
  const textX = iconX + iconBox + 14;
  const textW = (x + w) - textX - ipx;

  ctx.font = fontOf(TYPO.tileName);
  ctx.fillStyle = COLORS.textPrimary;
  ctx.textAlign = 'left';
  const fitted = fitText(ctx, EVENTS.EVENT_NAMES_RU[e.name] || e.name, fontOf(TYPO.tileName), textW);
  ctx.fillText(fitted, textX, y + 32);

  ctx.font = fontOf(TYPO.mapLabel);
  ctx.fillStyle = COLORS.textSecondary;
  drawTrackedText(ctx, (MAPS.MAP_NAMES_RU[e.map] || e.map).toUpperCase(), textX, y + 52, TYPO.mapLabel.tracking);

  // Маленький таймер внутри тайла
  ctx.font = fontOf(TYPO.timerTile);
  ctx.fillStyle = isSoon ? COLORS.warn : COLORS.textPrimary;
  ctx.textAlign = 'left';
  drawTabularText(ctx, formatHMSLong(timeUntil), textX, y + h - 14, { align: 'left' });

  // «СКОРО» — в правом нижнем углу, на строке таймера: не отжимает
  // ширину у заголовка (длинные имена событий не обрезаются).
  if (isSoon) {
    const spec = { text: 'СКОРО', paddingX: 8, height: 18, size: 9, tracking: 1 };
    const pillW = measurePill(ctx, spec);
    drawPill(ctx, {
      ...spec,
      x: x + w - ipx - pillW,
      y: y + h - 14 - 18 + 2,
      fg: COLORS.warn,
      bg: rgba(COLORS.warn, 0.16),
    });
  }
}

/**
 * Полная отрисовка секции "ДАЛЕЕ".
 * @param {CanvasRenderingContext2D} ctx
 * @param {{contentX:number, contentY:number, contentW:number, upcoming:UpcomingEvent[], now:number,
 *          icons?: IconGetter}} o
 * @returns {number} занятая высота
 */
function drawUpcomingSection(ctx, o) {
  if (!o.upcoming || o.upcoming.length === 0) return 0;
  const icons = o.icons ?? (() => undefined);

  let y = o.contentY;
  drawSectionLabel(ctx, {
    x: o.contentX,
    y,
    w: o.contentW,
    label: 'ДАЛЕЕ',
    accent: COLORS.warn,
    counter: Math.min(o.upcoming.length, RENDER_UPCOMING_CAP),
  });
  y += SECTION_LABEL_H + SECTION_LABEL_GAP;

  const { buckets } = layoutUpcoming(o.upcoming);
  const tileW = (o.contentW - TILE_GAP * (TILES_PER_ROW - 1)) / TILES_PER_ROW;

  for (let bi = 0; bi < buckets.length; bi++) {
    const b = buckets[bi];

    // Заголовок бакета: eyebrow + bucket timer + хайрлайн до правого края
    const ey = TYPO.eyebrow;
    ctx.font = fontOf(ey);
    ctx.fillStyle = COLORS.textMuted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    drawTrackedText(ctx, 'ЧЕРЕЗ', o.contentX, y + 16, ey.tracking);

    const eyeW = measureTracked(ctx, 'ЧЕРЕЗ', ey.tracking);
    const timerX = o.contentX + eyeW + 14;
    const timeUntilBucket = Math.max(0, b.startTime - o.now);
    const timerText = formatHMSLong(timeUntilBucket);

    ctx.font = fontOf(TYPO.bucketTimer);
    ctx.fillStyle = COLORS.textPrimary;
    const timerW = drawTabularText(ctx, timerText, timerX, y + 19, { align: 'left' });

    drawHairline(ctx, timerX + timerW + 16, y + 14, (o.contentX + o.contentW) - (timerX + timerW + 16));

    y += BUCKET_HEADER_H;

    // Тайлы бакета
    for (let i = 0; i < b.items.length; i++) {
      const col = i % TILES_PER_ROW;
      const row = Math.floor(i / TILES_PER_ROW);
      const tx = o.contentX + col * (tileW + TILE_GAP);
      const ty = y + row * (TILE_H + TILE_GAP);
      drawTile(ctx, tx, ty, tileW, TILE_H, b.items[i], o.now, icons);
    }

    y += b.rows * TILE_H + (b.rows - 1) * TILE_GAP;
    if (bi < buckets.length - 1) y += BUCKET_GAP;
  }

  return y - o.contentY;
}

module.exports = { drawUpcomingSection, upcomingSectionHeight };
