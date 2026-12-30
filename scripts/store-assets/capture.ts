/**
 * @file Captures real extension UI and real injection results for the store assets, headless.
 */

import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
    chromium,
    type BrowserContext,
    type Page,
} from '@playwright/test';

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
const INJECTION_MS = 700;

const SHOP_JS = 'shop/stock-badges.js';
const SHOP_CSS = 'shop/dark.css';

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
 * Viewport and theme of a capture session.
 */
interface SessionOptions {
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
    colorScheme: 'light' | 'dark';
}

/**
 * Turns a demo file path into the `file:` URL that a rule stores.
 *
 * @param file Path relative to the demo code folder.
 *
 * @returns File URL of the demo file.
 */
function codeUrl(file: string): string {
    return pathToFileURL(path.join(CODE_PATH, file)).href;
}

/**
 * Creates the demo rule files. Only the two files of the shop rule do anything.
 */
async function writeRuleFiles(): Promise<void> {
    const files = [SHOP_RULE, ...OTHER_RULES]
        .flatMap((rule) => [rule.jsPath, rule.cssPath])
        .filter((file) => file !== undefined);
    for (const file of files) {
        const target = path.join(CODE_PATH, file);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, '/* demo */\n');
    }
    for (const file of [SHOP_JS, SHOP_CSS]) {
        await fs.copyFile(path.join(DEMO_PATH, path.basename(file)), path.join(CODE_PATH, file));
    }
}

/**
 * Fills the rule editor that is opened from the options page.
 *
 * @param page Options page.
 * @param rule Rule to type into the form.
 */
async function fillEditor(page: Page, rule: Rule): Promise<void> {
    await page.locator('[data-testid="new-injection-btn"]').click();
    await page.locator('[data-testid="editor-site"]').fill(rule.site);
    if (rule.jsPath) {
        await page.locator('[data-testid="editor-js"]').fill(codeUrl(rule.jsPath));
    }
    if (rule.cssPath) {
        await page.locator('[data-testid="editor-css"]').fill(codeUrl(rule.cssPath));
    }
}

/**
 * Creates rules through the options page, as a user would.
 *
 * @param session Browser session with the extension loaded.
 * @param rules Rules to create.
 *
 * @returns The options page.
 */
async function createRules(session: Session, rules: Rule[]): Promise<Page> {
    const page = await session.context.newPage();
    await page.goto(`chrome-extension://${session.extensionId}/options.html`);
    for (const rule of rules) {
        await fillEditor(page, rule);
        await page.locator('[data-testid="editor-submit"]').click();
        const row = page.locator('[data-testid="rule-row"]').filter({ hasText: rule.site });
        await row.waitFor();
        await page.waitForTimeout(SETTLE_MS);
        if (rule.disabled) {
            await row.locator('.mantine-Switch-track').click();
        }
    }
    await page.waitForTimeout(SETTLE_MS);
    return page;
}

/**
 * Saves a screenshot of the page once the pointer is out of the way and transitions have ended.
 *
 * @param page Page to capture.
 * @param name Capture name, used by assets.html.
 */
async function capture(page: Page, name: string): Promise<void> {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: path.join(CAPTURES_PATH, `${name}.png`) });
    console.log(name);
}

/**
 * Captures the demo page before and after injection, then the popup.
 *
 * @param session Browser session with the extension loaded.
 */
async function captureDemoPage(session: Session): Promise<void> {
    const page = await session.context.newPage();
    await page.goto(DEMO_URL);
    await capture(page, 'page-before');

    const options = await createRules(session, [SHOP_RULE]);
    await page.reload();
    await page.waitForSelector('.stock-badge');
    await capture(page, 'page-after');

    await options.locator('[data-testid="rule-menu"]').click();
    await options.locator('[data-testid="rule-file-toggle-jsPath"]').click();
    await options.waitForTimeout(SETTLE_MS);
    await page.goto(DEMO_URL);
    await page.waitForTimeout(INJECTION_MS);
    await capture(page, 'page-css-only');

    const popup = await session.context.newPage();
    await popup.setViewportSize({ width: 340, height: 420 });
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
    await popup.waitForTimeout(INJECTION_MS);
    const height = await popup.locator('.popup-app').evaluate((app) => Math.ceil(app.getBoundingClientRect().height));
    await popup.setViewportSize({ width: 340, height });
    await capture(popup, 'popup');
}

/**
 * Captures the rules list in the dark theme.
 *
 * @param session Browser session with the extension loaded.
 */
async function captureRules(session: Session): Promise<void> {
    const options = await createRules(session, [SHOP_RULE, ...OTHER_RULES]);
    await options.reload();
    await options.waitForTimeout(INJECTION_MS);
    await capture(options, 'rules-dark');
}

/**
 * Captures the filled form of a new rule.
 *
 * @param session Browser session with the extension loaded.
 */
async function captureEditor(session: Session): Promise<void> {
    const options = await createRules(session, OTHER_RULES);
    await fillEditor(options, SHOP_RULE);
    await capture(options, 'editor-light');
}

/**
 * Serves the demo page and captures every screen used by assets.html.
 *
 * @throws {Error} If the demo code folder already exists or a capture fails.
 */
async function main(): Promise<void> {
    // Fails on an existing folder, so that only a folder created here is ever removed.
    await fs.mkdir(CODE_PATH);

    const contexts: BrowserContext[] = [];
    const profilesPath = await fs.mkdtemp(path.join(os.tmpdir(), PROFILE_PREFIX));
    const html = await fs.readFile(path.join(DEMO_PATH, 'index.html'));
    const server = http.createServer((_request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(html);
    });

    try {
        await writeRuleFiles();
        await fs.mkdir(CAPTURES_PATH, { recursive: true });
        await new Promise<void>((resolve) => {
            server.listen(0, '127.0.0.1', resolve);
        });
        const address = server.address();
        if (!address || typeof address === 'string') {
            throw new Error('The demo server has no port');
        }

        const launch = async (options: SessionOptions): Promise<Session> => {
            const context = await chromium.launchPersistentContext(
                await fs.mkdtemp(path.join(profilesPath, 'profile-')),
                {
                    channel: 'chromium',
                    headless: true,
                    viewport: { width: options.width, height: options.height },
                    deviceScaleFactor: options.scale,
                    colorScheme: options.colorScheme,
                    locale: 'en-US',
                    args: [
                        '--disable-extensions-file-access-check',
                        `--disable-extensions-except=${EXTENSION_PATH}`,
                        `--load-extension=${EXTENSION_PATH}`,
                        '--lang=en-US',
                        `--host-resolver-rules=MAP ${DEMO_HOST}:80 127.0.0.1:${address.port}`,
                    ],
                },
            );
            contexts.push(context);
            context.setDefaultTimeout(ACTION_TIMEOUT_MS);
            const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
            return { context, extensionId: new URL(worker.url()).hostname };
        };

        const results = await Promise.allSettled([
            launch({
                width: 1280,
                height: 740,
                scale: 3,
                colorScheme: 'light',
            }).then(captureDemoPage),
            launch({
                width: 890,
                height: 465,
                scale: 2.88,
                colorScheme: 'dark',
            }).then(captureRules),
            launch({
                width: 985,
                height: 514,
                scale: 2.6,
                colorScheme: 'light',
            }).then(captureEditor),
        ]);
        const failure = results.find((result) => result.status === 'rejected');
        if (failure) {
            throw new Error('Capture failed', { cause: failure.reason });
        }
    } finally {
        await Promise.all(contexts.map((context) => context.close()));
        server.close();
        await fs.rm(profilesPath, { recursive: true, force: true });
        await fs.rm(CODE_PATH, { recursive: true, force: true });
    }
}

await main();
