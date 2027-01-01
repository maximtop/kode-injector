/**
 * @file
 */

import type { AvailableLocale } from './locale-constants';
import type { CheckLocaleResult } from './locale-types';

const TRADITIONAL_CHINESE_LOCALE: AvailableLocale = 'zh_TW';
const SIMPLIFIED_CHINESE_LOCALE: AvailableLocale = 'zh_CN';
const CHINESE_LANGUAGE = 'zh';
const CANTONESE_LANGUAGE = 'yue';
const TRADITIONAL_CHINESE_REGIONS = new Set(['tw', 'hk', 'mo']);
const SIMPLIFIED_CHINESE_REGIONS = new Set(['cn', 'sg']);

/**
 * Matches a browser locale to one supported locale.
 *
 * @param availableLocales Supported locale directory names.
 * @param locale Browser UI locale.
 *
 * @returns A suitable supported locale or an unsuitable normalized value.
 */
export const checkLocale = (
    availableLocales: readonly AvailableLocale[],
    locale: string | null,
): CheckLocaleResult => {
    if (!locale) {
        return { suitable: false, locale: '' };
    }

    const normalized = locale.toLowerCase().replace(/-/g, '_');
    const lookup = new Map<string, AvailableLocale>(
        availableLocales.map((available) => [available.toLowerCase(), available]),
    );
    const exact = lookup.get(normalized);

    if (exact) {
        return { suitable: true, locale: exact };
    }

    const parts = normalized.split('_');
    const isCantonese = parts[0] === CANTONESE_LANGUAGE;
    if (parts[0] === CHINESE_LANGUAGE || isCantonese) {
        // A script subtag says which characters are read, so it outranks the region.
        // Cantonese without either is written in Traditional Chinese.
        let target: AvailableLocale | undefined;
        if (parts.includes('hant')) {
            target = TRADITIONAL_CHINESE_LOCALE;
        } else if (parts.includes('hans')) {
            target = SIMPLIFIED_CHINESE_LOCALE;
        } else if (parts.some((part) => TRADITIONAL_CHINESE_REGIONS.has(part))) {
            target = TRADITIONAL_CHINESE_LOCALE;
        } else if (parts.some((part) => SIMPLIFIED_CHINESE_REGIONS.has(part))) {
            target = SIMPLIFIED_CHINESE_LOCALE;
        } else if (isCantonese) {
            target = TRADITIONAL_CHINESE_LOCALE;
        } else if (parts.length === 1) {
            target = SIMPLIFIED_CHINESE_LOCALE;
        }

        const chinese = target ? lookup.get(target.toLowerCase()) : undefined;
        if (chinese) {
            return { suitable: true, locale: chinese };
        }

        return { suitable: false, locale: normalized };
    }

    const baseMatch = lookup.get(parts[0]!);
    if (baseMatch) {
        return { suitable: true, locale: baseMatch };
    }

    const prefix = `${parts[0]}_`;
    const prefixMatch = availableLocales.find(
        (available) => available.toLowerCase().startsWith(prefix),
    );

    if (prefixMatch) {
        return { suitable: true, locale: prefixMatch };
    }

    return { suitable: false, locale: normalized };
};
