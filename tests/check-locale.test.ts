/**
 * @file
 */

import { expect, test } from 'vitest';

import { AVAILABLE_LOCALES, checkLocale } from '../src/app/common/locale';

const CASES: [string | null, string | null][] = [
    ['EN', 'en'],
    ['en-GB', 'en'],
    ['es-MX', 'es'],
    ['pt', 'pt_BR'],
    ['pt-PT', 'pt_BR'],
    ['zh', 'zh_CN'],
    ['zh-CN', 'zh_CN'],
    ['zh-Hans-CN', 'zh_CN'],
    ['zh-SG', 'zh_CN'],
    ['zh-TW', 'zh_TW'],
    ['zh-Hant', 'zh_TW'],
    ['zh-Hant-TW', 'zh_TW'],
    ['zh-Hant-CN', 'zh_TW'],
    ['zh-HK', 'zh_TW'],
    ['zh-MO', 'zh_TW'],
    ['zh-Hans-HK', 'zh_CN'],
    ['zh-TW-u-ca-roc', 'zh_TW'],
    ['zh-CN-u-ca-chinese', 'zh_CN'],
    ['zh-ZZ', null],
    ['yue', 'zh_TW'],
    ['yue-HK', 'zh_TW'],
    ['yue-Hant-HK', 'zh_TW'],
    ['yue-Hans', 'zh_CN'],
    ['yue-CN', 'zh_CN'],
    ['xx-YY', null],
    [null, null],
];

test('checkLocale resolves only compatible supported locales', () => {
    CASES.forEach(([input, expected]) => {
        const result = checkLocale(AVAILABLE_LOCALES, input);
        expect(result.suitable ? result.locale : null, String(input)).toBe(expected);
    });
});
