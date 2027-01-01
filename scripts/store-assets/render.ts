/**
 * @file Renders every frame of assets.html to its store asset, headless.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

import { STORE_ASSETS_PATH } from './paths';

/**
 * Image size in pixels.
 */
interface Size {
    /**
     * Image width.
     */
    width: number;

    /**
     * Image height.
     */
    height: number;
}

/**
 * Store asset rendered from one frame.
 */
interface Output {
    /**
     * File path relative to the store assets folder.
     */
    file: string;

    /**
     * Size required by the Chrome Web Store.
     */
    size: Size;
}

const SCREENSHOT_SIZE: Size = { width: 1280, height: 800 };
const SMALL_TILE_SIZE: Size = { width: 440, height: 280 };
const MARQUEE_SIZE: Size = { width: 1400, height: 560 };

/**
 * Store asset of each frame id. Screenshot names sort in upload order.
 */
const OUTPUTS: Record<string, Output> = {
    'slide-1-result': { file: 'screenshots/slide-1-result.png', size: SCREENSHOT_SIZE },
    'slide-2-new-rule': { file: 'screenshots/slide-2-new-rule.png', size: SCREENSHOT_SIZE },
    'slide-3-edit-reload': { file: 'screenshots/slide-3-edit-reload.png', size: SCREENSHOT_SIZE },
    'slide-4-popup': { file: 'screenshots/slide-4-popup.png', size: SCREENSHOT_SIZE },
    'slide-5-rules-dark': { file: 'screenshots/slide-5-rules-dark.png', size: SCREENSHOT_SIZE },
    'small-tile-440x280': { file: 'small-promo-tile.png', size: SMALL_TILE_SIZE },
    'marquee-1400x560': { file: 'marquee-promo-tile.png', size: MARQUEE_SIZE },
};

// Width and height are the first two fields of the IHDR chunk, which always opens a PNG.
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;

/**
 * Checks a rendered PNG against the size that the store accepts.
 *
 * @param png Rendered image.
 * @param output Expected store asset.
 *
 * @throws {Error} If the size differs.
 */
const assertSize = (png: Buffer, output: Output): void => {
    const { file, size } = output;
    const width = png.readUInt32BE(PNG_WIDTH_OFFSET);
    const height = png.readUInt32BE(PNG_HEIGHT_OFFSET);
    if (width !== size.width || height !== size.height) {
        throw new Error(`${file} is ${width}x${height}, the store needs ${size.width}x${size.height}`);
    }
};

/**
 * Renders all frames at their exact size.
 *
 * @throws {Error} If an image referenced by assets.html is missing or a frame has the wrong size.
 */
const main = async (): Promise<void> => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
        await page.goto(pathToFileURL(path.join(import.meta.dirname, 'assets.html')).href);
        const missing = await page.locator('img').evaluateAll((images: HTMLImageElement[]) => images
            .filter((image) => image.naturalWidth === 0)
            .map((image) => image.getAttribute('src')));
        if (missing.length) {
            throw new Error(`Missing images, run "pnpm store:capture" first: ${missing.join(', ')}`);
        }
        for (const [id, output] of Object.entries(OUTPUTS)) {
            const png = await page.locator(`#${id}`).screenshot();
            assertSize(png, output);
            await fs.writeFile(path.join(STORE_ASSETS_PATH, output.file), png);
            console.log(output.file);
        }
    } finally {
        await browser.close();
    }
};

await main();
