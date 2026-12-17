'use strict';

require('dotenv').config();

const { MAP_COLORS, MAP_NAMES_RU } = require('./maps');
const { EVENT_NAMES_RU, EVENT_ICONS } = require('./events');

/**
 * @typedef {Readonly<{
 *   BOT_TOKEN: string,
 *   CHAT_ID: number,
 *   MESSAGE_THREAD_ID: number|undefined,
 *   API_URL: string,
 *   UPDATE_INTERVAL: number,
 *   API_REFRESH_INTERVAL: number,
 *   LOG_LEVEL: string,
 *   DATA_DIR: string,
 *   CAPTION_ABOVE_MEDIA: boolean,
 *   MAP_COLORS: typeof MAP_COLORS,
 *   MAP_NAMES_RU: typeof MAP_NAMES_RU,
 *   EVENT_NAMES_RU: typeof EVENT_NAMES_RU,
 *   EVENT_ICONS: typeof EVENT_ICONS,
 * }>} AppConfig
 */

/**
 * @param {string} name
 * @param {number} fallback
 * @param {number} min
 */
function readBoundedInt(name, fallback, min) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const v = Number(raw);
  if (!Number.isFinite(v)) {
    console.error(`❌ ${name} должен быть числом, получено: "${raw}"`);
    process.exit(1);
  }
  if (v < min) {
    console.error(`❌ ${name} должен быть >= ${min}, получено: ${v}`);
    process.exit(1);
  }
  return v;
}

const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
if (!BOT_TOKEN) {
  console.error('❌ BOT_TOKEN не указан! Создайте .env файл (см. .env.example)');
  process.exit(1);
}

const chatRaw = process.env.CHAT_ID;
const CHAT_ID = Number(chatRaw);
if (!chatRaw || !Number.isFinite(CHAT_ID)) {
  console.error('❌ CHAT_ID не указан или не число! Создайте .env файл (см. .env.example)');
  process.exit(1);
}

// Опционально: id топика форум-супергруппы, куда постить карточку.
const threadRaw = process.env.MESSAGE_THREAD_ID;
const MESSAGE_THREAD_ID = threadRaw ? Number(threadRaw) : undefined;
if (threadRaw && !Number.isFinite(MESSAGE_THREAD_ID)) {
  console.error(`❌ MESSAGE_THREAD_ID должен быть числом, получено: "${threadRaw}"`);
  process.exit(1);
}

/** @param {string} name @param {boolean} fallback */
function readBool(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

/** @type {AppConfig} */
const config = Object.freeze({
  BOT_TOKEN,
  CHAT_ID,
  MESSAGE_THREAD_ID,
  API_URL: process.env.API_URL || 'https://metaforge.app/api/arc-raiders/events-schedule',
  UPDATE_INTERVAL: readBoundedInt('UPDATE_INTERVAL', 5, 2),
  API_REFRESH_INTERVAL: readBoundedInt('API_REFRESH_INTERVAL', 2, 1),
  LOG_LEVEL: String(process.env.LOG_LEVEL || 'info').toLowerCase(),
  DATA_DIR: String(process.env.DATA_DIR || 'data'),
  CAPTION_ABOVE_MEDIA: readBool('CAPTION_ABOVE_MEDIA', false),
  MAP_COLORS,
  MAP_NAMES_RU,
  EVENT_NAMES_RU,
  EVENT_ICONS,
});

module.exports = config;
