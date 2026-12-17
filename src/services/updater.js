'use strict';

const path = require('node:path');
const config = require('../config');
const { fetchEvents } = require('../api/client');
const { categorizeEvents } = require('../api/categorize');
const { generateRaidImage } = require('../render/image');
const { generateCaption } = require('../formatters/caption');
const { classifyTelegramError } = require('../telegram/errors');
const { trackerKeyboard } = require('../telegram/keyboards');
const { readJsonFile, writeJsonFile } = require('../utils/jsonFile');
const log = require('../utils/logger').child('Updater');

const STATS_EVERY = 12;
const MAX_FLOOD_SLEEP_MS = 60_000;
const RATE_LIMIT_SKIP_TICKS = 3;
const SHUTDOWN_MAX_WAIT_MS = 5_000;
/** В «мёртвые часы» (нет ни активных, ни предстоящих) редактируем реже. */
const IDLE_EDIT_INTERVAL_MS = 60_000;
/** Ретраи прогрева API на старте (экспоненциальный бэкофф). */
const INIT_API_ATTEMPTS = 5;

/**
 * @typedef {import('telegraf').Telegraf} Telegraf
 * @typedef {import('../types').ActiveEvent} ActiveEvent
 * @typedef {import('../types').UpcomingEvent} UpcomingEvent
 * @typedef {ReturnType<import('./icons').createIconService>} IconService
 */

/**
 * Создаёт сервис, обслуживающий жизненный цикл закреплённого сообщения.
 *
 * Идентификатор сообщения и актуальный chat_id персистятся в
 * tracker.json — перезапуск бота переиспользует уже закреплённую
 * карточку вместо создания новой (и нового пина) на каждый рестарт.
 * Если сообщение удалено или чат мигрировал — состояние самоисцеляется
 * пересозданием на очередном тике.
 *
 * @param {Telegraf} bot
 * @param {{
 *   botUsername?: string,
 *   onData?: (current: ActiveEvent[], upcoming: UpcomingEvent[], now: number) => void,
 *   icons?: IconService,
 * }} [opts]
 */
function createUpdater(bot, opts = {}) {
  const tg = bot.telegram;
  const keyboard = trackerKeyboard(opts.botUsername);
  const icons = opts.icons;
  const trackerFile = path.join(config.DATA_DIR, 'tracker.json');

  const state = {
    /** Может измениться на лету при апгрейде группы в супергруппу. */
    chatId: /** @type {number} */ (config.CHAT_ID),
    /** @type {number|null} */ messageId: null,
    /** @type {NodeJS.Timeout|null} */ timer: null,
    running: false,           // активный tick
    stopped: false,
    updateCount: 0,
    skipTicks: 0,             // принудительный пропуск тиков
    /** @type {Promise<void>|null} */ activeTick: null,
    idle: false,              // предыдущий тик не нашёл ни одного события
    lastEditAt: 0,
  };

  /** @param {number} ms */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Сохраняет идентичность карточки для последующих перезапусков. */
  async function persistTracker() {
    if (state.messageId == null) return;
    try {
      await writeJsonFile(trackerFile, { chatId: state.chatId, messageId: state.messageId });
    } catch (err) {
      log.warn(`Не удалось сохранить tracker.json: ${/** @type {Error} */ (err).message}`);
    }
  }

  /**
   * Считает текущее «сейчас» один раз — все дальнейшие таймеры (подпись,
   * картинка, нотификатор) остаются когерентны в пределах тика.
   */
  async function buildData() {
    const now = Date.now();
    const events = await fetchEvents();
    if (icons) await icons.prepare(events);
    const { current, upcoming } = categorizeEvents(events, now);
    try {
      opts.onData?.(current, upcoming, now);
    } catch (err) {
      log.warn('onData-хук упал:', err);
    }
    return { current, upcoming, now, isEmpty: current.length === 0 && upcoming.length === 0 };
  }

  /** @param {Awaited<ReturnType<typeof buildData>>} data */
  async function renderMedia({ current, upcoming, now }) {
    const [imageBuffer, caption] = await Promise.all([
      generateRaidImage(current, upcoming, { now, ...(icons ? { icons: icons.get.bind(icons) } : {}) }),
      Promise.resolve(generateCaption(current, upcoming, { now })),
    ]);
    return { imageBuffer, caption };
  }

  async function sendInitialMessage() {
    const { imageBuffer, caption } = await renderMedia(await buildData());
    const result = await tg.sendPhoto(
      state.chatId,
      { source: imageBuffer },
      {
        caption: caption.text,
        caption_entities: caption.entities,
        ...(config.CAPTION_ABOVE_MEDIA ? { show_caption_above_media: true } : {}),
        ...(config.MESSAGE_THREAD_ID != null ? { message_thread_id: config.MESSAGE_THREAD_ID } : {}),
        disable_notification: true,
        reply_markup: keyboard,
      },
    );
    state.lastEditAt = Date.now();
    state.idle = false;
    log.info(`Сообщение отправлено: ${result.message_id}`);
    await persistTracker();
    try {
      await tg.pinChatMessage(state.chatId, result.message_id, { disable_notification: true });
      log.info('Сообщение закреплено');
    } catch (err) {
      const cls = classifyTelegramError(err);
      log.warn(`Не удалось закрепить: ${cls.kind} — ${cls.message}`);
    }
    return result.message_id;
  }

  /** @param {number} messageId */
  async function editMessage(messageId) {
    const data = await buildData();

    // Расписание пусто и было пустым — контент не меняется: не рендерим PNG
    // и не гоняем editMessageMedia (перезаливка картинки) впустую.
    if (data.isEmpty && state.idle && Date.now() - state.lastEditAt < IDLE_EDIT_INTERVAL_MS) {
      return;
    }

    const { imageBuffer, caption } = await renderMedia(data);
    await tg.editMessageMedia(
      state.chatId,
      messageId,
      undefined,
      {
        type: 'photo',
        media: { source: imageBuffer },
        caption: caption.text,
        caption_entities: caption.entities,
        ...(config.CAPTION_ABOVE_MEDIA ? { show_caption_above_media: true } : {}),
      },
      { reply_markup: keyboard },
    );
    state.idle = data.isEmpty;
    state.lastEditAt = Date.now();
  }

  async function runTick() {
    if (state.stopped || state.running) return;
    if (state.skipTicks > 0) { state.skipTicks--; return; }
    state.running = true;

    const promise = (async () => {
      try {
        if (state.messageId == null) {
          state.messageId = await sendInitialMessage();
          return;
        }
        await editMessage(state.messageId);
        state.updateCount++;
        if (state.updateCount % STATS_EVERY === 0) {
          log.info(`✓ ${state.updateCount} обновлений · msg=${state.messageId}`);
        }
      } catch (err) {
        await handleError(err);
      } finally {
        state.running = false;
      }
    })();

    state.activeTick = promise;
    try { await promise; } finally { state.activeTick = null; }
  }

  /**
   * Форс-обновление вне расписания (кнопка «Обновить»).
   * @returns {Promise<'ok'|'busy'>}
   */
  async function requestRefresh() {
    if (state.stopped || state.running) return 'busy';
    state.lastEditAt = 0; // сбрасываем idle-троттлинг: пользователь просил явно
    await runTick();
    return 'ok';
  }

  /** @param {unknown} err */
  async function handleError(err) {
    const cls = classifyTelegramError(err);
    switch (cls.kind) {
      case 'not_modified':
        return;
      case 'not_found':
        log.warn('Сообщение удалено — пересоздаём в следующем тике');
        state.messageId = null;
        return;
      case 'flood_wait': {
        const wait = Math.min(MAX_FLOOD_SLEEP_MS, (cls.retryAfter ?? 5) * 1000);
        log.warn(`Flood wait: спим ${wait}мс`);
        await sleep(wait);
        return;
      }
      case 'rate_limit':
        log.warn(`Rate limit — пропускаем ${RATE_LIMIT_SKIP_TICKS} тика`);
        state.skipTicks = RATE_LIMIT_SKIP_TICKS;
        return;
      case 'migrate':
        log.warn(`Чат мигрировал в супергруппу: ${state.chatId} → ${cls.migrateToChatId}. Обновите CHAT_ID в .env`);
        state.chatId = /** @type {number} */ (cls.migrateToChatId);
        state.messageId = null;
        return;
      case 'forbidden':
        log.error(`Forbidden: ${cls.message}`);
        return;
      case 'network':
        log.warn(`Сетевая ошибка: ${cls.message}`);
        return;
      default:
        log.error(`Ошибка обновления (${cls.kind}): ${cls.message}`);
    }
  }

  /**
   * Прогревает API с бэкоффом — бот не падает на старте, если MetaForge
   * временно недоступен, и не создаёт карточку с пустым расписанием.
   */
  async function warmUpApi() {
    for (let attempt = 1; ; attempt++) {
      try {
        await fetchEvents(true);
        return;
      } catch (err) {
        if (attempt >= INIT_API_ATTEMPTS) throw err;
        const delay = Math.min(30_000, 1_000 * 2 ** attempt);
        log.warn(`API недоступен (попытка ${attempt}/${INIT_API_ATTEMPTS}): `
          + `${/** @type {Error} */ (err).message} — повтор через ${delay}мс`);
        await sleep(delay);
      }
    }
  }

  /** Загружает сохранённое состояние карточки, если оно применимо. */
  async function tryRestoreTracker() {
    try {
      const saved = await readJsonFile(trackerFile, null);
      if (!saved || !Number.isFinite(saved.chatId) || !Number.isFinite(saved.messageId)) return false;
      state.chatId = saved.chatId;
      state.messageId = saved.messageId;
      log.info(`Восстановлена карточка: chat=${saved.chatId} msg=${saved.messageId}`);
      return true;
    } catch (err) {
      log.warn(`Не удалось прочитать tracker.json: ${/** @type {Error} */ (err).message}`);
      return false;
    }
  }

  async function init() {
    log.info('Инициализация…');
    await warmUpApi();
    log.info('API доступен');

    const restored = await tryRestoreTracker();
    if (!restored) {
      state.messageId = await sendInitialMessage();
    }

    state.timer = setInterval(() => {
      runTick().catch((e) => log.error('Непойманная ошибка тика:', e));
    }, config.UPDATE_INTERVAL * 1000);
    log.info(`Интервал обновления: ${config.UPDATE_INTERVAL}с`);
  }

  async function shutdown() {
    if (state.stopped) return;
    state.stopped = true;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    if (state.activeTick) {
      log.info('Дожидаемся завершения активного тика…');
      // Ограничиваем максимальное ожидание, чтобы не повиснуть на flood_wait и т.п.
      const timeout = sleep(SHUTDOWN_MAX_WAIT_MS).then(() => 'timeout');
      try {
        const winner = await Promise.race([
          state.activeTick.then(() => 'done', () => 'done'),
          timeout,
        ]);
        if (winner === 'timeout') log.warn(`Активный тик не завершился за ${SHUTDOWN_MAX_WAIT_MS}мс`);
      } catch { /* проглочено */ }
    }
    log.info('Остановлен');
  }

  return { init, shutdown, tick: runTick, requestRefresh };
}

module.exports = { createUpdater };
