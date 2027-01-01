/**
 * @file Browser steps shared by the E2E suites and the store asset capture.
 */

import type { BrowserContext, Page, Worker } from '@playwright/test';

const FILE_ACCESS_TEST_FLAG = '--disable-extensions-file-access-check';
const NEW_INJECTION_BUTTON = '[data-testid="new-injection-btn"]';
const EDITOR_FIELD = {
    Site: '[data-testid="editor-site"]',
    JavaScript: '[data-testid="editor-js"]',
    Css: '[data-testid="editor-css"]',
} as const;
const EDITOR_SUBMIT = '[data-testid="editor-submit"]';

/**
 * Returns the Chromium flags that load one unpacked extension with file access.
 *
 * @param extensionPath Absolute path of the unpacked extension.
 */
export const getExtensionArgs = (extensionPath: string): string[] => {
    return [
        FILE_ACCESS_TEST_FLAG,
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
    ];
};

/**
 * Waits for the extension service worker and checks that it can read local files.
 *
 * @param context Browser context with the extension.
 *
 * @throws {Error} If the profile denies the extension file access.
 */
export const getExtensionWorker = async (context: BrowserContext): Promise<Worker> => {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
    const fileAccessAllowed = await worker.evaluate(() => {
        return chrome.extension.isAllowedFileSchemeAccess();
    });
    if (!fileAccessAllowed) {
        throw new Error('The isolated Chromium profile must allow extension file access');
    }
    return worker;
};

/**
 * Opens the editor of a new rule and fills it without submitting.
 *
 * @param optionsPage Options page handle.
 * @param site Hostname entered into the editor.
 * @param jsFileUrl Optional JavaScript file URL.
 * @param cssFileUrl Optional CSS file URL.
 */
export const fillRuleEditor = async (
    optionsPage: Page,
    site: string,
    jsFileUrl: string | null,
    cssFileUrl: string | null,
): Promise<void> => {
    await optionsPage.locator(NEW_INJECTION_BUTTON).click();
    await optionsPage.locator(EDITOR_FIELD.Site).fill(site);
    if (jsFileUrl) {
        await optionsPage.locator(EDITOR_FIELD.JavaScript).fill(jsFileUrl);
    }
    if (cssFileUrl) {
        await optionsPage.locator(EDITOR_FIELD.Css).fill(cssFileUrl);
    }
};

/**
 * Creates an injection rule through the options UI.
 *
 * @param optionsPage Options page handle.
 * @param site Hostname entered into the editor.
 * @param jsFileUrl Optional JavaScript file URL.
 * @param cssFileUrl Optional CSS file URL.
 */
export const createRule = async (
    optionsPage: Page,
    site: string,
    jsFileUrl: string | null,
    cssFileUrl: string | null,
): Promise<void> => {
    await fillRuleEditor(optionsPage, site, jsFileUrl, cssFileUrl);
    await optionsPage.locator(EDITOR_SUBMIT).click();
};
