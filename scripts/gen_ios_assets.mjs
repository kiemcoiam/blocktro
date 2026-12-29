import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const SQUIRCLE_256 =
  'M 84 0 H 172 C 236 0 256 20 256 84 V 172 C 256 236 236 256 172 256 H 84 C 20 256 0 236 0 172 V 84 C 0 20 20 0 84 0 Z';

function buildBlokbitEmblemSvgInner() {
  // 256x256 internal coordinate space: deep CRT background + iconic 3D neon 3x3 arcade block emblem.
  const tile = (x, y, s, top, mid, bot, hi, core = false) => `
    <g>
      <rect x="${x + 4}" y="${y + 7}" width="${s}" height="${s}" rx="12" fill="#03050C" fill-opacity="0.72"/>
      <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="11" fill="${mid}" stroke="#070913" stroke-width="5"/>
      <path d="M ${x + 9} ${y + 5} H ${x + s - 9} L ${x + s - 5} ${y + 15} H ${x + 5} Z" fill="${top}" fill-opacity="0.92"/>
      <path d="M ${x + 5} ${y + s - 13} H ${x + s - 5} L ${x + s - 9} ${y + s - 5} H ${x + 9} Z" fill="${bot}" fill-opacity="0.9"/>
      <rect x="${x + 10}" y="${y + 10}" width="${s - 20}" height="${s - 20}" rx="5" fill="${mid}"/>
      <rect x="${x + 12}" y="${y + 11}" width="${Math.round((s - 24) * 0.45)}" height="6" rx="3" fill="${hi}" fill-opacity="0.88"/>
      ${
        core
          ? `<path d="M ${x + s / 2} ${y + 13} L ${x + s / 2 + 6} ${y + s / 2 - 6} L ${x + s - 13} ${y + s / 2} L ${x + s / 2 + 6} ${y + s / 2 + 6} L ${x + s / 2} ${y + s - 13} L ${x + s / 2 - 6} ${y + s / 2 + 6} L ${x + 13} ${y + s / 2} L ${x + s / 2 - 6} ${y + s / 2 - 6} Z" fill="#FFF8DC"/>`
          : ''
      }
    </g>`;

  // 3x3 cluster centered in 256x256: cell 54px, gap 8px -> total 178px -> origin (39, 39)
  const o = 39;
  const step = 62;
  const s = 54;
  return `
    <rect width="256" height="256" fill="url(#bb-bg)"/>
    <circle cx="128" cy="118" r="106" fill="url(#bb-glow)"/>
    <g stroke="#3BF0FF" stroke-opacity="0.09" stroke-width="1.5">
      <line x1="39" y1="0" x2="39" y2="256"/><line x1="101" y1="0" x2="101" y2="256"/>
      <line x1="163" y1="0" x2="163" y2="256"/><line x1="217" y1="0" x2="217" y2="256"/>
      <line x1="0" y1="39" x2="256" y2="39"/><line x1="0" y1="101" x2="256" y2="101"/>
      <line x1="0" y1="163" x2="256" y2="163"/><line x1="0" y1="217" x2="256" y2="217"/>
    </g>
    <!-- Glowing line-clear beam behind middle row -->
    <rect x="18" y="${o + step + 15}" width="220" height="24" rx="12" fill="url(#bb-beam)" fill-opacity="0.45"/>
    <!-- Row 0: Cyan, Cyan, Gold Core -->
    ${tile(o, o, s, '#96F9FF', '#3BF0FF', '#0C8FB3', '#E8FEFF')}
    ${tile(o + step, o, s, '#96F9FF', '#3BF0FF', '#0C8FB3', '#E8FEFF')}
    ${tile(o + step * 2, o, s, '#FFE899', '#FFC857', '#B87209', '#FFFDF2', true)}
    <!-- Row 1: Cyan, Magenta, Magenta -->
    ${tile(o, o + step, s, '#96F9FF', '#3BF0FF', '#0C8FB3', '#E8FEFF')}
    ${tile(o + step, o + step, s, '#FF93BF', '#FF3D8B', '#A31251', '#FFE6F0')}
    ${tile(o + step * 2, o + step, s, '#FF93BF', '#FF3D8B', '#A31251', '#FFE6F0')}
    <!-- Row 2: Gold, Mint, Cyan -->
    ${tile(o, o + step * 2, s, '#FFE899', '#FFC857', '#B87209', '#FFFDF2')}
    ${tile(o + step, o + step * 2, s, '#9AFFC7', '#37F29B', '#0E8F55', '#E8FFF2')}
    ${tile(o + step * 2, o + step * 2, s, '#96F9FF', '#3BF0FF', '#0C8FB3', '#E8FEFF')}
    <!-- Subtle CRT scanlines -->
    <g fill="#000000" fill-opacity="0.10">
      ${Array.from({ length: 32 }, (_, i) => `<rect x="0" y="${i * 8}" width="256" height="2"/>`).join('')}
    </g>
  `;
}

function buildBlokbitAppIconSvg(size = 1024, squircleMask = false) {
  const inner = buildBlokbitEmblemSvgInner();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256" fill="none">
  <defs>
    <linearGradient id="bb-bg" x1="20" y1="0" x2="236" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#17224A"/>
      <stop offset="55%" stop-color="#0C1127"/>
      <stop offset="100%" stop-color="#060812"/>
    </linearGradient>
    <radialGradient id="bb-glow" cx="50%" cy="46%" r="54%">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0.24"/>
      <stop offset="55%" stop-color="#FF3D8B" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#070913" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bb-beam" x1="18" y1="0" x2="238" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FF3D8B" stop-opacity="1"/>
      <stop offset="100%" stop-color="#FFC857" stop-opacity="0"/>
    </linearGradient>
    ${squircleMask ? `<clipPath id="bb-sq"><path d="${SQUIRCLE_256}"/></clipPath>` : ''}
  </defs>
  ${squircleMask ? `<g clip-path="url(#bb-sq)">${inner}</g><path d="M 84 2 H 172 C 234.4 2 254 21.6 254 84 V 172 C 254 234.4 234.4 254 172 254 H 84 C 21.6 254 2 234.4 2 172 V 84 C 2 21.6 21.6 2 84 2 Z" stroke="#3BF0FF" stroke-opacity="0.35" stroke-width="4"/>` : inner}
</svg>`;
}

function buildCobrandingSvg(mode) {
  const isLight = mode === 'light';
  const pillFill = isLight ? '#FAF4EA' : 'url(#cb-pill-bg)';
  const pillStroke = isLight ? '#1B1512' : '#FAF3E6';
  const pillStrokeOp = isLight ? '0.14' : '0.16';
  const appTextFill = isLight ? '#171D2E' : '#FAF3E6';
  const dividerStroke = isLight ? '#1B1512' : '#FAF3E6';
  const dividerOp = isLight ? '0.16' : '0.18';
  const byFill = isLight ? '#6B5E54' : '#B4A79A';
  const tomoFill = isLight ? '#1B1512' : '#FAF3E6';
  const byteFill = isLight ? '#C44914' : '#F08A24';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 116" fill="none" role="img" aria-label="BLOKBIT · by TomoByte (${mode})">
  <defs>
    <linearGradient id="cb-pill-bg" x1="0" y1="0" x2="540" y2="116" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#141B35" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#0B0F20" stop-opacity="0.98"/>
    </linearGradient>
    <linearGradient id="bb-bg" x1="20" y1="0" x2="236" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#17224A"/><stop offset="55%" stop-color="#0C1127"/><stop offset="100%" stop-color="#060812"/>
    </linearGradient>
    <radialGradient id="bb-glow" cx="50%" cy="46%" r="54%">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0.24"/><stop offset="100%" stop-color="#070913" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bb-beam" x1="18" y1="0" x2="238" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0"/><stop offset="50%" stop-color="#FF3D8B"/><stop offset="100%" stop-color="#FFC857" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="cb-sq-256"><path d="${SQUIRCLE_256}"/></clipPath>
    <linearGradient id="tb-shield-bg" x1="24" y1="0" x2="232" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#271E1A"/><stop offset="55%" stop-color="#1B1512"/><stop offset="100%" stop-color="#120E0C"/>
    </linearGradient>
    <linearGradient id="tb-ribbon-base" x1="76" y1="194" x2="164" y2="194" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF3E6"/><stop offset="36%" stop-color="#FAF3E6"/><stop offset="64%" stop-color="#F5A623"/><stop offset="84%" stop-color="#D6511A"/><stop offset="100%" stop-color="#D6511A"/>
    </linearGradient>
    <linearGradient id="tb-flame-rise" x1="164" y1="194" x2="128" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#D6511A"/><stop offset="8%" stop-color="#D6511A"/><stop offset="50%" stop-color="#F08A24"/><stop offset="100%" stop-color="#FFC864"/>
    </linearGradient>
  </defs>
  <rect x="1" y="1" width="538" height="114" rx="28" fill="${pillFill}" stroke="${pillStroke}" stroke-opacity="${pillStrokeOp}" stroke-width="1.5"/>
  <g transform="translate(24, 28) scale(0.234375)">
    <g clip-path="url(#cb-sq-256)">${buildBlokbitEmblemSvgInner()}</g>
    <path d="M 84 2 H 172 C 234.4 2 254 21.6 254 84 V 172 C 254 234.4 234.4 254 172 254 H 84 C 21.6 254 2 234.4 2 172 V 84 C 2 21.6 21.6 2 84 2 Z" stroke="${pillStroke}" stroke-opacity="0.22" stroke-width="4"/>
  </g>
  <text x="100" y="68" font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif" font-size="29" font-weight="800" fill="${appTextFill}" letter-spacing="0.02em">BLOKBIT</text>
  <line x1="252" y1="36" x2="252" y2="80" stroke="${dividerStroke}" stroke-opacity="${dividerOp}" stroke-width="1.2" stroke-linecap="round"/>
  <text x="268" y="65" font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif" font-size="16" font-weight="600" fill="${byFill}" letter-spacing="0.02em">by</text>
  <g transform="translate(298, 28) scale(0.234375)">
    <path d="${SQUIRCLE_256}" fill="url(#tb-shield-bg)"/>
    <path d="M 84 2.5 H 172 C 234 2.5 253.5 22 253.5 84 V 172 C 253.5 234 234 253.5 172 253.5 H 84 C 22 253.5 2.5 234 2.5 172 V 84 C 2.5 22 22 2.5 84 2.5 Z" stroke="#FAF3E6" stroke-opacity="0.18" stroke-width="5"/>
    <path d="M 54 122 H 98" stroke="#FAF3E6" stroke-width="19" stroke-linecap="round"/>
    <path d="M 76 84 V 172 A 22 22 0 0 0 98 194 H 164" stroke="url(#tb-ribbon-base)" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 164 194 A 36 36 0 1 0 128 158" stroke="url(#tb-flame-rise)" stroke-width="19" stroke-linecap="round"/>
    <path d="M 128 158 V 58" stroke="url(#tb-flame-rise)" stroke-width="19" stroke-linecap="round"/>
    <rect x="152" y="56" width="24" height="24" rx="7" fill="#F5A623"/>
  </g>
  <text x="372" y="68" font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif" font-size="29" font-weight="800" letter-spacing="-0.025em">
    <tspan fill="${tomoFill}">T</tspan><tspan fill="${tomoFill}" dx="-1.60">o</tspan><tspan fill="${tomoFill}" dx="-0.15">m</tspan><tspan fill="${tomoFill}" dx="-0.15">o</tspan><tspan fill="${byteFill}" dx="-0.44">B</tspan><tspan fill="${byteFill}" dx="-0.58">y</tspan><tspan fill="${byteFill}" dx="-0.23">t</tspan><tspan fill="${byteFill}" dx="-0.12">e</tspan>
  </text>
</svg>`;
}

function buildSplashSvg() {
  // 2732x2732 universal iOS LaunchScreen image (aspectFill on portrait iPhone shows center ~1260px wide x 2732px tall).
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732" fill="none">
  <defs>
    <linearGradient id="sp-bg" x1="1366" y1="0" x2="1366" y2="2732" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0D142E"/>
      <stop offset="48%" stop-color="#070913"/>
      <stop offset="100%" stop-color="#05070E"/>
    </linearGradient>
    <radialGradient id="sp-halo" cx="50%" cy="44%" r="36%">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0.18"/>
      <stop offset="55%" stop-color="#FF3D8B" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#070913" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bb-bg" x1="20" y1="0" x2="236" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#17224A"/><stop offset="55%" stop-color="#0C1127"/><stop offset="100%" stop-color="#060812"/>
    </linearGradient>
    <radialGradient id="bb-glow" cx="50%" cy="46%" r="54%">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0.24"/><stop offset="100%" stop-color="#070913" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bb-beam" x1="18" y1="0" x2="238" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3BF0FF" stop-opacity="0"/><stop offset="50%" stop-color="#FF3D8B"/><stop offset="100%" stop-color="#FFC857" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="sp-sq"><path d="${SQUIRCLE_256}"/></clipPath>
    <linearGradient id="tb-shield-bg" x1="24" y1="0" x2="232" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#271E1A"/><stop offset="55%" stop-color="#1B1512"/><stop offset="100%" stop-color="#120E0C"/>
    </linearGradient>
    <linearGradient id="tb-ribbon-base" x1="76" y1="194" x2="164" y2="194" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF3E6"/><stop offset="36%" stop-color="#FAF3E6"/><stop offset="64%" stop-color="#F5A623"/><stop offset="84%" stop-color="#D6511A"/><stop offset="100%" stop-color="#D6511A"/>
    </linearGradient>
    <linearGradient id="tb-flame-rise" x1="164" y1="194" x2="128" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#D6511A"/><stop offset="8%" stop-color="#D6511A"/><stop offset="50%" stop-color="#F08A24"/><stop offset="100%" stop-color="#FFC864"/>
    </linearGradient>
  </defs>
  <rect width="2732" height="2732" fill="url(#sp-bg)"/>
  <rect width="2732" height="2732" fill="url(#sp-halo)"/>
  <!-- Subtle CRT grid in center viewport -->
  <g stroke="#3BF0FF" stroke-opacity="0.055" stroke-width="2">
    ${Array.from({ length: 19 }, (_, i) => `<line x1="${466 + i * 100}" y1="0" x2="${466 + i * 100}" y2="2732"/>`).join('')}
    ${Array.from({ length: 28 }, (_, i) => `<line x1="0" y1="${i * 100}" x2="2732" y2="${i * 100}"/>`).join('')}
  </g>
  <!-- Center BLOKBIT Icon Squircle (384x384) -->
  <g transform="translate(1174, 880) scale(1.5)">
    <g clip-path="url(#sp-sq)">${buildBlokbitEmblemSvgInner()}</g>
    <path d="M 84 2.5 H 172 C 234 2.5 253.5 22 253.5 84 V 172 C 253.5 234 234 253.5 172 253.5 H 84 C 22 253.5 2.5 234 2.5 172 V 84 C 2.5 22 22 2.5 84 2.5 Z" stroke="#3BF0FF" stroke-opacity="0.45" stroke-width="4.5"/>
  </g>
  <!-- Arcade 3D BLOKBIT Wordmark -->
  <text x="1374" y="1428" text-anchor="middle" font-family="'Segoe UI', system-ui, sans-serif" font-size="136" font-weight="900" letter-spacing="14" fill="#03050C">BLOKBIT</text>
  <text x="1369" y="1422" text-anchor="middle" font-family="'Segoe UI', system-ui, sans-serif" font-size="136" font-weight="900" letter-spacing="14" fill="#FF3D8B" fill-opacity="0.72">BLOKBIT</text>
  <text x="1366" y="1418" text-anchor="middle" font-family="'Segoe UI', system-ui, sans-serif" font-size="136" font-weight="900" letter-spacing="14" fill="#FAF6EE">BLOKBIT</text>
  <text x="1366" y="1488" text-anchor="middle" font-family="'Segoe UI', system-ui, sans-serif" font-size="34" font-weight="700" letter-spacing="10" fill="#8EA4D2">RETRO BLOCK ROGUELITE</text>

  <!-- Bottom Safe-Area TomoByte Co-branding Lockup (Protective Kiln Shield + Locked English Slogan) -->
  <line x1="1166" y1="2058" x2="1566" y2="2058" stroke="#FAF3E6" stroke-opacity="0.14" stroke-width="2" stroke-linecap="round"/>
  <g transform="translate(1070, 2112)">
    <text x="58" y="68" font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif" font-size="38" font-weight="600" fill="#B4A79A" letter-spacing="1">by</text>
    <g transform="translate(126, 8) scale(0.3515625)">
      <path d="${SQUIRCLE_256}" fill="url(#tb-shield-bg)"/>
      <path d="M 84 2.5 H 172 C 234 2.5 253.5 22 253.5 84 V 172 C 253.5 234 234 253.5 172 253.5 H 84 C 22 253.5 2.5 234 2.5 172 V 84 C 2.5 22 22 2.5 84 2.5 Z" stroke="#FAF3E6" stroke-opacity="0.18" stroke-width="5"/>
      <path d="M 54 122 H 98" stroke="#FAF3E6" stroke-width="19" stroke-linecap="round"/>
      <path d="M 76 84 V 172 A 22 22 0 0 0 98 194 H 164" stroke="url(#tb-ribbon-base)" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 164 194 A 36 36 0 1 0 128 158" stroke="url(#tb-flame-rise)" stroke-width="19" stroke-linecap="round"/>
      <path d="M 128 158 V 58" stroke="url(#tb-flame-rise)" stroke-width="19" stroke-linecap="round"/>
      <rect x="152" y="56" width="24" height="24" rx="7" fill="#F5A623"/>
    </g>
    <text x="242" y="72" font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif" font-size="62" font-weight="800" letter-spacing="-1.2">
      <tspan fill="#FAF3E6">T</tspan><tspan fill="#FAF3E6" dx="-3.4">o</tspan><tspan fill="#FAF3E6" dx="-0.3">m</tspan><tspan fill="#FAF3E6" dx="-0.3">o</tspan><tspan fill="#F08A24" dx="-0.9">B</tspan><tspan fill="#F08A24" dx="-1.2">y</tspan><tspan fill="#F08A24" dx="-0.5">t</tspan><tspan fill="#F08A24" dx="-0.25">e</tspan>
    </text>
  </g>
  <text x="1366" y="2276" text-anchor="middle" font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif" font-size="34" font-weight="500" letter-spacing="1.2" fill="#B4A79A">Kind tech, built together.</text>
</svg>`;
}

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error('No headless Chromium/Chrome/Edge browser found to rasterize iOS SVG assets.');
}

function rasterizeSvgToPng(browser, svgPath, outPngPath, width, height) {
  const htmlPath = join(tmpdir(), `blokbit-render-${Date.now()}-${Math.random().toString(16).slice(2)}.html`);
  const svgUrl = pathToFileURL(svgPath).href;
  writeFileSync(
    htmlPath,
    `<!doctype html><html><head><style>*{margin:0;padding:0;overflow:hidden}html,body{width:${width}px;height:${height}px;background:#070913}img{display:block;width:${width}px;height:${height}px}</style></head><body><img src="${svgUrl}"/></body></html>`,
  );
  try {
    mkdirSync(dirname(outPngPath), { recursive: true });
    execFileSync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        `--window-size=${width},${height}`,
        `--screenshot=${outPngPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: 'pipe' },
    );
  } finally {
    rmSync(htmlPath, { force: true });
  }
}

function ensureRgbNoAlpha(pngPath, targetSize = null) {
  const py = [
    'from PIL import Image',
    `im = Image.open(r'''${pngPath}''').convert('RGB')`,
    targetSize ? `im = im.resize((${targetSize}, ${targetSize}), Image.Resampling.LANCZOS)` : '',
    `im.save(r'''${pngPath}''', format='PNG', optimize=True)`,
  ]
    .filter(Boolean)
    .join('; ');
  execFileSync('python', ['-c', py], { stdio: 'pipe' });
}

function main() {
  const brandDir = join(ROOT, 'public', 'brand');
  const iconsDir = join(ROOT, 'public', 'icons');
  const iosIconDir = join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset');
  const iosSplashDir = join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset');

  mkdirSync(brandDir, { recursive: true });
  mkdirSync(iconsDir, { recursive: true });

  const appIconSvg = join(brandDir, 'blokbit-app-icon.svg');
  const faviconSvg = join(iconsDir, 'favicon.svg');
  const splashSvg = join(brandDir, 'blokbit-splash.svg');
  const cbDarkSvg = join(brandDir, 'blokbit-cobranding-dark.svg');
  const cbLightSvg = join(brandDir, 'blokbit-cobranding-light.svg');

  writeFileSync(appIconSvg, buildBlokbitAppIconSvg(1024, false));
  writeFileSync(faviconSvg, buildBlokbitAppIconSvg(256, true));
  writeFileSync(splashSvg, buildSplashSvg());
  writeFileSync(cbDarkSvg, buildCobrandingSvg('dark'));
  writeFileSync(cbLightSvg, buildCobrandingSvg('light'));

  const browser = findBrowser();
  const appIconPng = join(iosIconDir, 'AppIcon-512@2x.png');
  rasterizeSvgToPng(browser, appIconSvg, appIconPng, 1024, 1024);
  ensureRgbNoAlpha(appIconPng, 1024);

  const webTouchIcon = join(iconsDir, 'apple-touch-icon.png');
  copyFileSync(appIconPng, webTouchIcon);
  ensureRgbNoAlpha(webTouchIcon, 180);

  const webIcon512 = join(iconsDir, 'icon-512.png');
  copyFileSync(appIconPng, webIcon512);
  ensureRgbNoAlpha(webIcon512, 512);

  // Render splash at 1366 then scale cleanly or directly at 2732x2732
  const splash3x = join(iosSplashDir, 'splash-2732x2732.png');
  const splash2x = join(iosSplashDir, 'splash-2732x2732-1.png');
  const splash1x = join(iosSplashDir, 'splash-2732x2732-2.png');
  rasterizeSvgToPng(browser, splashSvg, splash3x, 2732, 2732);
  ensureRgbNoAlpha(splash3x, 2732);
  copyFileSync(splash3x, splash2x);
  copyFileSync(splash3x, splash1x);

  const cbDarkPng = join(brandDir, 'blokbit-cobranding-dark.png');
  rasterizeSvgToPng(browser, cbDarkSvg, cbDarkPng, 540, 116);

  console.log('Generated BLOKBIT x TomoByte iOS & Web brand assets successfully.');
}

main();
