/**
 * @file Renders every frame of assets.html to its store asset, headless.
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

import { STORE_ASSETS_PATH } from './paths';

/**
 * Store asset file of each frame id. Screenshot names sort in upload order.
 */
const OUTPUTS = {
    'slide-1-result': 'screenshots/slide-1-result.png',
    'slide-2-new-rule': 'screenshots/slide-2-new-rule.png',
    'slide-3-edit-reload': 'screenshots/slide-3-edit-reload.png',
    'slide-4-popup': 'screenshots/slide-4-popup.png',
    'slide-5-rules-dark': 'screenshots/slide-5-rules-dark.png',
    'small-tile-440x280': 'small-promo-tile.png',
    'marquee-1400x560': 'marquee-promo-tile.png',
};

/**
 * Renders all frames at their exact size.
 *
 * @throws {Error} If an image referenced by assets.html is missing.
 */
async function main(): Promise<void> {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
        await page.goto(pathToFileURL(path.join(import.meta.dirname, 'assets.html')).href);
        const missing = await page.locator('img').evaluateAll((images) => (images as HTMLImageElement[])
            .filter((image) => image.naturalWidth === 0)
            .map((image) => image.getAttribute('src')));
        if (missing.length) {
            throw new Error(`Missing images, run "pnpm store:capture" first: ${missing.join(', ')}`);
        }
        for (const [id, file] of Object.entries(OUTPUTS)) {
            await page.locator(`#${id}`).screenshot({ path: path.join(STORE_ASSETS_PATH, file) });
            console.log(file);
        }
    } finally {
        await browser.close();
    }
}

await main();
