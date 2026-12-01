/**
 * @file
 */

import browser from 'webextension-polyfill';

import { PRODUCT_NAME, PROJECT_REPOSITORY_URL } from '../../../common/constants';
import { translator } from '../../../common/translator';

import type { JSX } from 'react';

/**
 * Renders the options page footer.
 *
 * @returns Options page footer element.
 */
export const Footer = (): JSX.Element => {
    const { version } = browser.runtime.getManifest();

    return (
        <footer className="page-foot">
            <span>
                {`${PRODUCT_NAME} v${version}`}
            </span>
            <a
                href={PROJECT_REPOSITORY_URL}
                target="_blank"
                rel="noreferrer"
                title={translator.getMessage('source_code_title')}
            >
                {translator.getMessage('source_code')}
            </a>
        </footer>
    );
};
