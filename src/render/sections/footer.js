'use strict';

const { COLORS, TYPO, FONT_STACK, fontOf } = require('../theme');
const { drawDivider, drawTrackedText } = require('../primitives');
const { formatMSK } = require('../../utils/time');

const FOOTER_HEIGHT = 60;

/**
 * Подвал: divider + центральная строка обновления + правый build-tag.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number, y:number, w:number, now:number}} o
 * @returns {number} занятая высота
 */
function drawFooter(ctx, o) {
  drawDivider(ctx, o.x, o.y, o.w);

  ctx.textBaseline = 'alphabetic';

  // Центр: "обновлено HH:MM:SS МСК · metaforge.app"
  const tStr = formatMSK(new Date(o.now));
  const text = `обновлено ${tStr} МСК · metaforge.app`;
  ctx.font = fontOf(TYPO.footer);
  ctx.fillStyle = COLORS.textMuted;
  ctx.textAlign = 'center';
  ctx.fillText(text, o.x + o.w / 2, o.y + 28);

  // Правый build tag
  ctx.font = `500 10px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.textAlign = 'right';
  drawTrackedText(ctx, 'V3 · BENTO+ICONS', o.x + o.w - 24, o.y + 28, 1);

  return FOOTER_HEIGHT;
}

module.exports = { drawFooter, FOOTER_HEIGHT };
