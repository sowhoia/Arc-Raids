'use strict';

const path = require('node:path');
const { Telegraf } = require('telegraf');
const config = require('./config');
const { createUpdater } = require('./services/updater');
const { createSubscribersStore } = require('./services/subscribers');
const { createNotifier } = require('./services/notifier');
const { createIconService } = require('./services/icons');
const { registerHandlers, setupBotMeta } = require('./telegram/commands');
const log = require('./utils/logger').child('Bot');
const { version } = require('../package.json');

const SHUTDOWN_HARD_TIMEOUT_MS = 5_000;

async function main() {
  log.info(`🤖 ARC Raiders Bot v${version}`);

  const bot = new Telegraf(config.BOT_TOKEN);

  // getMe до launch: username нужен для deep-link кнопок и матчинга
  // команд вида /now@bot ещё до старта polling.
  const me = await bot.telegram.getMe();
  bot.botInfo = me;
  log.info(`Бот: @${me.username}`);

  const subscribers = createSubscribersStore(path.join(config.DATA_DIR, 'subscribers.json'));
  await subscribers.init();

  const icons = createIconService(path.join(config.DATA_DIR, 'icons'));
  const notifier = createNotifier(bot.telegram, subscribers);
  const updater = createUpdater(bot, {
    botUsername: me.username,
    icons,
    onData: (_current, upcoming, now) => notifier.check(upcoming, now),
  });

  registerHandlers(bot, {
    subscribers,
    requestRefresh: updater.requestRefresh,
    botUsername: me.username,
  });

  let shuttingDown = false;
  /** @param {NodeJS.Signals} signal */
  const onSignal = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info(`Получен сигнал ${signal} — graceful shutdown`);

    // Жёсткий предохранитель: если что-то залипло — выходим принудительно.
    const hardKill = setTimeout(() => {
      log.error(`Shutdown превысил ${SHUTDOWN_HARD_TIMEOUT_MS}мс — exit(1)`);
      process.exit(1);
    }, SHUTDOWN_HARD_TIMEOUT_MS);
    hardKill.unref();

    updater.shutdown()
      .catch((e) => log.error('Ошибка shutdown:', e))
      .then(() => subscribers.flush())
      .catch((e) => log.error('Ошибка сохранения подписчиков:', e))
      .finally(() => {
        try { bot.stop(signal); } catch (e) { log.warn('bot.stop:', e); }
        clearTimeout(hardKill);
      });
  };
  process.once('SIGINT', () => onSignal('SIGINT'));
  process.once('SIGTERM', () => onSignal('SIGTERM'));

  bot.launch(() => log.info('Polling запущен')).catch((e) => log.error('Ошибка polling:', e));

  await setupBotMeta(bot.telegram);
  await updater.init();
  log.info('Готов к работе');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Фатальная ошибка:', err);
  process.exit(1);
});
