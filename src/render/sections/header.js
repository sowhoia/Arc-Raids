'use strict';

const { COLORS, TYPO, fontOf, SPACING } = require('../theme');
const { drawTrackedText, drawDivider, measureTracked } = require('../primitives');

const HEADER_HEIGHT = 110;

/**
 * Шапка: вордмарк "ARC RAIDERS" + eyebrow "RAID TRACKER · LIVE" + divider.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{W:number, y:number}} o
 * @returns {number} высота, занятая шапкой
 */
function drawHeader(ctx, o) {
  const cx = Math.round(o.W / 2);

  // Wordmark
  const wm = TYPO.wordmark;
  ctx.font = fontOf(wm);
  ctx.fillStyle = COLORS.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const wmText = 'ARC RAIDERS';
  const wmWidth = measureTracked(ctx, wmText, wm.tracking);
  drawTrackedText(ctx, wmText, cx - wmWidth / 2, o.y + 50, wm.tracking);

  // Eyebrow
  const ey = TYPO.eyebrow;
  ctx.font = fontOf(ey);
  ctx.fillStyle = COLORS.textMuted;
  const eyeText = 'RAID TRACKER · LIVE';
  const eyeWidth = measureTracked(ctx, eyeText, ey.tracking);
  drawTrackedText(ctx, eyeText, cx - eyeWidth / 2, o.y + 78, ey.tracking);

  // Divider
  const dW = SPACING.headerDividerWidth;
  drawDivider(ctx, cx - dW / 2, o.y + 96, dW);

  return HEADER_HEIGHT;
}

module.exports = { drawHeader, HEADER_HEIGHT };
