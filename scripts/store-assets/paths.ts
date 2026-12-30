/**
 * @file Locations shared by the store asset scripts.
 */

import path from 'node:path';

const ROOT_PATH = path.resolve(import.meta.dirname, '../..');

/**
 * Unpacked Chrome release build whose UI is captured.
 */
export const EXTENSION_PATH = path.join(ROOT_PATH, 'build/release/chrome');

/**
 * Intermediate screenshots. assets.html references this folder.
 */
export const CAPTURES_PATH = path.join(ROOT_PATH, 'build/store-assets/captures');

/**
 * Committed store assets.
 */
export const STORE_ASSETS_PATH = path.join(ROOT_PATH, 'assets/store');
