import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED_BUNDLE_ID = 'com.tomobyte.blokbit';
export const EXPECTED_APP_NAME = 'BLOKBIT';
export const EXPECTED_IAP_PRODUCT_ID = 'com.tomobyte.blokbit.full_unlock';
export const EXPECTED_GAME_CENTER_IDS = Object.freeze([
  'com.tomobyte.blokbit.lb.daily',
  'com.tomobyte.blokbit.lb.classic',
  'com.tomobyte.blokbit.lb.normal',
  'com.tomobyte.blokbit.lb.hard',
]);

const FORBIDDEN_TRACKED_PATTERNS = [
  /\.p12$/i,
  /\.p8$/i,
  /\.mobileprovision$/i,
  /\.cer$/i,
  /\.key$/i,
  /\.pem$/i,
  /(^|\/)ExportOptions\.plist$/i,
  /(^|\/)\.env(\..+)?$/i,
  /AuthKey_[^/]+\.p8$/i,
];

const PRIVATE_KEY_MARKERS = [
  'BEGIN PRIVATE KEY',
  'BEGIN RSA PRIVATE KEY',
  'BEGIN EC PRIVATE KEY',
  'BEGIN CERTIFICATE',
];

const DEBUG_BUNDLE_MARKERS = ['DebugOverlay', 'DEBUG_CHEAT', 'STAGE_TAP_TRIGGER'];

export function inspectPngHeader(filePath) {
  const buf = readFileSync(filePath);
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a' || buf.length < 26) {
    throw new Error(`Invalid PNG file: ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
    hasAlpha: buf[25] === 4 || buf[25] === 6,
  };
}

export function findForbiddenTrackedFiles(trackedPaths) {
  return trackedPaths.filter((p) => {
    const normalized = p.replaceAll('\\', '/');
    if (normalized.endsWith('.env.example')) return false;
    return FORBIDDEN_TRACKED_PATTERNS.some((re) => re.test(normalized));
  });
}

function readUtf8(rootDir, relPath) {
  return readFileSync(join(rootDir, relPath), 'utf8');
}

function listTrackedFiles(rootDir) {
  if (!existsSync(join(rootDir, '.git'))) return [];
  const raw = execFileSync('git', ['ls-files'], { cwd: rootDir, encoding: 'utf8' });
  return raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function runIosReleaseChecks(rootDir) {
  const errors = [];
  const checks = [];
  const pass = (label) => checks.push({ label, ok: true });
  const fail = (label, detail) => {
    checks.push({ label, ok: false, detail });
    errors.push(`${label}: ${detail}`);
  };

  const requireContains = (label, content, needle) => {
    if (content.includes(needle)) pass(label);
    else fail(label, `Missing expected entry "${needle}"`);
  };

  // 1. Capacitor config
  const capConfig = readUtf8(rootDir, 'capacitor.config.ts');
  requireContains('Capacitor appId', capConfig, `appId: '${EXPECTED_BUNDLE_ID}'`);
  requireContains('Capacitor appName', capConfig, `appName: '${EXPECTED_APP_NAME}'`);
  requireContains('Capacitor full-bleed', capConfig, `contentInset: 'never'`);

  // 2. Info.plist & Entitlements
  const infoPlist = readUtf8(rootDir, 'ios/App/App/Info.plist');
  requireContains('Info.plist DisplayName', infoPlist, `<string>${EXPECTED_APP_NAME}</string>`);
  requireContains('Info.plist Export Compliance', infoPlist, '<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>'.replace(/\n/g, infoPlist.includes('\r\n') ? '\r\n' : '\n'));
  requireContains('Info.plist Portrait', infoPlist, 'UIInterfaceOrientationPortrait');
  requireContains('Info.plist GameKit capability', infoPlist, '<string>gamekit</string>');

  const entitlements = readUtf8(rootDir, 'ios/App/App/App.entitlements');
  requireContains('Entitlements Game Center', entitlements, '<key>com.apple.developer.game-center</key>');

  // 3. Privacy Manifest (Apple ITMS-91053)
  const privacyPath = 'ios/App/App/PrivacyInfo.xcprivacy';
  if (!existsSync(join(rootDir, privacyPath))) {
    fail('Privacy Manifest', `Missing ${privacyPath}`);
  } else {
    const privacy = readUtf8(rootDir, privacyPath);
    requireContains('Privacy Manifest no tracking', privacy, '<key>NSPrivacyTracking</key>');
    requireContains('Privacy Manifest tracking false', privacy, '<false/>');
    requireContains('Privacy Manifest UserDefaults API', privacy, 'NSPrivacyAccessedAPICategoryUserDefaults');
    requireContains('Privacy Manifest CA92.1 reason', privacy, '<string>CA92.1</string>');
  }

  // 4. Shared Xcode Scheme & pbxproj
  const schemePath = 'ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme';
  if (!existsSync(join(rootDir, schemePath))) {
    fail('Shared Xcode Scheme', `Missing ${schemePath}`);
  } else {
    const scheme = readUtf8(rootDir, schemePath);
    requireContains('Xcode Scheme App target', scheme, 'BlueprintIdentifier = "504EC3031FED79650016851F"');
    requireContains('Xcode Scheme Release archive', scheme, 'buildConfiguration = "Release"');
  }

  const pbxproj = readUtf8(rootDir, 'ios/App/App.xcodeproj/project.pbxproj');
  requireContains('pbxproj Bundle ID', pbxproj, `PRODUCT_BUNDLE_IDENTIFIER = ${EXPECTED_BUNDLE_ID};`);
  requireContains('pbxproj Deployment Target 16.0', pbxproj, 'IPHONEOS_DEPLOYMENT_TARGET = 16.0;');
  requireContains('pbxproj PrivacyInfo in Resources', pbxproj, 'PrivacyInfo.xcprivacy in Resources');
  requireContains('pbxproj GameCenterPlugin in Sources', pbxproj, 'GameCenterPlugin.swift in Sources');
  requireContains('pbxproj StoreKitPlugin in Sources', pbxproj, 'StoreKitPlugin.swift in Sources');

  // 5. StoreKit 2 & Game Center IDs
  const storekitRaw = readUtf8(rootDir, 'ios/App/App/Blokbit.storekit');
  const storekitJson = JSON.parse(storekitRaw);
  const fullUnlockProduct = Array.isArray(storekitJson.products)
    ? storekitJson.products.find((p) => p.productID === EXPECTED_IAP_PRODUCT_ID)
    : undefined;
  if (fullUnlockProduct && fullUnlockProduct.type === 'NonConsumable') {
    pass('StoreKit NonConsumable product');
  } else {
    fail('StoreKit NonConsumable product', `Expected NonConsumable ${EXPECTED_IAP_PRODUCT_ID}`);
  }

  const bridgeSwift = readUtf8(rootDir, 'ios/App/App/CapacitorView.swift');
  requireContains('Swift GameCenter plugin registration', bridgeSwift, 'registerPluginInstance(GameCenterPlugin())');
  requireContains('Swift StoreKit plugin registration', bridgeSwift, 'registerPluginInstance(StoreKitPlugin())');

  const gameCenterTs = readUtf8(rootDir, 'src/platform/gameCenter.ts');
  for (const lbId of EXPECTED_GAME_CENTER_IDS) {
    requireContains(`Game Center ID (${lbId})`, gameCenterTs, lbId);
  }

  // 6. App Icon (1024x1024 RGB no alpha) & Splash (2732x2732)
  const iconPath = join(rootDir, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  try {
    const icon = inspectPngHeader(iconPath);
    if (icon.width === 1024 && icon.height === 1024 && !icon.hasAlpha) {
      pass('AppIcon 1024x1024 RGB (no alpha)');
    } else {
      fail('AppIcon 1024x1024 RGB (no alpha)', `Got ${icon.width}x${icon.height}, colorType=${icon.colorType}`);
    }
  } catch (err) {
    fail('AppIcon 1024x1024 RGB (no alpha)', err instanceof Error ? err.message : String(err));
  }

  for (const splashName of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    const splashPath = join(rootDir, 'ios/App/App/Assets.xcassets/Splash.imageset', splashName);
    try {
      const info = inspectPngHeader(splashPath);
      if (info.width === 2732 && info.height === 2732) pass(`Splash ${splashName}`);
      else fail(`Splash ${splashName}`, `Expected 2732x2732, got ${info.width}x${info.height}`);
    } catch (err) {
      fail(`Splash ${splashName}`, err instanceof Error ? err.message : String(err));
    }
  }

  // 7. GitHub Actions macOS workflow & zero-secret guard
  const workflowPath = '.github/workflows/ios-build.yml';
  if (!existsSync(join(rootDir, workflowPath))) {
    fail('macOS CI Workflow', `Missing ${workflowPath}`);
  } else {
    const wf = readUtf8(rootDir, workflowPath);
    requireContains('iOS workflow macos-latest', wf, 'runs-on: macos-latest');
    requireContains('iOS workflow cap sync', wf, 'npx cap sync ios');
    requireContains('iOS workflow always cleanup', wf, 'if: always()');
    const embeddedMarker = PRIVATE_KEY_MARKERS.find((m) => wf.includes(m));
    if (embeddedMarker) fail('iOS workflow no embedded secrets', `Found forbidden marker "${embeddedMarker}"`);
    else pass('iOS workflow no embedded secrets');
  }

  const gitignore = readUtf8(rootDir, '.gitignore');
  for (const rule of ['*.p12', '*.p8', '*.mobileprovision', 'ExportOptions.plist', '.env']) {
    requireContains(`.gitignore blocks ${rule}`, gitignore, rule);
  }

  const forbiddenTracked = findForbiddenTrackedFiles(listTrackedFiles(rootDir));
  if (forbiddenTracked.length === 0) pass('Git tracks zero secret/signing files');
  else fail('Git tracks zero secret/signing files', `Found: ${forbiddenTracked.join(', ')}`);

  // 8. Production dist debug-strip verification (if dist/assets exists)
  const distAssetsDir = join(rootDir, 'dist/assets');
  if (existsSync(distAssetsDir)) {
    const jsFiles = readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
    const leaks = [];
    for (const file of jsFiles) {
      const body = readFileSync(join(distAssetsDir, file), 'utf8');
      for (const marker of DEBUG_BUNDLE_MARKERS) {
        if (body.includes(marker)) leaks.push(`${file}:${marker}`);
      }
    }
    if (leaks.length === 0) pass('Production dist stripped 100% debug markers');
    else fail('Production dist stripped 100% debug markers', `Leaked: ${leaks.join(', ')}`);
  }

  return { ok: errors.length === 0, checks, errors };
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const result = runIosReleaseChecks(rootDir);
  for (const item of result.checks) {
    const mark = item.ok ? 'PASS' : 'FAIL';
    console.log(`[${mark}] ${item.label}${item.detail ? ` — ${item.detail}` : ''}`);
  }
  if (!result.ok) {
    console.error(`\niOS release check failed with ${result.errors.length} error(s).`);
    process.exit(1);
  }
  console.log(`\nAll ${result.checks.length} iOS release readiness checks passed.`);
}
