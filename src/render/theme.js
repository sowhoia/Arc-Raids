'use strict';

/**
 * Дизайн-токены bento-рендера: цвета, типографика, отступы.
 * Эстетика: Apple Keynote × Linear × Vercel.
 */

// Базовый стек: системный sans (Linux→macOS→Windows fallback) + явные эмодзи-семейства.
const FONT_STACK = 'DejaVu Sans, Liberation Sans, "Helvetica Neue", Arial, "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif';
const EMOJI_FONT_STACK = '"Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", "DejaVu Sans", sans-serif';

const COLORS = Object.freeze({
  bgTop: '#0E1018',
  bgMid: '#0A0B0F',
  bgBot: '#06070B',

  card: 'rgba(255,255,255,0.035)',
  cardBorder: 'rgba(255,255,255,0.06)',
  cardHover: 'rgba(255,255,255,0.06)',
  cardHoverBorder: 'rgba(255,255,255,0.10)',

  textPrimary: '#F5F6FA',
  textSecondary: '#A0A4B8',
  textMuted: '#5C6075',

  success: '#34D399',
  warn: '#FBBF24',
  critical: '#F87171',
  info: '#60A5FA',

  hairline: 'rgba(255,255,255,0.05)',
  highlight: 'rgba(255,255,255,0.08)',
  gridLine: 'rgba(255,255,255,0.012)',
});

const SPACING = Object.freeze({
  pad: 36,
  gap: 14,
  gapLg: 20,
  sectionGap: 28,
  cardPad: 24,
  tilePad: 16,
  // Внешние отступы канвы.
  canvasPadTop: 32,
  canvasPadBottom: 24,
  // Ширина divider'а в шапке.
  headerDividerWidth: 220,
});

const RADIUS = Object.freeze({
  hero: 20,
  card: 18,
  tile: 16,
  pill: 999,
});

const TYPO = Object.freeze({
  wordmark:    { size: 44, weight: 800, tracking: 4,  upper: true },
  eyebrow:     { size: 12, weight: 600, tracking: 8,  upper: true },
  section:     { size: 14, weight: 700, tracking: 3,  upper: true },
  heroName:    { size: 36, weight: 800, tracking: 0,  upper: false },
  cardName:    { size: 22, weight: 700, tracking: 0,  upper: false },
  tileName:    { size: 16, weight: 600, tracking: 0,  upper: false },
  mapLabel:    { size: 11, weight: 700, tracking: 2,  upper: true },
  timerHero:   { size: 56, weight: 800, tracking: 0,  upper: false },
  timerCard:   { size: 28, weight: 700, tracking: 0,  upper: false },
  timerTile:   { size: 18, weight: 700, tracking: 0,  upper: false },
  bucketTimer: { size: 22, weight: 700, tracking: 0,  upper: false },
  footer:      { size: 12, weight: 500, tracking: 0,  upper: false },
  pill:        { size: 11, weight: 700, tracking: 1,  upper: true },
  badge:       { size: 9,  weight: 700, tracking: 1,  upper: true },
});

/**
 * Вернуть CSS-строку шрифта для Canvas.
 * @param {{size:number, weight:number}} t
 */
function fontOf(t) {
  return `${t.weight} ${t.size}px ${FONT_STACK}`;
}

const CANVAS = Object.freeze({
  width: 1280,
});

module.exports = { FONT_STACK, EMOJI_FONT_STACK, COLORS, SPACING, RADIUS, TYPO, CANVAS, fontOf };
