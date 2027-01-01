/**
 * @file
 */

import { STORAGE_KEYS } from '../../src/app/common/constants';

import { createRule } from './extension';
import { expect, test } from './fixtures';

import type { Page, Worker } from '@playwright/test';

const RULE_ROW = '[data-testid="rule-row"]';
const RULE_CHIP = '.chip';
const INJECTED_STYLE = 'style[data-source="Kode Injector"]';
const JS_MARKER_ATTRIBUTE = 'data-kode-injector-e2e-js';
const JS_MARKER_VALUE = 'injected';
const CSS_MARKER_PROPERTY = '--kode-injector-e2e-css';
const CSS_MARKER_VALUE = 'injected';
const SETTLED_ATTRIBUTE = 'data-kode-injector-e2e-settled';
const SETTLED_VALUE = 'true';

/**
 * Reads the persisted injection count from extension storage.
 *
 * @param serviceWorker Extension service worker handle.
 *
 * @returns Number of persisted injection rules.
 */
const getStoredInjectionCount = async (
    serviceWorker: Worker,
): Promise<number> => {
    return serviceWorker.evaluate(async (storageKey) => {
        const stored = await chrome.storage.local.get(storageKey);
        const state = stored[storageKey] as { injections?: unknown[] } | undefined;
        return state?.injections?.length ?? 0;
    }, STORAGE_KEYS.INJECTIONS);
};

/**
 * Reads the CSS marker custom property from a page.
 *
 * @param page Target page handle.
 *
 * @returns Trimmed marker value.
 */
const getCssMarker = async (page: Page): Promise<string> => {
    return page.evaluate((propertyName) => {
        return window.getComputedStyle(document.documentElement)
            .getPropertyValue(propertyName)
            .trim();
    }, CSS_MARKER_PROPERTY);
};

test('injects local JavaScript and CSS only into the matching hostname', async ({
    context,
    extensionId,
    serviceWorker,
    testSite,
}) => {
    const optionsPage = await context.newPage();
    await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);

    await createRule(
        optionsPage,
        testSite.matchingHostname,
        testSite.javaScriptFileUrl,
        testSite.cssFileUrl,
    );

    const injectionRow = optionsPage.locator(RULE_ROW).filter({
        hasText: testSite.matchingHostname,
    });
    await expect(injectionRow).toHaveCount(1);
    await expect(injectionRow.locator(RULE_CHIP)).toHaveCount(2);

    await expect.poll(async () => getStoredInjectionCount(serviceWorker)).toBe(1);

    await optionsPage.reload();
    await expect(injectionRow).toHaveCount(1);

    const matchingPage = await context.newPage();
    await matchingPage.goto(testSite.matchingUrl, { waitUntil: 'load' });
    await expect(matchingPage.locator('html')).toHaveAttribute(
        JS_MARKER_ATTRIBUTE,
        JS_MARKER_VALUE,
    );
    await expect.poll(async () => getCssMarker(matchingPage)).toBe(CSS_MARKER_VALUE);
    await expect(matchingPage.locator(INJECTED_STYLE)).toHaveCount(1);

    const nonMatchingPage = await context.newPage();
    await nonMatchingPage.goto(testSite.nonMatchingUrl, { waitUntil: 'load' });
    await expect(nonMatchingPage.locator('html')).toHaveAttribute(
        SETTLED_ATTRIBUTE,
        SETTLED_VALUE,
    );
    await expect(nonMatchingPage.locator('html')).not.toHaveAttribute(
        JS_MARKER_ATTRIBUTE,
        JS_MARKER_VALUE,
    );
    expect(await getCssMarker(nonMatchingPage)).toBe('');
    await expect(nonMatchingPage.locator(INJECTED_STYLE)).toHaveCount(0);
});

test('injects a CSS-only rule without executing any JavaScript', async ({
    context,
    extensionId,
    serviceWorker,
    testSite,
}) => {
    const optionsPage = await context.newPage();
    await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);

    await createRule(optionsPage, testSite.matchingHostname, null, testSite.cssFileUrl);

    const injectionRow = optionsPage.locator(RULE_ROW).filter({
        hasText: testSite.matchingHostname,
    });
    await expect(injectionRow).toHaveCount(1);
    await expect(injectionRow.locator(RULE_CHIP)).toHaveCount(1);

    await expect.poll(async () => getStoredInjectionCount(serviceWorker)).toBe(1);

    const matchingPage = await context.newPage();
    await matchingPage.goto(testSite.matchingUrl, { waitUntil: 'load' });
    await expect.poll(async () => getCssMarker(matchingPage)).toBe(CSS_MARKER_VALUE);
    await expect(matchingPage.locator(INJECTED_STYLE)).toHaveCount(1);
    await expect(matchingPage.locator('html')).toHaveAttribute(
        SETTLED_ATTRIBUTE,
        SETTLED_VALUE,
    );
    await expect(matchingPage.locator('html')).not.toHaveAttribute(
        JS_MARKER_ATTRIBUTE,
        JS_MARKER_VALUE,
    );
});
