/**
 * @file About tab of the options page, opened through its deep link.
 */

import { OPTIONS_QUERY_PARAMS, OPTIONS_TABS } from '../../src/app/common/constants';

import { expect, test } from './fixtures';

const ABOUT_VIEW = '[data-testid="about-view"]';
const ABOUT_VERSION = '[data-testid="about-version"]';

test('deep link opens the About tab with the installed extension version', async ({
    context,
    extensionId,
    serviceWorker,
}) => {
    const installedVersion = await serviceWorker.evaluate(() => {
        return chrome.runtime.getManifest().version;
    });

    const optionsPage = await context.newPage();
    await optionsPage.goto(
        `chrome-extension://${extensionId}/options.html?${OPTIONS_QUERY_PARAMS.TAB}=${OPTIONS_TABS.ABOUT}`,
    );

    await expect(optionsPage.locator(ABOUT_VIEW)).toBeVisible();
    await expect(optionsPage.locator(ABOUT_VERSION)).toContainText(installedVersion);
    await expect(optionsPage).not.toHaveURL(/\?/);
});
