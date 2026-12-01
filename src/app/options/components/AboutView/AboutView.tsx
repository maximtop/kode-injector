/**
 * @file About tab: product identity, version, project links, and license.
 */

import browser from 'webextension-polyfill';

import {
    PRODUCT_NAME,
    PROJECT_LICENSE_URL,
    PROJECT_NEW_ISSUE_URL,
    PROJECT_PRIVACY_POLICY_URL,
    PROJECT_RELEASES_URL,
    PROJECT_REPOSITORY_URL,
} from '../../../common/constants';
import { translator } from '../../../common/translator';

import type { JSX } from 'react';

import './about-view.pcss';

/**
 * Copyright holder, as written in the LICENSE file.
 */
const COPYRIGHT_HOLDER = 'Topciu Maxim';

/**
 * Year of the first release, the start of the copyright range.
 */
const COPYRIGHT_START_YEAR = 2021;

/**
 * Name of the license the project is distributed under.
 */
const LICENSE_NAME = 'MIT License';

/**
 * One external project link.
 */
interface AboutLink {
    /**
     * Link target.
     */
    href: string;

    /**
     * Localized link label.
     */
    label: string;
}

/**
 * Renders the About tab.
 *
 * @returns About tab element.
 */
export const AboutView = (): JSX.Element => {
    const { version } = browser.runtime.getManifest();
    const currentYear = new Date().getFullYear();
    const links: AboutLink[] = [
        { href: PROJECT_REPOSITORY_URL, label: translator.getMessage('source_code') },
        { href: PROJECT_RELEASES_URL, label: translator.getMessage('about_whats_new') },
        { href: PROJECT_NEW_ISSUE_URL, label: translator.getMessage('about_report_issue') },
        { href: PROJECT_PRIVACY_POLICY_URL, label: translator.getMessage('about_privacy_policy') },
        { href: PROJECT_LICENSE_URL, label: translator.getMessage('about_license') },
    ];

    return (
        <section className="about-view" data-testid="about-view">
            <div className="about-identity">
                <img src="assets/img/icon-128.png" alt="" className="about-icon" />
                <div>
                    <h2 className="about-name">{PRODUCT_NAME}</h2>
                    <p className="about-version" data-testid="about-version">
                        {translator.getMessage('about_version', { version })}
                    </p>
                    <p className="about-description">
                        {translator.getMessage('description')}
                    </p>
                </div>
            </div>
            <ul className="about-links">
                {links.map(({ href, label }) => (
                    <li key={href}>
                        <a href={href} target="_blank" rel="noreferrer">
                            {label}
                        </a>
                    </li>
                ))}
            </ul>
            <p className="about-copyright">
                <span dir="ltr">
                    {`© ${COPYRIGHT_START_YEAR}–${currentYear} ${COPYRIGHT_HOLDER} · ${LICENSE_NAME}`}
                </span>
            </p>
        </section>
    );
};
