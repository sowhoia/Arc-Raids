'use strict';

const config = require('../config');
const { fetchEvents } = require('../api/client');
const { categorizeEvents } = require('../api/categorize');
const { generateCaption } = require('../formatters/caption');
const { createRichText } = require('./richText');
const { trackerKeyboard, leadKeyboard, CB } = require('./keyboards');
const log = require('../utils/logger').child('Commands');

/**
 * @typedef {import('telegraf').Telegraf} Telegraf
 * @typedef {import('telegraf').Context} Context
 * @typedef {ReturnType<import('../services/subscribers').createSubscribersStore>} SubscribersStore
 */

/** Защита кнопки «Обновить» от спама: не чаще одного форс-тика в интервал. */
const REFRESH_COOLDOWN_MS = 5_000;

const NO_PREVIEW = Object.freeze({ link_preview_options: { is_disabled: true } });

/** Актуальный статус рейдов как rich-текст (для /now и inline mode). */
async function buildStatus(now = Date.now()) {
  const events = await fetchEvents();
  const { current, upcoming } = categorizeEvents(events, now);
  return { current, upcoming, rich: generateCaption(current, upcoming, { now }) };
}

/** Приветствие/справка для личных чатов. */
function buildHelp(botUsername) {
  const rt = createRichText();
  rt.bold('⚔️ ARC Raiders — трекер рейдов').nl(2);
  rt.text('Я слежу за рейдами и веду live-карточку в канале. Здесь умею:').nl(2);
  rt.code('/now').text(' — текущие и ближайшие рейды').nl();
  rt.code('/notify').text(' — напоминания в ЛС перед стартом рейда').nl();
  rt.code('/stop').text(' — отключить напоминания').nl(2);
  rt.italic('Совет: напишите ').code(`@${botUsername}`).italic(' в любом чате, чтобы отправить туда текущий статус рейдов.');
  return rt.build();
}

/**
 * Регистрирует команды, callback-кнопки и inline mode.
 *
 * @param {Telegraf} bot
 * @param {{
 *   subscribers: SubscribersStore,
 *   requestRefresh: () => Promise<'ok'|'busy'>,
 *   botUsername: string,
 * }} deps
 */
function registerHandlers(bot, deps) {
  const { subscribers, requestRefresh, botUsername } = deps;
  let lastRefreshAt = 0;

  bot.catch((err, ctx) => {
    log.error(`Ошибка обработчика (${ctx.updateType}):`, err);
  });

  /** @param {Context} ctx */
  const isPrivate = (ctx) => ctx.chat?.type === 'private';

  /** @param {Context} ctx */
  async function showNotifySettings(ctx) {
    const sub = ctx.from ? subscribers.get(ctx.from.id) : undefined;
    const currentMin = sub ? Math.round(sub.leadMs / 60_000) : null;
    const rt = createRichText();
    rt.bold('🔔 Напоминания о рейдах').nl(2);
    rt.text(sub
      ? `Сейчас напоминаю за ${currentMin} мин до старта.`
      : 'Выберите, за сколько минут до старта рейда присылать напоминание:');
    const { text, entities } = rt.build();
    await ctx.reply(text, { entities, ...NO_PREVIEW, reply_markup: leadKeyboard(currentMin) });
  }

  // ── /start (в т.ч. deep-link t.me/bot?start=notify) ──
  bot.start(async (ctx) => {
    if (!isPrivate(ctx)) return;
    if (ctx.payload === 'notify') {
      await showNotifySettings(ctx);
      return;
    }
    const { text, entities } = buildHelp(botUsername);
    await ctx.reply(text, { entities, ...NO_PREVIEW });
  });

  bot.help(async (ctx) => {
    const { text, entities } = buildHelp(botUsername);
    await ctx.reply(text, { entities, ...NO_PREVIEW });
  });

  // ── /now — статус по запросу ──
  bot.command('now', async (ctx) => {
    try {
      const { rich } = await buildStatus();
      await ctx.reply(rich.text, { entities: rich.entities, ...NO_PREVIEW });
    } catch (err) {
      log.warn('/now не удалось построить статус:', /** @type {Error} */ (err)?.message ?? err);
      await ctx.reply('⚠️ Расписание сейчас недоступно — попробуйте через минуту.', NO_PREVIEW).catch(() => {});
    }
  });

  // ── /notify и /stop — управление подписками (только личка) ──
  bot.command('notify', async (ctx) => {
    if (!isPrivate(ctx)) {
      await ctx.reply('Настройка напоминаний — в личных сообщениях:', {
        reply_markup: {
          inline_keyboard: [[{ text: '🔔 Открыть личку', url: `https://t.me/${botUsername}?start=notify` }]],
        },
      });
      return;
    }
    await showNotifySettings(ctx);
  });

  bot.command('stop', async (ctx) => {
    if (!isPrivate(ctx) || !ctx.from) return;
    const removed = subscribers.remove(ctx.from.id);
    await ctx.reply(removed ? '🔕 Напоминания отключены.' : 'Напоминания и не были включены.');
  });

  // ── Кнопка «Обновить» на карточке ──
  bot.action(CB.REFRESH, async (ctx) => {
    const now = Date.now();
    if (now - lastRefreshAt < REFRESH_COOLDOWN_MS) {
      await ctx.answerCbQuery('⏳ Только что обновлял — подождите пару секунд');
      return;
    }
    lastRefreshAt = now;
    const result = await requestRefresh();
    await ctx.answerCbQuery(result === 'ok' ? '✓ Обновлено' : '⏳ Уже обновляется');
  });

  // ── Выбор lead-времени ──
  bot.action(/^lead:(\d+|off)$/, async (ctx) => {
    if (!ctx.from) return;
    const value = ctx.match[1];

    if (value === 'off') {
      subscribers.remove(ctx.from.id);
      await ctx.answerCbQuery('🔕 Напоминания отключены');
      await ctx.editMessageReplyMarkup(leadKeyboard(null)).catch(() => {});
      return;
    }

    const min = Number(value);
    subscribers.set(ctx.from.id, { leadMs: min * 60_000, addedAt: Date.now() });
    log.info(`Подписка: user=${ctx.from.id}, за ${min} мин (всего ${subscribers.size})`);
    await ctx.answerCbQuery(`🔔 Напомню за ${min} мин до старта`);
    await ctx.editMessageReplyMarkup(leadKeyboard(min)).catch(() => {});
  });

  // ── Inline mode: @bot в любом чате → карточка статуса ──
  bot.on('inline_query', async (ctx) => {
    try {
      const now = Date.now();
      const { current, upcoming, rich } = await buildStatus(now);
      const title = current.length > 0
        ? `🟢 Сейчас: ${current.map((e) => config.EVENT_NAMES_RU[e.name] || e.name).join(', ')}`
        : '⚪ Нет активных рейдов';
      const description = upcoming.length > 0
        ? `Далее: ${upcoming.slice(0, 3).map((e) => config.EVENT_NAMES_RU[e.name] || e.name).join(', ')}`
        : 'Расписание пусто';
      // Превью результата — бейдж первого события из webp-иконок MetaForge.
      const thumbnailUrl = (current[0] ?? upcoming[0])?.icon;

      await ctx.answerInlineQuery([
        {
          type: 'article',
          id: 'raid-status',
          title,
          description,
          ...(thumbnailUrl ? { thumbnail_url: thumbnailUrl } : {}),
          input_message_content: {
            message_text: rich.text,
            entities: rich.entities,
            link_preview_options: { is_disabled: true },
          },
        },
      ], {
        cache_time: 15,
        button: { text: '🔔 Напоминания в ЛС', start_parameter: 'notify' },
      });
    } catch (err) {
      log.warn('inline_query не обработан:', err);
      // Query обязан получить ответ, иначе у пользователя виснет спиннер;
      // пустой результат без кеширования — честнее фейкового статуса.
      await ctx.answerInlineQuery([], { cache_time: 0 }).catch(() => {});
    }
  });
}

/**
 * Метаданные бота: команды по скоупам + описания.
 * Best-effort — сбой не должен мешать запуску.
 * @param {import('telegraf').Telegram} tg
 */
async function setupBotMeta(tg) {
  const privateCommands = [
    { command: 'now', description: 'Текущие и ближайшие рейды' },
    { command: 'notify', description: 'Напоминания перед стартом рейда' },
    { command: 'stop', description: 'Отключить напоминания' },
    { command: 'help', description: 'Справка' },
  ];
  const groupCommands = [
    { command: 'now', description: 'Текущие и ближайшие рейды' },
    { command: 'notify', description: 'Напоминания перед стартом рейда' },
  ];
  try {
    await tg.setMyCommands(privateCommands, { scope: { type: 'all_private_chats' } });
    await tg.setMyCommands(groupCommands, { scope: { type: 'all_group_chats' } });
    await tg.callApi('setMyShortDescription', {
      short_description: 'Live-трекер рейдов ARC Raiders: карточка со статусом, локальное время, напоминания в ЛС.',
    });
    await tg.callApi('setMyDescription', {
      description: 'Слежу за рейдами ARC Raiders: веду live-карточку с активными и предстоящими событиями, '
        + 'показываю время в вашем часовом поясе и присылаю напоминание в ЛС перед стартом. '
        + 'Наберите @имя_бота в любом чате, чтобы поделиться статусом.',
    });
    log.info('Команды и описания бота установлены');
  } catch (err) {
    log.warn('Не удалось установить метаданные бота:', /** @type {Error} */ (err)?.message ?? err);
  }
}

module.exports = { registerHandlers, setupBotMeta, buildStatus };
