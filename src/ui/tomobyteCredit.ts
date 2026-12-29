/**
 * TomoByte Studio Co-branding UI primitives (`BLOKBIT · by TomoByte`).
 * Strictly adheres to TomoByte Brand Invariants:
 * - Official Studio Name: `TomoByte`
 * - Official Primary Domain: `https://tomobyte.com`
 * - Official Single English Slogan: `Kind tech, built together.`
 * - Monogram: 4A-v2C ("The Flame Ribbon") wrapped in Protective Hearth Obsidian Kiln Shield
 *   (`#271E1A -> #1B1512 -> #120E0C` Apple Continuous Squircle + `#FAF3E6` 18% warm rim).
 */

export const TOMOBYTE_BRAND = Object.freeze({
  appName: 'BLOKBIT',
  studioName: 'TomoByte',
  slogan: 'Kind tech, built together.',
  url: 'https://tomobyte.com',
  domainLabel: 'tomobyte.com',
  monogramVariant: '4A-v2C',
  squirclePath:
    'M 84 0 H 172 C 236 0 256 20 256 84 V 172 C 256 236 236 256 172 256 H 84 C 20 256 0 236 0 172 V 84 C 0 20 20 0 84 0 Z',
});

let svgUidSeq = 0;

/** Renders exact 4A-v2C Flame Ribbon inside Hearth Obsidian Protective Kiln Shield. */
export function buildTomoByteShieldSvg(sizePx = 18, uidPrefix?: string): string {
  const uid = uidPrefix ?? `tb-${++svgUidSeq}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 256 256" fill="none" aria-hidden="true" class="tb-shield-svg">`,
    '<defs>',
    `<linearGradient id="${uid}-bg" x1="24" y1="0" x2="232" y2="256" gradientUnits="userSpaceOnUse">`,
    '<stop offset="0%" stop-color="#271E1A"/><stop offset="55%" stop-color="#1B1512"/><stop offset="100%" stop-color="#120E0C"/>',
    '</linearGradient>',
    `<linearGradient id="${uid}-base" x1="76" y1="194" x2="164" y2="194" gradientUnits="userSpaceOnUse">`,
    '<stop offset="0%" stop-color="#FAF3E6"/><stop offset="36%" stop-color="#FAF3E6"/><stop offset="64%" stop-color="#F5A623"/><stop offset="84%" stop-color="#D6511A"/><stop offset="100%" stop-color="#D6511A"/>',
    '</linearGradient>',
    `<linearGradient id="${uid}-rise" x1="164" y1="194" x2="128" y2="58" gradientUnits="userSpaceOnUse">`,
    '<stop offset="0%" stop-color="#D6511A"/><stop offset="8%" stop-color="#D6511A"/><stop offset="50%" stop-color="#F08A24"/><stop offset="100%" stop-color="#FFC864"/>',
    '</linearGradient>',
    '</defs>',
    `<path d="${TOMOBYTE_BRAND.squirclePath}" fill="url(#${uid}-bg)"/>`,
    '<path d="M 84 2.5 H 172 C 234 2.5 253.5 22 253.5 84 V 172 C 253.5 234 234 253.5 172 253.5 H 84 C 22 253.5 2.5 234 2.5 172 V 84 C 2.5 22 22 2.5 84 2.5 Z" stroke="#FAF3E6" stroke-opacity="0.18" stroke-width="5"/>',
    '<path d="M 54 122 H 98" stroke="#FAF3E6" stroke-width="19" stroke-linecap="round"/>',
    `<path d="M 76 84 V 172 A 22 22 0 0 0 98 194 H 164" stroke="url(#${uid}-base)" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M 164 194 A 36 36 0 1 0 128 158" stroke="url(#${uid}-rise)" stroke-width="19" stroke-linecap="round"/>`,
    `<path d="M 128 158 V 58" stroke="url(#${uid}-rise)" stroke-width="19" stroke-linecap="round"/>`,
    '<rect x="152" y="56" width="24" height="24" rx="7" fill="#F5A623"/>',
    '</svg>',
  ].join('');
}

function createWordmarkNode(): HTMLSpanElement {
  const wrap = document.createElement('span');
  wrap.className = 'tb-wordmark';
  const tomo = document.createElement('span');
  tomo.className = 'tb-wordmark-tomo';
  tomo.textContent = 'Tomo';
  const byte = document.createElement('span');
  byte.className = 'tb-wordmark-byte';
  byte.textContent = 'Byte';
  wrap.append(tomo, byte);
  return wrap;
}

/** Compact Title Screen footer pill: `Made by [tb] TomoByte` linking to tomobyte.com. */
export function createTomoByteCreditPill(): HTMLAnchorElement {
  const link = document.createElement('a');
  link.className = 'tb-credit-pill';
  link.href = TOMOBYTE_BRAND.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', `${TOMOBYTE_BRAND.appName} — Made by ${TOMOBYTE_BRAND.studioName}`);

  const prefix = document.createElement('span');
  prefix.className = 'tb-credit-prefix';
  prefix.textContent = 'Made by';

  const iconSlot = document.createElement('span');
  iconSlot.className = 'tb-shield-wrap';
  iconSlot.innerHTML = buildTomoByteShieldSvg(18);

  link.append(prefix, iconSlot, createWordmarkNode());
  return link;
}

/** Settings / About co-branding footer card with locked single English slogan. */
export function createTomoByteAboutCard(): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'tb-about-card';

  const topRow = document.createElement('div');
  topRow.className = 'tb-about-top';

  const appSpan = document.createElement('span');
  appSpan.className = 'tb-about-app';
  appSpan.textContent = TOMOBYTE_BRAND.appName;

  const sep = document.createElement('span');
  sep.className = 'tb-about-sep';
  sep.textContent = '·';
  sep.setAttribute('aria-hidden', 'true');

  const bySpan = document.createElement('span');
  bySpan.className = 'tb-credit-prefix';
  bySpan.textContent = 'by';

  const iconSlot = document.createElement('span');
  iconSlot.className = 'tb-shield-wrap';
  iconSlot.innerHTML = buildTomoByteShieldSvg(20);

  topRow.append(appSpan, sep, bySpan, iconSlot, createWordmarkNode());

  const sloganEl = document.createElement('p');
  sloganEl.className = 'tb-about-slogan';
  sloganEl.textContent = TOMOBYTE_BRAND.slogan;

  const domainLink = document.createElement('a');
  domainLink.className = 'tb-about-link';
  domainLink.href = TOMOBYTE_BRAND.url;
  domainLink.target = '_blank';
  domainLink.rel = 'noopener noreferrer';
  domainLink.textContent = TOMOBYTE_BRAND.domainLabel;

  card.append(topRow, sloganEl, domainLink);
  return card;
}
