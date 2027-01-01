/**
 * @file
 */

import { expect, test } from 'vitest';

import { TranslationStore, type AvailableLocale, type LocalePreference } from '../src/app/common/locale';

const createService = (
    resolved: AvailableLocale,
    fail = false,
) => {
    let calls = 0;
    return {
        get calls(): number {
            return calls;
        },
        async loadLocaleData(_preference?: LocalePreference): Promise<AvailableLocale> {
            calls += 1;
            if (fail) {
                throw new Error('load failed');
            }
            return resolved;
        },
    };
};

test('store resolves preference and direction atomically', async () => {
    const service = createService('ar');
    const store = new TranslationStore(service);
    await store.init('ar');

    expect(store.userLocalePreference).toBe('ar');
    expect(store.currentLocale).toBe('ar');
    expect(store.direction).toBe('rtl');
    expect(store.htmlLanguage).toBe('ar');
    expect(store.isLoading).toBe(false);
});

test('htmlLanguage converts an underscore locale to a BCP-47 tag', async () => {
    const service = createService('pt_BR');
    const store = new TranslationStore(service);
    await store.init('pt_BR');

    expect(store.currentLocale).toBe('pt_BR');
    expect(store.htmlLanguage).toBe('pt-BR');
});

test('first-time auto initialization is not skipped', async () => {
    const service = createService('de');
    const store = new TranslationStore(service);
    await store.init();

    expect(service.calls).toBe(1);
    expect(store.currentLocale).toBe('de');
});

test('failed locale activation keeps the preference and falls back to English', async () => {
    const service = createService('de', true);
    const store = new TranslationStore(service);
    await store.setLocalePreference('de');

    expect(store.userLocalePreference).toBe('de');
    expect(store.currentLocale).toBe('en');
    expect(store.isLoading).toBe(false);
});

test('reapplying an active preference does not load again', async () => {
    const service = createService('de');
    const store = new TranslationStore(service);
    await store.init('de');
    await store.setLocalePreference('de');

    expect(service.calls).toBe(1);
});

/**
 * Creates a service whose loads settle only when the test says so.
 *
 * @returns Service and the controls of its loads in call order.
 */
const createDeferredService = () => {
    const loads: { resolve: (locale: AvailableLocale) => void; reject: (error: Error) => void }[] = [];
    return {
        loads,
        loadLocaleData(_preference?: LocalePreference): Promise<AvailableLocale> {
            return new Promise((resolve, reject) => {
                loads.push({ resolve, reject });
            });
        },
    };
};

test('a slower earlier load does not override a newer choice', async () => {
    const service = createDeferredService();
    const store = new TranslationStore(service);
    const first = store.setLocalePreference('zh_TW');
    const second = store.setLocalePreference('en');

    service.loads[1]!.resolve('en');
    await second;
    service.loads[0]!.resolve('zh_TW');
    await first;

    expect(store.userLocalePreference).toBe('en');
    expect(store.currentLocale).toBe('en');
    expect(store.isLoading).toBe(false);
});

test('a failed earlier load does not end or override a newer load', async () => {
    const service = createDeferredService();
    const store = new TranslationStore(service);
    const first = store.setLocalePreference('ar');
    const second = store.setLocalePreference('de');

    service.loads[0]!.reject(new Error('load failed'));
    await first;

    expect(store.isLoading).toBe(true);

    service.loads[1]!.resolve('de');
    await second;

    expect(store.currentLocale).toBe('de');
    expect(store.isLoading).toBe(false);
});
