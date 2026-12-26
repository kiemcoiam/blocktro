import { Container, Filter, GlProgram, Rectangle, UniformGroup, defaultFilterVert } from 'pixi.js';
import type { ThemeMode } from '../themes/themeRegistry';
import type { PortraitLayout } from './layout';

export interface CrtShaderConfig {
  readonly scanlinePitch: number;
  readonly scanlineAlpha: number;
  readonly scanlineSpeed: number;
  readonly vignetteStrength: number;
  readonly vignetteRadius: number;
  readonly vignetteBoostOnFlash: number;
  readonly baseChromaticOffset: number;
  readonly maxChromaticOffset: number;
  readonly flashDecayRate: number;
}

export const CRT_DEFAULT_CONFIG: Readonly<CrtShaderConfig> = Object.freeze({
  scanlinePitch: 3.5, scanlineAlpha: 0.13, scanlineSpeed: 10.0,
  vignetteStrength: 0.36, vignetteRadius: 0.78, vignetteBoostOnFlash: 0.14,
  baseChromaticOffset: 0.25, maxChromaticOffset: 6.0, flashDecayRate: 5.5,
});

/** Daylight CRT profile: removes dark scanlines & softens vignette so LIGHT mode stays crisp and bright. */
export const CRT_LIGHT_CONFIG: Readonly<CrtShaderConfig> = Object.freeze({
  scanlinePitch: 3.5, scanlineAlpha: 0, scanlineSpeed: 0,
  vignetteStrength: 0.08, vignetteRadius: 0.86, vignetteBoostOnFlash: 0.06,
  baseChromaticOffset: 0, maxChromaticOffset: 3.5, flashDecayRate: 6.5,
});

export function getCrtConfigForMode(mode: ThemeMode): Readonly<CrtShaderConfig> {
  return mode === 'light' ? CRT_LIGHT_CONFIG : CRT_DEFAULT_CONFIG;
}

const TIME_WRAP_SECONDS = 3600;
const FLASH_EPSILON = 0.002;

function clampFinite(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(Math.max(value, min), max);
}

/** Sanitizes and clamps CRT shader parameters so invalid values can never corrupt GLSL uniforms. */
export function normalizeCrtConfig(partial?: Partial<CrtShaderConfig>): CrtShaderConfig {
  const base = clampFinite(partial?.baseChromaticOffset, CRT_DEFAULT_CONFIG.baseChromaticOffset, 0, 4);
  const max = clampFinite(partial?.maxChromaticOffset, CRT_DEFAULT_CONFIG.maxChromaticOffset, base, 16);
  return {
    scanlinePitch: clampFinite(partial?.scanlinePitch, CRT_DEFAULT_CONFIG.scanlinePitch, 1.5, 16),
    scanlineAlpha: clampFinite(partial?.scanlineAlpha, CRT_DEFAULT_CONFIG.scanlineAlpha, 0, 0.5),
    scanlineSpeed: clampFinite(partial?.scanlineSpeed, CRT_DEFAULT_CONFIG.scanlineSpeed, 0, 60),
    vignetteStrength: clampFinite(partial?.vignetteStrength, CRT_DEFAULT_CONFIG.vignetteStrength, 0, 0.85),
    vignetteRadius: clampFinite(partial?.vignetteRadius, CRT_DEFAULT_CONFIG.vignetteRadius, 0.25, 1.25),
    vignetteBoostOnFlash: clampFinite(partial?.vignetteBoostOnFlash, CRT_DEFAULT_CONFIG.vignetteBoostOnFlash, 0, 0.4),
    baseChromaticOffset: base,
    maxChromaticOffset: max,
    flashDecayRate: clampFinite(partial?.flashDecayRate, CRT_DEFAULT_CONFIG.flashDecayRate, 0.5, 25),
  };
}

/**
 * Custom PixiJS v8 GLSL ES 3.00 CRT post-process fragment shader:
 * - Logical-pixel scanlines immune to DPR / TexturePool padding
 * - Soft radial vignette anchored to portrait stage bounds (no barrel distortion -> 1:1 touch accuracy)
 * - Clamped horizontal RGB chromatic aberration flash on combos & explosions
 */
export const CRT_FRAGMENT_GLSL = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uInputClamp;
uniform highp vec4 uOutputFrame;

uniform highp float uTime;
uniform float uScanlinePitch;
uniform float uScanlineAlpha;
uniform float uScanlineSpeed;
uniform float uVignetteStrength;
uniform float uVignetteRadius;
uniform float uChromaticOffset;
uniform float uFlashBoost;

void main() {
  vec2 logicalPos = vTextureCoord * uInputSize.xy;
  vec2 frameSize = max(uOutputFrame.zw, vec2(1.0));
  vec2 stageUv = clamp(logicalPos / frameSize, 0.0, 1.0);

  float chromaUv = uChromaticOffset * uInputSize.z;
  vec2 uvR = clamp(vTextureCoord + vec2(chromaUv, 0.0), uInputClamp.xy, uInputClamp.zw);
  vec2 uvB = clamp(vTextureCoord - vec2(chromaUv, 0.0), uInputClamp.xy, uInputClamp.zw);

  vec4 center = texture(uTexture, vTextureCoord);
  float r = texture(uTexture, uvR).r;
  float b = texture(uTexture, uvB).b;
  vec3 rgb = vec3(r, center.g, b);

  float pitch = max(uScanlinePitch, 1.0);
  float wave = 0.5 + 0.5 * sin((logicalPos.y + uTime * uScanlineSpeed) * (6.2831853 / pitch));
  rgb *= (1.0 - uScanlineAlpha * (1.0 - wave));

  vec2 centered = (stageUv - 0.5) * 2.0;
  float dist = length(centered);
  float vig = smoothstep(uVignetteRadius, 1.42, dist);
  rgb *= (1.0 - vig * uVignetteStrength);

  rgb = min(rgb + rgb * (uFlashBoost * 0.16), vec3(center.a));
  finalColor = vec4(rgb, center.a);
}
`;

/**
 * Pure deterministic CRT shader timing & chromatic flash envelope.
 * Zero PixiJS/WebGL dependency so unit tests can assert exact decay curves in Node.
 */
export class CrtFlashState {
  config: CrtShaderConfig;
  private timeSeconds = 0;
  private flash = 0;

  constructor(config?: Partial<CrtShaderConfig>) {
    this.config = normalizeCrtConfig(config);
  }

  setConfig(config?: Partial<CrtShaderConfig>): void {
    this.config = normalizeCrtConfig(config);
  }

  trigger(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity <= 0) return;
    const clamped = Math.min(1, intensity);
    if (clamped > this.flash) this.flash = clamped;
  }

  update(dtSeconds: number): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
    this.timeSeconds = (this.timeSeconds + dtSeconds) % TIME_WRAP_SECONDS;
    if (this.flash > 0) {
      this.flash *= Math.exp(-this.config.flashDecayRate * dtSeconds);
      if (this.flash < FLASH_EPSILON) this.flash = 0;
    }
  }

  reset(): void {
    this.flash = 0;
  }

  getTime(): number { return this.timeSeconds; }
  getFlash(): number { return this.flash; }

  getChromaticOffsetPx(): number {
    const { baseChromaticOffset, maxChromaticOffset } = this.config;
    return baseChromaticOffset + this.flash * (maxChromaticOffset - baseChromaticOffset);
  }

  getVignetteStrength(): number {
    return Math.min(0.92, this.config.vignetteStrength + this.flash * this.config.vignetteBoostOnFlash);
  }
}

export interface CrtFilterController {
  readonly filter: Filter;
  readonly config: CrtShaderConfig;
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  getThemeMode(): ThemeMode;
  setThemeMode(mode: ThemeMode): void;
  applyLayout(layout: PortraitLayout): void;
  triggerFlash(intensity: number): void;
  resetFlash(): void;
  update(dtSeconds: number): void;
  destroy(): void;
}

export function createCrtFilterController(
  target: Container,
  initialEnabled = true,
  configOverrides?: Partial<CrtShaderConfig>,
  initialMode: ThemeMode = 'dark',
): CrtFilterController {
  let themeMode: ThemeMode = initialMode;
  const resolveConfig = (mode: ThemeMode): CrtShaderConfig =>
    normalizeCrtConfig(configOverrides ? { ...getCrtConfigForMode(mode), ...configOverrides } : getCrtConfigForMode(mode));

  const state = new CrtFlashState(resolveConfig(initialMode));

  const uniforms = new UniformGroup({
    uTime: { value: 0, type: 'f32' },
    uScanlinePitch: { value: state.config.scanlinePitch, type: 'f32' },
    uScanlineAlpha: { value: state.config.scanlineAlpha, type: 'f32' },
    uScanlineSpeed: { value: state.config.scanlineSpeed, type: 'f32' },
    uVignetteStrength: { value: state.config.vignetteStrength, type: 'f32' },
    uVignetteRadius: { value: state.config.vignetteRadius, type: 'f32' },
    uChromaticOffset: { value: state.config.baseChromaticOffset, type: 'f32' },
    uFlashBoost: { value: 0, type: 'f32' },
  });

  const filter = new Filter({
    glProgram: GlProgram.from({
      vertex: defaultFilterVert,
      fragment: CRT_FRAGMENT_GLSL,
      name: 'blocktro-crt',
      preferredFragmentPrecision: 'highp',
    }),
    resources: { crtUniforms: uniforms },
    resolution: 'inherit',
    antialias: 'off',
    padding: 0,
    clipToViewport: true,
  });

  const filterList: [Filter] = [filter];
  const filterArea = new Rectangle(0, 0, 1, 1);
  let hasLayout = false;
  let enabled = false;

  const syncStaticUniforms = (): void => {
    const u = uniforms.uniforms;
    u.uScanlinePitch = state.config.scanlinePitch;
    u.uScanlineAlpha = state.config.scanlineAlpha;
    u.uScanlineSpeed = state.config.scanlineSpeed;
    u.uVignetteRadius = state.config.vignetteRadius;
  };

  const syncUniforms = (): void => {
    const u = uniforms.uniforms;
    u.uTime = state.getTime();
    u.uChromaticOffset = state.getChromaticOffsetPx();
    u.uVignetteStrength = state.getVignetteStrength();
    u.uFlashBoost = state.getFlash();
  };

  const setEnabled = (nextEnabled: boolean): void => {
    enabled = nextEnabled;
    filter.enabled = nextEnabled;
    if (nextEnabled) {
      if (hasLayout) target.filterArea = filterArea;
      target.filters = filterList;
      syncStaticUniforms();
      syncUniforms();
    } else {
      target.filters = null;
      target.filterArea = undefined;
    }
  };

  const setThemeMode = (mode: ThemeMode): void => {
    themeMode = mode;
    state.setConfig(resolveConfig(mode));
    syncStaticUniforms();
    if (enabled) syncUniforms();
  };

  setEnabled(initialEnabled);

  return {
    filter,
    get config() { return state.config; },
    isEnabled: () => enabled,
    setEnabled,
    getThemeMode: () => themeMode,
    setThemeMode,
    applyLayout(layout: PortraitLayout): void {
      const r = layout.stageRect;
      filterArea.x = r.x;
      filterArea.y = r.y;
      filterArea.width = Math.max(1, r.width);
      filterArea.height = Math.max(1, r.height);
      hasLayout = true;
      if (enabled) target.filterArea = filterArea;
    },
    triggerFlash(intensity: number): void {
      state.trigger(intensity);
      if (enabled) syncUniforms();
    },
    resetFlash(): void {
      state.reset();
      if (enabled) syncUniforms();
    },
    update(dtSeconds: number): void {
      state.update(dtSeconds);
      if (enabled) syncUniforms();
    },
    destroy(): void {
      target.filters = null;
      target.filterArea = undefined;
      filter.destroy();
    },
  };
}
