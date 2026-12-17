'use strict';

/**
 * Bento-рендер: оркестратор.
 * Делает двухпроходную разметку (сначала считаем высоту, затем рисуем),
 * затем оптимизирует PNG через sharp.
 *
 * @typedef {import('../types').ActiveEvent}   ActiveEvent
 * @typedef {import('../types').UpcomingEvent} UpcomingEvent
 * @typedef {(name: string) => import('@napi-rs/canvas').Image|undefined} IconGetter
 */

const { createCanvas } = require('@napi-rs/canvas');
const sharp = require('sharp');

const { COLORS, SPACING, CANVAS } = require('./theme');
const { drawBackground } = require('./primitives');
const { drawHeader, HEADER_HEIGHT } = require('./sections/header');
const { drawActiveSection, activeSectionHeight } = require('./sections/active');
const { drawUpcomingSection, upcomingSectionHeight } = require('./sections/upcoming');
const { drawFooter, FOOTER_HEIGHT } = require('./sections/footer');

const W = CANVAS.width;
const PAD_TOP = SPACING.canvasPadTop;
const PAD_BOTTOM = SPACING.canvasPadBottom;
const SIDE_PAD = SPACING.pad;
const SECTION_GAP = SPACING.sectionGap;
const EMPTY_BODY_PLACEHOLDER_H = 200;

/**
 * Генерирует PNG-буфер с bento-рендером расписания рейдов.
 * @param {ActiveEvent[]}   current   — активные события
 * @param {UpcomingEvent[]} upcoming  — предстоящие события
 * @param {{now?:number, icons?: IconGetter}} [opts] — icons: геттер бейджей
 *        событий из сервиса иконок; отсутствующие → эмодзи-fallback
 * @returns {Promise<Buffer>}
 */
async function generateRaidImage(current, upcoming, opts = {}) {
  const safeCurrent = Array.isArray(current) ? current : [];
  const safeUpcoming = Array.isArray(upcoming) ? upcoming : [];
  const now = typeof opts.now === 'number' ? opts.now : Date.now();
  const icons = opts.icons ?? (() => undefined);

  const contentX = SIDE_PAD;
  const contentW = W - SIDE_PAD * 2;

  // Pass 1: подсчёт высоты
  const hHeader = HEADER_HEIGHT;
  const hActive = activeSectionHeight(safeCurrent, contentW);
  const hUpcoming = upcomingSectionHeight(safeUpcoming);
  const hFooter = FOOTER_HEIGHT;

  let H = PAD_TOP + hHeader;
  if (hActive > 0) H += SECTION_GAP + hActive;
  if (hUpcoming > 0) H += SECTION_GAP + hUpcoming;
  H += SECTION_GAP + hFooter + PAD_BOTTOM;

  // Минимальная высота "пустого" макета
  if (hActive === 0 && hUpcoming === 0) {
    H = PAD_TOP + hHeader + EMPTY_BODY_PLACEHOLDER_H + hFooter + PAD_BOTTOM;
  }

  H = Math.round(H);

  // Pass 2: отрисовка
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  const seed = safeCurrent.length * 31 + safeUpcoming.length * 17 + 7;
  drawBackground(ctx, W, H, seed);

  let y = PAD_TOP;
  drawHeader(ctx, { W, y });
  y += hHeader;

  if (hActive > 0) {
    y += SECTION_GAP;
    drawActiveSection(ctx, {
      contentX, contentY: y, contentW,
      current: safeCurrent, now, icons,
    });
    y += hActive;
  }

  if (hUpcoming > 0) {
    y += SECTION_GAP;
    drawUpcomingSection(ctx, {
      contentX, contentY: y, contentW,
      upcoming: safeUpcoming, now, icons,
    });
    y += hUpcoming;
  }

  if (hActive === 0 && hUpcoming === 0) {
    ctx.fillStyle = COLORS.textSecondary;
    ctx.font = '600 18px DejaVu Sans, Liberation Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Нет активных или предстоящих рейдов', W / 2, y + 100);
  }

  drawFooter(ctx, {
    x: SIDE_PAD,
    y: H - PAD_BOTTOM - hFooter,
    w: W - SIDE_PAD * 2,
    now,
  });

  // Sharp-оптимизация. Альфа не нужна — фон полностью непрозрачный,
  // её удаление заметно сокращает размер PNG.
  const raw = canvas.toBuffer('image/png');
  const optimized = await sharp(raw)
    .removeAlpha()
    .png({ compressionLevel: 9, palette: false, effort: 8 })
    .toBuffer();

  return optimized;
}

module.exports = { generateRaidImage };
