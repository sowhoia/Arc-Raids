'use strict';

/**
 * Временные пороги, влияющие на визуальные состояния тайлов и подписей.
 * Хранятся отдельно от theme.js, поскольку имеют семантику «бизнес-логики
 * рендера», а не дизайн-токена.
 */

/** Активный рейд, оставшееся время которого ниже порога — подсвечивается «СКОРО ИСТЕЧЁТ». */
const LOW_TIME_MS = 5 * 60_000;

/** Предстоящий рейд, наступающий раньше порога — получает бейдж «СКОРО». */
const SOON_TIME_MS = 10 * 60_000;

/** Допуск группировки предстоящих событий в один бакет по startTime. */
const BUCKET_TOLERANCE_MS = 60_000;

/** Максимум предстоящих событий в подписи Telegram. */
const CAPTION_UPCOMING_CAP = 6;

/** Максимум предстоящих событий в карточке-картинке. */
const RENDER_UPCOMING_CAP = 12;

/** Максимум активных событий, отображаемых в bento-сетке. */
const RENDER_ACTIVE_CAP = 5;

module.exports = Object.freeze({
  LOW_TIME_MS,
  SOON_TIME_MS,
  BUCKET_TOLERANCE_MS,
  CAPTION_UPCOMING_CAP,
  RENDER_UPCOMING_CAP,
  RENDER_ACTIVE_CAP,
});
