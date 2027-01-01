/**
 * @file Captures real extension UI and real injection results for the store assets, headless.
 */

import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
    chromium,
    expect,
    type BrowserContext,
    type Page,
} from '@playwright/test';

import {
    createRule,
    fillRuleEditor,
    getExtensionArgs,
    getExtensionWorker,
} from '../../tests/e2e/extension';

import { CAPTURES_PATH, EXTENSION_PATH } from './paths';

const DEMO_PATH = path.join(import.meta.dirname, 'demo');

/**
 * Folder holding the demo rule files. The rule editor shows these paths, so the location has to be neutral,
 * and it has to be real because the extension checks that every rule file is readable.
 */
const CODE_PATH = '/Users/Shared/code';
const DEMO_HOST = 'staging.demo-shop.example';
const DEMO_URL = `http://${DEMO_HOST}`;
const PROFILE_PREFIX = 'kode-injector-store-profile-';
const ACTION_TIMEOUT_MS = 8000;
const SETTLE_MS = 500;
const LOOPBACK_ADDRESS = '127.0.0.1';

/**
 * Fixed popup width from popup-app.pcss.
 */
const POPUP_WIDTH = 340;
const POPUP_INITIAL_HEIGHT = 420;

const RULE_ROW = '[data-testid="rule-row"]';
const STOCK_BADGE = '.stock-badge';

const SHOP_JS = 'shop/stock-badges.js';
const SHOP_CSS = 'shop/dark.css';

/**
 * Color scheme emulated by a capture session.
 */
enum ColorScheme {
    Light = 'light',
    Dark = 'dark',
}

/**
 * Demo injection rule. File paths are relative to the demo code folder.
 */
interface Rule {
    /**
     * Hostname of the rule.
     */
    site: string;

    /**
     * JavaScript file of the rule.
     */
    jsPath?: string;

    /**
     * CSS file of the rule.
     */
    cssPath?: string;

    /**
     * Whether the rule is switched off after creation.
     */
    disabled?: boolean;
}

const SHOP_RULE: Rule = { site: DEMO_HOST, jsPath: SHOP_JS, cssPath: SHOP_CSS };

const OTHER_RULES: Rule[] = [
    {
        site: 'admin.example.com',
        jsPath: 'admin/fill-forms.js',
        cssPath: 'admin/compact.css',
        disabled: true,
    },
    { site: 'docs.example.com', cssPath: 'docs/wide-layout.css' },
    { site: 'localhost', jsPath: 'app/debug-panel.js', cssPath: 'app/grid.css' },
    { site: 'blog.example.com', cssPath: 'blog/typography.css' },
];

/**
 * Headless browser with the extension loaded.
 */
interface Session {
    /**
     * Persistent context of a temporary profile.
     */
    context: BrowserContext;

    /**
     * Identifier of the loaded extension.
     */
    extensionId: string;
}

/**
 * Name, browser window and captures of a session.
 */
interface SessionOptions {
    /**
     * Session name used in error messages.
     */
    name: string;

    /**
     * Viewport width in CSS pixels.
     */
    width: number;

    /**
     * Viewport height in CSS pixels.
     */
    height: number;

    /**
     * Device scale factor.
     */
    scale: number;

    /**
     * Preferred color scheme.
     */
    colorScheme: ColorScheme;

    /**
     * Takes the captures of the session.
     *
     * @param session Browser session with the extension loaded.
     */
    run: (session: Session) => Promise<void>;
}

/**
 * Turns a demo file path into the `file:` URL that a rule stores.
 *
 * @param file Path relative to the demo code folder.
 *
 * @returns File URL of the demo file, or null if the rule has no such file.
 */
const codeUrl = (file: string | undefined): string | null => {
    return file ? pathToFileURL(path.join(CODE_PATH, file)).href : null;
};

/**
 * Creates the demo code folder. Fails on an existing folder, so that only a folder created here is ever removed.
 *
 * @throws {Error} If the folder already exists or cannot be created.
 */
const createCodeFolder = async (): Promise<void> => {
    try {
        await fs.mkdir(CODE_PATH);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
            throw error;
        }
        throw new Error(
            `${CODE_PATH} already exists. If an interrupted capture left it there, delete it and try again.`,
            { cause: error },
        );
    }
};

/**
 * Creates the demo rule files. Only the two files of the shop rule do anything.
 */
const writeRuleFiles = async (): Promise<void> => {
    for (const file of OTHER_RULES.flatMap((rule) => [rule.jsPath, rule.cssPath])) {
        if (file) {
            const target = path.join(CODE_PATH, file);
            await fs.mkdir(path.dirname(target), { recursive: true });
            await fs.writeFile(target, '/* demo */\n');
        }
    }
    for (const file of [SHOP_JS, SHOP_CSS]) {
        const target = path.join(CODE_PATH, file);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.copyFile(path.join(DEMO_PATH, path.basename(file)), target);
    }
};

/**
 * Creates rules through the options page, as a user would.
 *
 * @param session Browser session with the extension loaded.
 * @param rules Rules to create.
 *
 * @returns The options page.
 */
const createRules = async (session: Session, rules: Rule[]): Promise<Page> => {
    const page = await session.context.newPage();
    await page.goto(`chrome-extension://${session.extensionId}/options.html`);
    for (const rule of rules) {
        await createRule(page, rule.site, codeUrl(rule.jsPath), codeUrl(rule.cssPath));
        const row = page.locator(RULE_ROW).filter({ hasText: rule.site });
        await expect(row).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        if (rule.disabled) {
            await row.locator('.mantine-Switch-track').click();
            await expect(row.getByRole('switch')).not.toBeChecked();
        }
    }
    return page;
};

/**
 * Saves a screenshot of the page once the pointer is out of the way and transitions have ended.
 *
 * @param page Page to capture.
 * @param name Capture name, used by assets.html.
 */
const capture = async (page: Page, name: string): Promise<void> => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: path.join(CAPTURES_PATH, `${name}.png`) });
    console.log(name);
};

/**
 * Captures the demo page before and after injection, then the popup.
 *
 * @param session Browser session with the extension loaded.
 */
const captureDemoPage = async (session: Session): Promise<void> => {
    const page = await session.context.newPage();
    const body = page.locator('body');
    await page.goto(DEMO_URL);
    const originalBackground = await body.evaluate((element) => getComputedStyle(element).backgroundColor);
    await capture(page, 'page-before');

    const options = await createRules(session, [SHOP_RULE]);
    await page.reload();
    await expect(page.locator(STOCK_BADGE)).toHaveCount(await page.locator('.card').count());
    await expect(body).not.toHaveCSS('background-color', originalBackground);
    await capture(page, 'page-after');

    await options.locator('[data-testid="rule-menu"]').click();
    const jsToggle = options.locator('[data-testid="rule-file-toggle-jsPath"]');
    await jsToggle.click();
    await expect(jsToggle).toHaveAttribute('aria-checked', 'false');
    await page.goto(DEMO_URL);
    await expect(body).not.toHaveCSS('background-color', originalBackground);
    await expect(page.locator(STOCK_BADGE)).toHaveCount(0);
    await capture(page, 'page-css-only');

    const popup = await session.context.newPage();
    await popup.setViewportSize({ width: POPUP_WIDTH, height: POPUP_INITIAL_HEIGHT });
    // The popup is opened in a tab, so its active tab query has to be pointed at the demo page.
    await popup.addInitScript((url) => {
        if (!globalThis.chrome?.tabs?.query) {
            return;
        }
        const queryTabs = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = ((_info: chrome.tabs.QueryInfo, callback?: (tabs: chrome.tabs.Tab[]) => void) => {
            const matches = queryTabs({}).then((tabs) => tabs.filter((tab) => tab.url?.startsWith(url)));
            if (!callback) {
                return matches;
            }
            void matches.then(callback);
            return undefined;
        }) as typeof chrome.tabs.query;
    }, DEMO_URL);
    await popup.goto(`chrome-extension://${session.extensionId}/popup.html`);
    await expect(popup.locator('[data-testid="popup-rules-list"]')).toBeVisible();
    const height = await popup.locator('.popup-app').evaluate((app) => Math.ceil(app.getBoundingClientRect().height));
    await popup.setViewportSize({ width: POPUP_WIDTH, height });
    await capture(popup, 'popup');
};

/**
 * Captures the rules list in the dark theme.
 *
 * @param session Browser session with the extension loaded.
 */
const captureRules = async (session: Session): Promise<void> => {
    const rules = [SHOP_RULE, ...OTHER_RULES];
    const options = await createRules(session, rules);
    await options.reload();
    await expect(options.locator(RULE_ROW)).toHaveCount(rules.length);
    await capture(options, 'rules-dark');
};

/**
 * Captures the filled form of a new rule.
 *
 * @param session Browser session with the extension loaded.
 */
const captureEditor = async (session: Session): Promise<void> => {
    const options = await createRules(session, OTHER_RULES);
    await fillRuleEditor(options, SHOP_RULE.site, codeUrl(SHOP_RULE.jsPath), codeUrl(SHOP_RULE.cssPath));
    await capture(options, 'editor-light');
};

/**
 * Browser window of each capture session and the screens taken in it.
 */
const SESSIONS: SessionOptions[] = [
    {
        name: 'demo page and popup',
        width: 1280,
        height: 740,
        scale: 3,
        colorScheme: ColorScheme.Light,
        run: captureDemoPage,
    },
    {
        name: 'rules list',
        width: 890,
        height: 465,
        scale: 2.88,
        colorScheme: ColorScheme.Dark,
        run: captureRules,
    },
    {
        name: 'rule editor',
        width: 985,
        height: 514,
        scale: 2.6,
        colorScheme: ColorScheme.Light,
        run: captureEditor,
    },
];

/**
 * Collects the errors of rejected promises.
 *
 * @param results Settled promises.
 *
 * @returns Rejection reasons.
 */
const getErrors = (results: PromiseSettledResult<unknown>[]): unknown[] => {
    return results.flatMap((result) => (result.status === 'rejected' ? [result.reason as unknown] : []));
};

/**
 * Serves the demo page and captures every screen used by assets.html.
 *
 * @throws {Error} If the demo code folder already exists, a capture fails or the cleanup fails.
 */
const main = async (): Promise<void> => {
    const html = await fs.readFile(path.join(DEMO_PATH, 'index.html'));
    const server = http.createServer((_request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(html);
    });
    const contexts: BrowserContext[] = [];
    const errors: unknown[] = [];

    await createCodeFolder();
    const temporaryPaths = [CODE_PATH];

    try {
        await writeRuleFiles();
        // Captures of an earlier run must not fill in for the ones that fail now.
        await fs.rm(CAPTURES_PATH, { recursive: true, force: true });
        await fs.mkdir(CAPTURES_PATH, { recursive: true });
        server.listen(0, LOOPBACK_ADDRESS);
        await once(server, 'listening');
        const address = server.address();
        if (!address || typeof address === 'string') {
            throw new Error('The demo server has no port');
        }

        const runSession = async (options: SessionOptions): Promise<void> => {
            const profilePath = await fs.mkdtemp(path.join(os.tmpdir(), PROFILE_PREFIX));
            temporaryPaths.push(profilePath);
            const context = await chromium.launchPersistentContext(profilePath, {
                channel: 'chromium',
                headless: true,
                viewport: { width: options.width, height: options.height },
                deviceScaleFactor: options.scale,
                colorScheme: options.colorScheme,
                locale: 'en-US',
                args: [
                    ...getExtensionArgs(EXTENSION_PATH),
                    '--lang=en-US',
                    `--host-resolver-rules=MAP ${DEMO_HOST}:80 ${LOOPBACK_ADDRESS}:${address.port}`,
                ],
            });
            contexts.push(context);
            context.setDefaultTimeout(ACTION_TIMEOUT_MS);
            const worker = await getExtensionWorker(context);
            await options.run({ context, extensionId: new URL(worker.url()).hostname });
        };

        errors.push(...getErrors(await Promise.allSettled(SESSIONS.map(async (options) => {
            try {
                await runSession(options);
            } catch (error) {
                throw new Error(`Capture session "${options.name}" failed`, { cause: error });
            }
        }))));
    } catch (error) {
        errors.push(error);
    }

    // Every step runs even if an earlier one fails: a leftover code folder blocks the next run.
    errors.push(...getErrors(await Promise.allSettled(contexts.map((context) => context.close()))));
    server.close();
    errors.push(...getErrors(await Promise.allSettled(
        temporaryPaths.map((target) => fs.rm(target, { recursive: true, force: true })),
    )));

    if (errors.length) {
        throw new AggregateError(errors, 'Store capture failed');
    }
};

await main();
