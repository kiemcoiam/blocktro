export const EXPECTED_BUNDLE_ID: 'com.tomobyte.blokbit';
export const EXPECTED_APP_NAME: 'BLOKBIT';
export const EXPECTED_IAP_PRODUCT_ID: 'com.tomobyte.blokbit.full_unlock';
export const EXPECTED_GAME_CENTER_IDS: readonly [
  'com.tomobyte.blokbit.lb.daily',
  'com.tomobyte.blokbit.lb.classic',
  'com.tomobyte.blokbit.lb.normal',
  'com.tomobyte.blokbit.lb.hard',
];

export interface PngHeaderInfo {
  readonly width: number;
  readonly height: number;
  readonly bitDepth: number;
  readonly colorType: number;
  readonly hasAlpha: boolean;
}

export interface IosReleaseCheckItem {
  readonly label: string;
  readonly ok: boolean;
  readonly detail?: string;
}

export interface IosReleaseCheckResult {
  readonly ok: boolean;
  readonly checks: readonly IosReleaseCheckItem[];
  readonly errors: readonly string[];
}

export function inspectPngHeader(filePath: string): PngHeaderInfo;
export function findForbiddenTrackedFiles(trackedPaths: readonly string[]): string[];
export function runIosReleaseChecks(rootDir: string): IosReleaseCheckResult;
