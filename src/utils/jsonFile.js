'use strict';

/**
 * Мини-хелперы для JSON-файлов состояния: чтение с fallback и
 * атомарная запись (tmp + rename), чтобы сбой посреди записи
 * не оставил повреждённый файл.
 */

const fsp = require('node:fs/promises');

/**
 * Читает JSON-файл; при отсутствии/повреждении возвращает fallback.
 * @template T
 * @param {string} file
 * @param {T} fallback
 * @returns {Promise<T>}
 */
async function readJsonFile(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch (err) {
    const e = /** @type {NodeJS.ErrnoException} */ (err);
    if (e.code !== 'ENOENT') throw err; // повреждённый JSON и т.п. — наружу
    return fallback;
  }
}

/**
 * Атомарно записывает value как JSON.
 * @param {string} file
 * @param {unknown} value
 */
async function writeJsonFile(file, value) {
  const tmp = `${file}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fsp.rename(tmp, file);
}

module.exports = { readJsonFile, writeJsonFile };
