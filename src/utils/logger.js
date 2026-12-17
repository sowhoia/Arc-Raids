'use strict';

/**
 * @typedef {'debug'|'info'|'warn'|'error'} LogLevel
 * @typedef {{ debug: (...a:unknown[])=>void, info: (...a:unknown[])=>void, warn: (...a:unknown[])=>void, error: (...a:unknown[])=>void, child: (tag:string)=>Logger }} Logger
 */

const LEVELS = Object.freeze({ debug: 10, info: 20, warn: 30, error: 40 });

const envLevel = String(process.env.LOG_LEVEL || 'info').toLowerCase();
const ACTIVE = LEVELS[envLevel] ?? LEVELS.info;

const SINKS = Object.freeze({
  debug: console.log,
  info: console.log,
  warn: console.warn,
  error: console.error,
});

/**
 * @param {LogLevel} level
 * @param {string} tag
 * @param {unknown[]} args
 */
function emit(level, tag, args) {
  if (LEVELS[level] < ACTIVE) return;
  const ts = new Date().toISOString();
  SINKS[level](`${ts} [${level.toUpperCase()}] [${tag}]`, ...args);
}

/**
 * @param {string} tag
 * @returns {Logger}
 */
function child(tag) {
  return {
    debug: (...a) => emit('debug', tag, a),
    info: (...a) => emit('info', tag, a),
    warn: (...a) => emit('warn', tag, a),
    error: (...a) => emit('error', tag, a),
    child: (sub) => child(`${tag}:${sub}`),
  };
}

module.exports = { child, LEVELS };
