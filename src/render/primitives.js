'use strict';

/**
 * Низкоуровневые примитивы рисования для bento-рендера.
 * Все координаты предполагаются целочисленными для пиксель-перфекта.
 */

const { hexToRgba } = require('../utils/color');
const { COLORS, RADIUS, FONT_STACK, EMOJI_FONT_STACK, fontOf, TYPO } = require('./theme');

const RGBA_CACHE_LIMIT = 256;
const rgbaCache = new Map();
/**
 * Кэш rgba-строк по hex+alpha — сериализация дешевле, но вызывается часто.
 * Ограничен FIFO-эвикцией, чтобы не превратиться в утечку при долгой работе.
 * @param {string} hex
 * @param {number} alpha
 */
function rgba(hex, alpha) {
  const key = `${hex}|${alpha}`;
  const cached = rgbaCache.get(key);
  if (cached !== undefined) return cached;
  const v = hexToRgba(hex, alpha);
  if (rgbaCache.size >= RGBA_CACHE_LIMIT) {
    // FIFO: удаляем самый старый ключ. Map хранит порядок вставки.
    const firstKey = rgbaCache.keys().next().value;
    if (firstKey !== undefined) rgbaCache.delete(firstKey);
  }
  rgbaCache.set(key, v);
  return v;
}

/**
 * Прямоугольник со скруглёнными углами — путь.
 * @param {CanvasRenderingContext2D} ctx
 */
function rrPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Полная фоновая отрисовка: глубокий градиент + центрально-верхний bloom +
 * детерминированные ambient-blobs + тончайшая сетка 40px.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {number} seed
 */
function drawBackground(ctx, W, H, seed) {
  // Базовый радиальный градиент сверху-в-низ
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, COLORS.bgTop);
  base.addColorStop(0.55, COLORS.bgMid);
  base.addColorStop(1, COLORS.bgBot);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Верхний центральный bloom (teal/violet)
  const bloomR = Math.max(W, H) * 0.6;
  const bloom = ctx.createRadialGradient(W / 2, -bloomR * 0.2, 0, W / 2, -bloomR * 0.2, bloomR);
  bloom.addColorStop(0, 'rgba(120,140,255,0.10)');
  bloom.addColorStop(0.45, 'rgba(80,200,200,0.04)');
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, W, H * 0.65);

  // 3 детерминированных ambient blob'а
  const palette = ['#7C3AED', '#22D3EE', '#60A5FA'];
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < 3; i++) {
    const cx = rnd() * W;
    const cy = rnd() * H * 0.45;
    const rad = 220 + rnd() * 220;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, rgba(palette[i], 0.035));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Тончайшая сетка 40px
  ctx.strokeStyle = COLORS.gridLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 0; gx <= W; gx += 40) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, H);
  }
  for (let gy = 0; gy <= H; gy += 40) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(W, gy + 0.5);
  }
  ctx.stroke();
}

/**
 * Универсальная карточка bento.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number,radius?:number,
 *          fill?:string,border?:string,
 *          glowColor?:string,glowAlpha?:number,
 *          highlightTop?:boolean,
 *          cornerGlow?:string}} o
 */
function drawCard(ctx, o) {
  const r = o.radius ?? RADIUS.card;
  const fill = o.fill ?? COLORS.card;
  const border = o.border ?? COLORS.cardBorder;

  // Внешняя мягкая тень (использует map-color)
  if (o.glowColor) {
    ctx.save();
    ctx.shadowColor = rgba(o.glowColor, o.glowAlpha ?? 0.10);
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(0,0,0,0.001)';
    rrPath(ctx, o.x, o.y, o.w, o.h, r);
    ctx.fill();
    ctx.restore();
  }

  // Заливка
  ctx.fillStyle = fill;
  rrPath(ctx, o.x, o.y, o.w, o.h, r);
  ctx.fill();

  // Угловой radial glow (для hero)
  if (o.cornerGlow) {
    ctx.save();
    rrPath(ctx, o.x, o.y, o.w, o.h, r);
    ctx.clip();
    const cg = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, Math.max(o.w, o.h) * 0.7);
    cg.addColorStop(0, rgba(o.cornerGlow, 0.18));
    cg.addColorStop(0.5, rgba(o.cornerGlow, 0.04));
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.restore();
  }

  // Верхний 1px highlight
  if (o.highlightTop !== false) {
    ctx.save();
    rrPath(ctx, o.x, o.y, o.w, o.h, r);
    ctx.clip();
    const hg = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y);
    hg.addColorStop(0, 'rgba(255,255,255,0)');
    hg.addColorStop(0.5, COLORS.highlight);
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(o.x, o.y, o.w, 1);
    ctx.restore();
  }

  // Бордер 1px (с 0.5 offset)
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  rrPath(ctx, o.x + 0.5, o.y + 0.5, o.w - 1, o.h - 1, r);
  ctx.stroke();
}

/**
 * Ширина pill-бейджа без отрисовки — тот же расчёт, что в drawPill,
 * вынесен отдельно, чтобы вызовы могли прижать пилюлю к правому краю.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{text:string,dot?:string,paddingX?:number,size?:number,weight?:number,tracking?:number}} o
 * @returns {number}
 */
function measurePill(ctx, o) {
  const padX = o.paddingX ?? 10;
  const size = o.size ?? TYPO.pill.size;
  const weight = o.weight ?? TYPO.pill.weight;
  const tracking = o.tracking ?? TYPO.pill.tracking;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  const textW = measureTracked(ctx, o.text, tracking);
  const dotW = o.dot ? 14 : 0;
  return Math.round(padX * 2 + dotW + textW);
}

/**
 * Pill-бейдж (LIVE, SOON, счётчик и т.п.).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,text:string,fg:string,bg:string,
 *          paddingX?:number,height?:number,dot?:string,size?:number,weight?:number,tracking?:number}} o
 * @returns {number} ширина пилюли
 */
function drawPill(ctx, o) {
  const padX = o.paddingX ?? 10;
  const h = o.height ?? 22;
  const size = o.size ?? TYPO.pill.size;
  const weight = o.weight ?? TYPO.pill.weight;
  const tracking = o.tracking ?? TYPO.pill.tracking;

  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const w = measurePill(ctx, o);

  ctx.fillStyle = o.bg;
  rrPath(ctx, o.x, o.y, w, h, h / 2);
  ctx.fill();

  let cx = o.x + padX;
  if (o.dot) {
    ctx.fillStyle = o.dot;
    ctx.beginPath();
    ctx.arc(cx + 4, o.y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    cx += 14;
  }

  ctx.fillStyle = o.fg;
  drawTrackedText(ctx, o.text, cx, o.y + h / 2 + 0.5, tracking);
  ctx.textBaseline = 'alphabetic';
  return w;
}

/**
 * Прогресс-бар со скруглёнными концами и градиентной заливкой.
 * @param {CanvasRenderingContext2D} ctx
 */
function drawProgressBar(ctx, x, y, w, h, pct, color) {
  const r = h / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  rrPath(ctx, x, y, w, h, r);
  ctx.fill();

  const fillW = Math.max(h, w * Math.max(0, Math.min(1, pct)));
  const grad = ctx.createLinearGradient(x, 0, x + fillW, 0);
  grad.addColorStop(0, rgba(color, 0.95));
  grad.addColorStop(1, rgba(color, 0.45));
  ctx.fillStyle = grad;
  rrPath(ctx, x, y, fillW, h, r);
  ctx.fill();
}

/**
 * Цветная точка-маркер карты.
 * @param {CanvasRenderingContext2D} ctx
 */
function drawMapDot(ctx, x, y, color, radius = 5) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  // мягкое свечение
  ctx.fillStyle = rgba(color, 0.25);
  ctx.beginPath();
  ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Иконка события: webp-бейдж из API, если сервис иконок его подготовил,
 * иначе эмодзи-fallback. Рисуется в квадрат (x, y, size × size) с сохранением
 * пропорций и центрированием; возвращает ширину занятого блока (= size).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number, y:number, size:number,
 *          icon?: import('@napi-rs/canvas').Image|null, emoji:string}} o
 * @returns {number}
 */
function drawEventBadge(ctx, o) {
  const { x, y, size, icon, emoji } = o;
  if (icon) {
    // Бейджи MetaForge — круглые с прозрачными углами: вписываем целиком.
    const scale = Math.min(size / icon.width, size / icon.height);
    const w = icon.width * scale;
    const h = icon.height * scale;
    ctx.drawImage(icon, x + (size - w) / 2, y + (size - h) / 2, w, h);
    return size;
  }
  ctx.save();
  // 0.8, а не ~1: эмодзи-глифы часто шире своего em-бокса и обрезаются краями.
  ctx.font = `400 ${Math.round(size * 0.8)}px ${EMOJI_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, x + size / 2, y + size / 2 + size * 0.04);
  ctx.restore();
  return size;
}

/**
 * Тонкая горизонтальная линия с градиентом в прозрачность по правому краю.
 * @param {CanvasRenderingContext2D} ctx
 */
function drawHairline(ctx, x, y, w) {
  if (w <= 0) return; // отрицательная ширина отрисуется зеркально — запрещаем
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, COLORS.hairline);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, 1);
}

/**
 * Симметричный градиентный divider (для футера/хедера).
 * @param {CanvasRenderingContext2D} ctx
 */
function drawDivider(ctx, x, y, w) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, 1);
}

/**
 * Измерение ширины строки с учётом межбуквенного трекинга (px между символами).
 * @param {CanvasRenderingContext2D} ctx
 */
function measureTracked(ctx, text, tracking) {
  if (!tracking) return ctx.measureText(text).width;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    w += ctx.measureText(text[i]).width;
  }
  return w + tracking * Math.max(0, text.length - 1);
}

/**
 * Отрисовка строки с равномерным трекингом.
 * Координата y — baseline (если textBaseline='alphabetic') либо середина (если 'middle').
 * @param {CanvasRenderingContext2D} ctx
 */
function drawTrackedText(ctx, text, x, y, tracking) {
  const align = ctx.textAlign;
  if (!tracking) {
    ctx.fillText(text, x, y);
    return measureTracked(ctx, text, 0);
  }
  // Эмулируем выравнивание: сначала считаем ширину, затем сдвигаем стартовый x.
  const totalW = measureTracked(ctx, text, tracking);
  let startX = x;
  if (align === 'right') startX = x - totalW;
  else if (align === 'center') startX = x - totalW / 2;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  let cx = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + (i < text.length - 1 ? tracking : 0);
  }
  ctx.textAlign = prevAlign;
  return totalW;
}

/**
 * Табличные цифры: каждый знак занимает фиксированный слот шириной "0".
 * Для строк с цифрами/двоеточиями/буквами, чтобы таймер не "плясал".
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x baseline-x (привязка через align)
 * @param {number} y baseline-y
 * @param {{align?:'left'|'right'|'center'}} [opts]
 * @returns {number} итоговая ширина
 */
function drawTabularText(ctx, text, x, y, opts = {}) {
  const align = opts.align || 'left';
  const slotW = ctx.measureText('0').width;
  const totalW = slotW * text.length;

  let startX;
  if (align === 'right') startX = x - totalW;
  else if (align === 'center') startX = x - totalW / 2;
  else startX = x;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'center';
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], startX + slotW * (i + 0.5), y);
  }
  ctx.textAlign = prevAlign;
  return totalW;
}

/**
 * Section-header: цветной маркер + label + хайрлайн до правого края.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,label:string,
 *          accent:string,counter?:number,counterColor?:string}} o
 * @returns {number} высота, занятая блоком
 */
function drawSectionLabel(ctx, o) {
  const t = TYPO.section;
  ctx.font = fontOf(t);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const dotR = 5;
  drawMapDot(ctx, o.x + dotR, o.y + dotR + 4, o.accent, dotR);

  const textX = o.x + dotR * 2 + 14;
  ctx.fillStyle = o.accent;
  const labelW = drawTrackedText(ctx, o.label.toUpperCase(), textX, o.y + 14, t.tracking);

  let cursorX = textX + labelW + 14;

  if (typeof o.counter === 'number') {
    const c = String(o.counter);
    const pillW = drawPill(ctx, {
      x: cursorX,
      y: o.y - 1,
      text: c,
      fg: o.accent,
      bg: rgba(o.accent, 0.12),
      paddingX: 8,
      height: 20,
      size: 11,
      tracking: 0,
    });
    cursorX += pillW + 14;
  }

  // Хайрлайн до правого края
  const hairX = cursorX + 4;
  const hairW = (o.x + o.w) - hairX;
  if (hairW > 12) {
    drawHairline(ctx, hairX, o.y + 9, hairW);
  }

  return 28;
}

/**
 * Подгоняет строку к указанной максимальной ширине, добавляя «…» при необходимости.
 * Бинарный поиск по длине префикса.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {string} font  CSS-строка шрифта (предварительно установит ctx.font)
 * @param {number} maxW  доступная ширина в пикселях
 * @returns {string}
 */
function fitText(ctx, text, font, maxW) {
  ctx.font = font;
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 1;
  let hi = text.length;
  let best = text.slice(0, 1) + '…';
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const cand = text.slice(0, m).trimEnd() + '…';
    if (ctx.measureText(cand).width <= maxW) {
      best = cand;
      lo = m + 1;
    } else {
      hi = m - 1;
    }
  }
  return best;
}

module.exports = {
  rgba,
  rrPath,
  drawBackground,
  drawCard,
  measurePill,
  drawPill,
  drawEventBadge,
  drawProgressBar,
  drawMapDot,
  drawHairline,
  drawDivider,
  drawTrackedText,
  measureTracked,
  drawTabularText,
  drawSectionLabel,
  fitText,
};
