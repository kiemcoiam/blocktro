import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FULL_UNLOCK_PRODUCT_ID } from '../src/core/entitlements';
import { GAME_CENTER_LEADERBOARD_IDS } from '../src/platform/gameCenter';
import {
  EXPECTED_APP_NAME,
  EXPECTED_BUNDLE_ID,
  EXPECTED_GAME_CENTER_IDS,
  EXPECTED_IAP_PRODUCT_ID,
  findForbiddenTrackedFiles,
  runIosReleaseChecks,
} from '../scripts/check_ios_release.mjs';

const ROOT_DIR = resolve(__dirname, '..');

describe('M5.3 iOS CI & TestFlight Release Readiness', () => {
  it('passes all automated iOS release readiness checks on the repository', () => {
    const result = runIosReleaseChecks(ROOT_DIR);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checks.length).toBeGreaterThanOrEqual(25);
  });

  it('keeps TypeScript IAP and Game Center IDs aligned with iOS release constants', () => {
    expect(FULL_UNLOCK_PRODUCT_ID).toBe(EXPECTED_IAP_PRODUCT_ID);
    expect(Object.values(GAME_CENTER_LEADERBOARD_IDS)).toEqual([...EXPECTED_GAME_CENTER_IDS]);
    expect(EXPECTED_BUNDLE_ID).toBe('com.tomobyte.blokbit');
    expect(EXPECTED_APP_NAME).toBe('BLOKBIT');
  });

  it('flags secret, certificate, provisioning, and env files while allowing .env.example', () => {
    const sample = [
      'src/main.ts',
      'server/.env.example',
      'server/.env',
      '.env',
      'certs/dist.p12',
      'keys/AuthKey_ABC123.p8',
      'ios/App/ExportOptions.plist',
      'profiles/blokbit.mobileprovision',
      'private.pem',
    ];
    expect(findForbiddenTrackedFiles(sample)).toEqual([
      'server/.env',
      '.env',
      'certs/dist.p12',
      'keys/AuthKey_ABC123.p8',
      'ios/App/ExportOptions.plist',
      'profiles/blokbit.mobileprovision',
      'private.pem',
    ]);
  });

  it('defines a safe macOS GitHub Actions pipeline with unsigned verify + secret-backed TestFlight', () => {
    const workflow = readFileSync(resolve(ROOT_DIR, '.github/workflows/ios-build.yml'), 'utf8');
    expect(workflow).toContain('runs-on: macos-latest');
    expect(workflow).toContain('verify-unsigned');
    expect(workflow).toContain('archive-ipa');
    expect(workflow).toContain('testflight');
    expect(workflow).toContain('secrets.APPLE_TEAM_ID');
    expect(workflow).toContain('secrets.APPLE_DIST_CERT_P12_BASE64');
    expect(workflow).toContain('secrets.APPLE_DIST_CERT_PASSWORD');
    expect(workflow).toContain('secrets.APPLE_PROVISIONING_PROFILE_BASE64');
    expect(workflow).toContain('secrets.ASC_API_KEY_ID');
    expect(workflow).toContain('secrets.ASC_API_ISSUER_ID');
    expect(workflow).toContain('secrets.ASC_API_KEY_P8_BASE64');
    expect(workflow).toContain('vars.VITE_LEADERBOARD_API_URL');
    expect(workflow).toContain('plistlib.dump');
    expect(workflow).toContain('security delete-keychain');
    expect(workflow).toContain('xcrun altool --upload-app');
  });

  it('includes Apple Privacy Manifest (ITMS-91053) declaring zero tracking and UserDefaults CA92.1', () => {
    const privacy = readFileSync(resolve(ROOT_DIR, 'ios/App/App/PrivacyInfo.xcprivacy'), 'utf8');
    expect(privacy).toContain('<key>NSPrivacyTracking</key>');
    expect(privacy).toContain('<false/>');
    expect(privacy).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
    expect(privacy).toContain('<string>CA92.1</string>');
  });
});
