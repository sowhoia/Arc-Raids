'use strict';

/**
 * @typedef {import('../types').TelegramErrorKind}        TelegramErrorKind
 * @typedef {import('../types').ClassifiedTelegramError}  ClassifiedTelegramError
 */

/**
 * Классифицирует ошибки Telegraf/Telegram Bot API.
 * @param {unknown} err
 * @returns {ClassifiedTelegramError}
 */
function classifyTelegramError(err) {
  const e = /** @type {any} */ (err) || {};
  const description = String(e.description || e.message || '');
  const code = typeof e.code === 'number' ? e.code : undefined;
  const retryAfter = Number(e.parameters?.retry_after ?? e.response?.parameters?.retry_after) || undefined;

  const lc = description.toLowerCase();

  if (lc.includes('message is not modified')) {
    return { kind: 'not_modified', message: description, code };
  }
  if (lc.includes('message to edit not found') || lc.includes('message not found') || lc.includes('message_id_invalid')) {
    return { kind: 'not_found', message: description, code };
  }
  if (lc.includes('flood') || retryAfter) {
    return { kind: 'flood_wait', retryAfter, message: description, code };
  }
  if (code === 429 || lc.includes('too many requests')) {
    return { kind: 'rate_limit', retryAfter, message: description, code };
  }
  if (code === 403 || lc.includes('forbidden')) {
    return { kind: 'forbidden', message: description, code };
  }
  const migrateToChatId = Number(
    e.parameters?.migrate_to_chat_id ?? e.response?.parameters?.migrate_to_chat_id,
  ) || undefined;
  if (migrateToChatId) {
    return { kind: 'migrate', migrateToChatId, message: description, code };
  }
  if (code === 400 || lc.includes('bad request')) {
    return { kind: 'bad_request', message: description, code };
  }
  if (e.code && ['ECONNRESET', 'ETIMEDOUT', 'ECONNABORTED', 'ENETUNREACH', 'EAI_AGAIN'].includes(e.code)) {
    return { kind: 'network', message: description };
  }
  return { kind: 'unknown', message: description, code };
}

module.exports = { classifyTelegramError };
