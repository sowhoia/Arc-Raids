'use strict';

/**
 * @typedef {import('../../types').ActiveEvent} ActiveEvent
 * @typedef {(name: string) => import('@napi-rs/canvas').Image|undefined} IconGetter
 */

const { COLORS, TYPO, FONT_STACK, fontOf, RADIUS, SPACING } = require('../theme');
const {
  drawCard, drawPill, drawProgressBar, drawMapDot, drawTrackedText,
  drawTabularText, measurePill, drawEventBadge, drawSectionLabel, fitText, rgba,
} = require('../primitives');

const MAPS = require('../../config/maps');
const EVENTS = require('../../config/events');
const { formatHMSLong, formatHHMM_MSK } = require('../../utils/time');
const { LOW_TIME_MS, RENDER_ACTIVE_CAP } = require('../thresholds');

const HERO_H = 280;
const CARD_H = 200;
const SECTION_LABEL_H = 28;
const SECTION_LABEL_GAP = 8;
const ROW_GAP = SPACING.gap;

/**
 * Возвращает геометрию плиток активной секции в зависимости от количества.
 * @param {number} n
 * @param {number} W контентная ширина
 * @returns {{kind:'hero'|'card', x:number, y:number, w:number, h:number}[]}
 */
function computeActiveLayout(n, W) {
  const g = ROW_GAP;
  const slots = [];
  if (n <= 0) return slots;

  if (n === 1) {
    slots.push({ kind: 'hero', x: 0, y: 0, w: W, h: HERO_H });
    return slots;
  }
  if (n === 2) {
    const w = (W - g) / 2;
    slots.push({ kind: 'card', x: 0,     y: 0, w, h: 240 });
    slots.push({ kind: 'card', x: w + g, y: 0, w, h: 240 });
    return slots;
  }
  if (n === 3) {
    // hero 60% + 2 stacked 40%
    const heroW = Math.round((W - g) * 0.6);
    const sideW = W - g - heroW;
    const sideH = (HERO_H - g) / 2;
    slots.push({ kind: 'hero', x: 0,            y: 0,                w: heroW, h: HERO_H });
    slots.push({ kind: 'card', x: heroW + g,    y: 0,                w: sideW, h: sideH });
    slots.push({ kind: 'card', x: heroW + g,    y: sideH + g,        w: sideW, h: sideH });
    return slots;
  }
  if (n === 4) {
    const w = (W - g) / 2;
    for (let i = 0; i < 4; i++) {
      slots.push({
        kind: 'card',
        x: (i % 2) * (w + g),
        y: Math.floor(i / 2) * (CARD_H + g),
        w, h: CARD_H,
      });
    }
    return slots;
  }
  // 5+: hero сверху + 2x2 ниже (берём первые 5)
  const w2 = (W - g) / 2;
  slots.push({ kind: 'hero', x: 0, y: 0, w: W, h: HERO_H });
  for (let i = 0; i < 4; i++) {
    slots.push({
      kind: 'card',
      x: (i % 2) * (w2 + g),
      y: HERO_H + g + Math.floor(i / 2) * (CARD_H + g),
      w: w2, h: CARD_H,
    });
  }
  return slots;
}

/**
 * Полная высота блока активных тайлов (без section label).
 * Всегда вызывается с реальной контентной шириной — геометрия единственная
 * и для промера, и для отрисовки (никаких отдельных «оценочных» расчётов).
 * @param {number} n
 * @param {number} W
 */
function activeBodyHeight(n, W) {
  const slots = computeActiveLayout(n, W);
  if (!slots.length) return 0;
  return slots.reduce((m, s) => Math.max(m, s.y + s.h), 0);
}

/**
 * LIVE-пилюля, прижатая к правому краю карточки.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{rightX:number, y:number, isLow:boolean, compact?:boolean}} o
 */
function drawLivePill(ctx, o) {
  const compact = o.compact ?? false;
  const text = o.isLow ? (compact ? 'ИСТЕКАЕТ' : 'СКОРО ИСТЕЧЁТ') : 'LIVE';
  const spec = {
    text,
    dot: o.isLow ? '#FFFFFF' : COLORS.critical,
    paddingX: 10,
    height: compact ? 22 : 24,
  };
  const w = measurePill(ctx, spec);
  drawPill(ctx, {
    ...spec,
    x: o.rightX - w,
    y: o.y,
    fg: o.isLow ? '#FFFFFF' : COLORS.critical,
    bg: o.isLow ? rgba(COLORS.critical, 0.22) : rgba(COLORS.critical, 0.14),
  });
}

/**
 * Рисует hero-карточку активного события.
 * @param {CanvasRenderingContext2D} ctx
 * @param {IconGetter} icons
 */
function drawHero(ctx, slot, e, now, icons) {
  const mapColor = MAPS.MAP_COLORS[e.map] || COLORS.info;
  const pad = SPACING.cardPad;
  const x = slot.x, y = slot.y, w = slot.w, h = slot.h;

  drawCard(ctx, {
    x, y, w, h,
    radius: RADIUS.hero,
    fill: COLORS.cardHover,
    border: COLORS.cardHoverBorder,
    glowColor: mapColor,
    glowAlpha: 0.14,
    cornerGlow: mapColor,
    highlightTop: true,
  });

  // Top-left: map dot + map name
  drawMapDot(ctx, x + pad + 5, y + pad + 6, mapColor, 5);
  ctx.font = fontOf(TYPO.mapLabel);
  ctx.fillStyle = mapColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawTrackedText(ctx, (MAPS.MAP_NAMES_RU[e.map] || e.map).toUpperCase(), x + pad + 20, y + pad + 11, TYPO.mapLabel.tracking);

  // Top-right: LIVE pill
  const timeLeft = Math.max(0, e.endTime - now);
  const isLow = timeLeft < LOW_TIME_MS;
  drawLivePill(ctx, { rightX: x + w - pad, y: y + pad - 4, isLow });

  // Центр-лево: бейдж события + имя
  const nameY = y + Math.round(h * 0.42);
  const badgeSize = 72;
  drawEventBadge(ctx, {
    x: x + pad,
    y: nameY - badgeSize + 14,
    size: badgeSize,
    icon: icons(e.name),
    emoji: EVENTS.EVENT_ICONS[e.name] || '⚔️',
  });

  const nameX = x + pad + badgeSize + 14;
  ctx.font = fontOf(TYPO.heroName);
  ctx.fillStyle = COLORS.textPrimary;
  ctx.textAlign = 'left';
  const fitted = fitText(ctx, EVENTS.EVENT_NAMES_RU[e.name] || e.name, fontOf(TYPO.heroName), (x + w - pad) - nameX);
  ctx.fillText(fitted, nameX, nameY);

  // Низ: левый блок (timer) + правый блок (progress)
  const bottomY = y + h - pad;

  ctx.font = fontOf(TYPO.eyebrow);
  ctx.fillStyle = COLORS.textMuted;
  ctx.textAlign = 'left';
  drawTrackedText(ctx, 'ОСТАЛОСЬ', x + pad, bottomY - 64, TYPO.eyebrow.tracking);

  ctx.font = fontOf(TYPO.timerHero);
  ctx.fillStyle = isLow ? COLORS.critical : COLORS.textPrimary;
  drawTabularText(ctx, formatHMSLong(timeLeft), x + pad, bottomY - 8, { align: 'left' });

  const progRightX = x + w - pad;
  const progW = Math.min(360, Math.round(w * 0.42));
  const progX = progRightX - progW;

  const total = Math.max(1, e.endTime - e.startTime);
  const pct = Math.max(0, Math.min(1, 1 - (now - e.startTime) / total));
  drawProgressBar(ctx, progX, bottomY - 26, progW, 6, pct, isLow ? COLORS.critical : mapColor);

  ctx.font = fontOf(TYPO.footer);
  ctx.fillStyle = COLORS.textMuted;
  ctx.textAlign = 'left';
  ctx.fillText(formatHHMM_MSK(e.startTime), progX, bottomY - 6);
  ctx.textAlign = 'right';
  ctx.fillText(formatHHMM_MSK(e.endTime), progRightX, bottomY - 6);
}

/**
 * Рисует обычную карточку активного события.
 * @param {CanvasRenderingContext2D} ctx
 * @param {IconGetter} icons
 */
function drawCardActive(ctx, slot, e, now, icons) {
  const mapColor = MAPS.MAP_COLORS[e.map] || COLORS.info;
  const pad = 20;
  const x = slot.x, y = slot.y, w = slot.w, h = slot.h;

  drawCard(ctx, {
    x, y, w, h,
    radius: RADIUS.card,
    glowColor: mapColor,
    glowAlpha: 0.10,
    cornerGlow: mapColor,
  });

  // Top: map dot + map name + LIVE pill
  drawMapDot(ctx, x + pad + 4, y + pad + 4, mapColor, 4);
  ctx.font = fontOf(TYPO.mapLabel);
  ctx.fillStyle = mapColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawTrackedText(ctx, (MAPS.MAP_NAMES_RU[e.map] || e.map).toUpperCase(), x + pad + 18, y + pad + 8, TYPO.mapLabel.tracking);

  const timeLeft = Math.max(0, e.endTime - now);
  const isLow = timeLeft < LOW_TIME_MS;
  drawLivePill(ctx, { rightX: x + w - pad, y: y + pad - 5, isLow, compact: true });

  // Бейдж события + имя
  const badgeSize = 36;
  const badgeY = y + pad + 26;
  drawEventBadge(ctx, {
    x: x + pad,
    y: badgeY,
    size: badgeSize,
    icon: icons(e.name),
    emoji: EVENTS.EVENT_ICONS[e.name] || '⚔️',
  });

  const nameX = x + pad + badgeSize + 10;
  ctx.font = fontOf(TYPO.cardName);
  ctx.fillStyle = COLORS.textPrimary;
  ctx.textAlign = 'left';
  const fitted = fitText(ctx, EVENTS.EVENT_NAMES_RU[e.name] || e.name, fontOf(TYPO.cardName), (x + w - pad) - nameX);
  ctx.fillText(fitted, nameX, badgeY + badgeSize - 8);

  // Прогресс
  const total = Math.max(1, e.endTime - e.startTime);
  const pct = Math.max(0, Math.min(1, 1 - (now - e.startTime) / total));
  const barY = y + h - pad - 38;
  drawProgressBar(ctx, x + pad, barY, w - pad * 2, 5, pct, isLow ? COLORS.critical : mapColor);

  // Низ: eyebrow + timer
  ctx.font = fontOf(TYPO.eyebrow);
  ctx.fillStyle = COLORS.textMuted;
  ctx.textAlign = 'left';
  drawTrackedText(ctx, 'ОСТАЛОСЬ', x + pad, y + h - pad, TYPO.eyebrow.tracking);

  ctx.font = fontOf(TYPO.timerCard);
  ctx.fillStyle = isLow ? COLORS.critical : COLORS.textPrimary;
  ctx.textAlign = 'right';
  drawTabularText(ctx, formatHMSLong(timeLeft), x + w - pad, y + h - pad + 5, { align: 'right' });
}

/**
 * Полная отрисовка секции "СЕЙЧАС".
 * @param {CanvasRenderingContext2D} ctx
 * @param {{contentX:number, contentY:number, contentW:number, current:ActiveEvent[], now:number,
 *          icons?: IconGetter}} o
 * @returns {number} высота, занятая секцией
 */
function drawActiveSection(ctx, o) {
  if (!o.current || o.current.length === 0) return 0;
  const n = Math.min(o.current.length, RENDER_ACTIVE_CAP);
  const icons = o.icons ?? (() => undefined);

  let y = o.contentY;
  drawSectionLabel(ctx, {
    x: o.contentX,
    y,
    w: o.contentW,
    label: 'СЕЙЧАС',
    accent: COLORS.success,
    counter: o.current.length,
  });
  y += SECTION_LABEL_H + SECTION_LABEL_GAP;

  const slots = computeActiveLayout(n, o.contentW);
  for (let i = 0; i < n; i++) {
    const e = o.current[i];
    const s = slots[i];
    const placed = { ...s, x: s.x + o.contentX, y: s.y + y };
    if (s.kind === 'hero') drawHero(ctx, placed, e, o.now, icons);
    else drawCardActive(ctx, placed, e, o.now, icons);
  }

  return (y - o.contentY) + activeBodyHeight(n, o.contentW);
}

/**
 * Высота, которую займёт секция (для двухпроходной разметки).
 * @param {ActiveEvent[]} current
 * @param {number} contentW
 */
function activeSectionHeight(current, contentW) {
  if (!current || current.length === 0) return 0;
  const n = Math.min(current.length, RENDER_ACTIVE_CAP);
  return SECTION_LABEL_H + SECTION_LABEL_GAP + activeBodyHeight(n, contentW);
}

module.exports = { drawActiveSection, activeSectionHeight };
