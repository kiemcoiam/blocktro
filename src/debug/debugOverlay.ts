import { ALL_DEBUG_GRANTABLE_REWARDS } from '../core/rewardCatalog';
import type { ObjectiveType, RewardCardId, ThemeId } from '../shared/types';
import './debugOverlay.css';

const PERF_REFRESH_MS = 250;
const STAGE_TAP_TARGET = 5;
const STAGE_TAP_GAP_MS = 600;
const DEFAULT_SPAWN_CORE_COUNT = 3;

const OBJECTIVE_OPTIONS: readonly ObjectiveType[] = [
  'SCORE_TARGET', 'TIME_ATTACK', 'COMBO_STREAK', 'BIG_BLAST', 'LINE_HUNTER',
  'CORE_BREAKER', 'DOUBLE_TROUBLE', 'GOLD_RUSH', 'CROSS_BLITZ', 'SURVIVAL_WAVE',
];
const THEME_OPTIONS: readonly ThemeId[] = ['DEEP_SPACE', 'SOLAR_DESERT', 'ABYSSAL_SEA', 'MIDNIGHT_SKY', 'ALIEN_PLANET'];
const REWARD_OPTIONS: readonly RewardCardId[] = ALL_DEBUG_GRANTABLE_REWARDS;

export interface DebugTelemetrySnapshot {
  readonly seed: number;
  readonly moveCount: number;
  readonly occupiedCells: number;
  readonly coreCount: number;
  readonly stageScore: number;
  readonly comboCount: number;
  readonly activeParticles?: number | null;
  readonly stageNumber?: number;
  readonly objectiveType?: ObjectiveType;
  readonly themeId?: ThemeId;
  readonly phase?: string;
  readonly buffCount?: number;
  readonly activeModsCount?: number;
}

export interface DebugActionFeedback { readonly ok: boolean; readonly message: string; }

export interface DebugOverlayHost {
  getSnapshot: () => DebugTelemetrySnapshot;
  exportReplayJson: () => string;
  loadReplayJson: (rawJson: string) => DebugActionFeedback;
  resetToSeed: (seed: number | string) => void;
  redealTray: () => void;
  clearBoard: () => void;
  spawnCoreTiles: (count: number) => void;
  onNextStage?: () => void;
  onWinStage?: () => void;
  onTriggerFail?: () => void;
  onSelectObjective?: (objective: ObjectiveType) => void;
  onSelectTheme?: (theme: ThemeId) => void;
  onCycleTheme?: () => ThemeId | void;
  onGrantBuff?: (cardId: RewardCardId) => void;
  onToggleCrt?: (enabled: boolean) => void;
  getCrtEnabled?: () => boolean;
}

export interface DebugOverlayController {
  readonly isVisible: () => boolean;
  setVisible: (visible: boolean) => void;
  toggle: () => void;
  recordStageTap: (nowMs?: number) => boolean;
  tick: (deltaMS: number) => void;
  refreshNow: () => void;
  destroy: () => void;
}

/** Pure 5-tap trigger detector for the STAGE badge on iPhone. */
export class StageTapDetector {
  private readonly requiredTaps: number;
  private readonly maxGapMs: number;
  private count = 0;
  private lastTapMs = -Infinity;

  constructor(requiredTaps = STAGE_TAP_TARGET, maxGapMs = STAGE_TAP_GAP_MS) {
    this.requiredTaps = requiredTaps;
    this.maxGapMs = maxGapMs;
  }

  recordTap(nowMs = performance.now()): boolean {
    this.count = nowMs - this.lastTapMs <= this.maxGapMs ? this.count + 1 : 1;
    this.lastTapMs = nowMs;
    if (this.count >= this.requiredTaps) { this.count = 0; this.lastTapMs = -Infinity; return true; }
    return false;
  }

  reset(): void { this.count = 0; this.lastTapMs = -Infinity; }
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function readJsHeapMb(): string {
  const perf = performance as Performance & { memory?: { usedJSHeapSize: number } };
  if (!perf.memory || !Number.isFinite(perf.memory.usedJSHeapSize)) return 'N/A';
  return `${(perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1)}MB`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const mkRow = (...children: HTMLElement[]): HTMLDivElement => { const r = el('div', 'dbg-row'); r.append(...children); return r; };
const mkSection = (label: string, ...children: HTMLElement[]): HTMLDivElement => { const s = el('div', 'dbg-section'); s.append(el('span', 'dbg-label', label), ...children); return s; };

function mkSelect<T extends string>(options: readonly T[], disabled: boolean): HTMLSelectElement {
  const select = el('select', 'dbg-select');
  select.disabled = disabled;
  for (const value of options) {
    const opt = document.createElement('option');
    opt.value = value; opt.textContent = value;
    select.appendChild(opt);
  }
  return select;
}

function mkBtn(label: string, onClick: () => void, signal: AbortSignal, variant = '', disabled = false): HTMLButtonElement {
  const btn = el('button', variant ? `dbg-btn ${variant}` : 'dbg-btn', label);
  btn.type = 'button'; btn.disabled = disabled;
  if (!disabled) btn.addEventListener('click', onClick, { signal });
  return btn;
}

export function createDebugOverlay(host: DebugOverlayHost, mountParent: HTMLElement = document.body): DebugOverlayController {
  const abort = new AbortController();
  const { signal } = abort;
  const tapDetector = new StageTapDetector();
  const root = el('aside', 'dbg-overlay');
  root.hidden = true;
  root.setAttribute('aria-label', 'BLOCKTRO Debug Overlay');

  let visible = false;
  let fpsAccumMs = 0;
  let fpsFrames = 0;
  let currentFps = 60;
  let lastPerfText = '';
  let lastMetaText = '';
  let lastSeedShown = -1;

  const perfLine = el('div', 'dbg-perf', 'FPS --  |  FX N/A  |  MEM N/A');
  const metaLine = el('div', 'dbg-meta', 'SEED -  |  MOVES 0  |  CELLS 0/64  |  CORE 0');
  const seedInput = el('input', 'dbg-input'); seedInput.type = 'text'; seedInput.placeholder = 'Seed (number or text)';
  const jsonBox = el('textarea', 'dbg-json'); jsonBox.placeholder = 'Replay or Snapshot JSON (copy / paste)...';
  const statusLine = el('div', 'dbg-status', '');
  const objSelect = mkSelect(OBJECTIVE_OPTIONS, !host.onSelectObjective);
  const themeEnabled = Boolean(host.onSelectTheme || host.onCycleTheme);
  const themeSelect = mkSelect(THEME_OPTIONS, !host.onSelectTheme);
  const buffSelect = mkSelect(REWARD_OPTIONS, !host.onGrantBuff);

  const setStatus = (message: string, isError = false): void => {
    statusLine.textContent = message;
    statusLine.className = isError ? 'dbg-status dbg-status--error' : 'dbg-status';
  };

  const syncTelemetry = (): void => {
    const snap = host.getSnapshot();
    const nextPerf = `FPS ${currentFps}  |  FX ${snap.activeParticles == null ? 'N/A' : snap.activeParticles}  |  MEM ${readJsHeapMb()}`;
    if (nextPerf !== lastPerfText) { perfLine.textContent = nextPerf; lastPerfText = nextPerf; }
    const stagePrefix = snap.stageNumber !== undefined && snap.objectiveType ? `STG ${snap.stageNumber} ${snap.objectiveType}${snap.phase ? ` [${snap.phase}]` : ''}  |  ` : '';
    const themeSuffix = snap.themeId ? `  |  THM ${snap.themeId}` : '';
    const buffSuffix = snap.buffCount !== undefined ? `  |  BUFFS ${snap.buffCount}${snap.activeModsCount ? `+${snap.activeModsCount}M` : ''}` : '';
    const nextMeta = `${stagePrefix}SEED ${snap.seed}  |  MOVES ${snap.moveCount}  |  CELLS ${snap.occupiedCells}/64  |  CORE ${snap.coreCount}${buffSuffix}${themeSuffix}`;
    if (nextMeta !== lastMetaText) { metaLine.textContent = nextMeta; lastMetaText = nextMeta; }
    if (snap.objectiveType && document.activeElement !== objSelect && objSelect.value !== snap.objectiveType) objSelect.value = snap.objectiveType;
    if (snap.themeId && document.activeElement !== themeSelect && themeSelect.value !== snap.themeId) themeSelect.value = snap.themeId;
    if (snap.seed !== lastSeedShown && document.activeElement !== seedInput) { seedInput.value = String(snap.seed); lastSeedShown = snap.seed; }
    if (host.onToggleCrt && host.getCrtEnabled) crtBtn.textContent = `CRT: ${host.getCrtEnabled() ? 'ON' : 'OFF'}`;
  };

  const setVisible = (next: boolean): void => {
    if (visible === next) return;
    visible = next; root.hidden = !next; fpsAccumMs = 0; fpsFrames = 0;
    if (next) syncTelemetry();
  };

  const copyReplay = async (): Promise<void> => {
    const json = host.exportReplayJson();
    jsonBox.value = json;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(json); setStatus(`Copied JSON (${json.length} chars)`); return; }
    } catch { /* Fallback below for HTTP LAN on iPhone Safari */ }
    jsonBox.focus(); jsonBox.select(); jsonBox.setSelectionRange(0, json.length);
    const copied = typeof document.execCommand === 'function' && document.execCommand('copy');
    setStatus(copied ? `Copied JSON (${json.length} chars)` : 'JSON ready in box — tap & Copy');
  };

  const closeBtn = mkBtn('CLOSE [D]', () => setVisible(false), signal, 'dbg-btn--danger');
  closeBtn.style.flex = '0 0 auto';
  const head = el('div', 'dbg-head');
  head.append(el('span', 'dbg-title', 'BLOCKTRO DEBUG'), closeBtn);

  const applySeed = (): void => {
    const raw = seedInput.value.trim();
    if (!raw) { setStatus('Enter a seed value first', true); return; }
    host.resetToSeed(/^-?\d+$/.test(raw) ? Number(raw) : raw);
    syncTelemetry(); setStatus(`Reset to seed ${host.getSnapshot().seed}`);
  };

  const crtBtn = mkBtn(
    host.onToggleCrt ? `CRT: ${host.getCrtEnabled?.() ? 'ON' : 'OFF'}` : 'CRT (M4.2)',
    () => { if (!host.onToggleCrt) return; const next = !(host.getCrtEnabled?.() ?? true); host.onToggleCrt(next); crtBtn.textContent = `CRT: ${next ? 'ON' : 'OFF'}`; },
    signal, '', !host.onToggleCrt,
  );

  if (host.onSelectTheme) {
    themeSelect.addEventListener('change', () => {
      const picked = themeSelect.value as ThemeId;
      host.onSelectTheme?.(picked);
      syncTelemetry();
      setStatus(`Theme: ${picked}`);
    }, { signal });
  }

  const cycleTheme = (): void => {
    let nextTheme: ThemeId | undefined;
    if (host.onCycleTheme) {
      const res = host.onCycleTheme();
      if (res) nextTheme = res;
    } else if (host.onSelectTheme) {
      const idx = THEME_OPTIONS.indexOf(themeSelect.value as ThemeId);
      nextTheme = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length]!;
      host.onSelectTheme(nextTheme);
    }
    const shown = nextTheme ?? host.getSnapshot().themeId ?? (themeSelect.value as ThemeId);
    themeSelect.value = shown;
    syncTelemetry();
    setStatus(`Theme: ${shown}`);
  };

  root.append(
    head,
    mkSection('PERF & STATE', perfLine, metaLine),
    mkSection(
      'DETERMINISTIC SEED & REPLAY',
      mkRow(seedInput, mkBtn('APPLY SEED', applySeed, signal, 'dbg-btn--accent'), mkBtn('RESET SEED', () => { const s = host.getSnapshot().seed; host.resetToSeed(s); syncTelemetry(); setStatus(`Restarted seed ${s}`); }, signal)),
      mkRow(mkBtn('COPY REPLAY', () => { void copyReplay(); }, signal, 'dbg-btn--accent'), mkBtn('LOAD REPLAY', () => { const fb = host.loadReplayJson(jsonBox.value); setStatus(fb.message, !fb.ok); if (fb.ok) syncTelemetry(); }, signal)),
      jsonBox, statusLine,
    ),
    mkSection(
      'BOARD & TRAY CHEATS',
      mkRow(
        mkBtn('REDEAL TRAY', () => { host.redealTray(); syncTelemetry(); setStatus('Redeal tray applied'); }, signal),
        mkBtn('CLEAR BOARD', () => { host.clearBoard(); syncTelemetry(); setStatus('Board cleared'); }, signal, 'dbg-btn--danger'),
        mkBtn(`SPAWN ${DEFAULT_SPAWN_CORE_COUNT} CORE`, () => { host.spawnCoreTiles(DEFAULT_SPAWN_CORE_COUNT); syncTelemetry(); setStatus(`Spawned ${DEFAULT_SPAWN_CORE_COUNT} CORE tiles`); }, signal, 'dbg-btn--accent'),
      ),
    ),
    mkSection(
      'M3–M4 HOOKS (OBJ / THEME / BUFF / CRT)',
      mkRow(
        mkBtn('NEXT STAGE', () => { host.onNextStage?.(); syncTelemetry(); setStatus(`Jumped to Stage ${host.getSnapshot().stageNumber ?? ''}`); }, signal, '', !host.onNextStage),
        mkBtn('WIN STAGE', () => { host.onWinStage?.(); syncTelemetry(); setStatus('Stage force-cleared'); }, signal, '', !host.onWinStage),
        mkBtn('FAIL RUN', () => { host.onTriggerFail?.(); syncTelemetry(); setStatus('Run force-failed'); }, signal, 'dbg-btn--danger', !host.onTriggerFail),
      ),
      mkRow(objSelect, mkBtn('SET OBJ', () => { const o = objSelect.value as ObjectiveType; host.onSelectObjective?.(o); syncTelemetry(); setStatus(`Objective set to ${o}`); }, signal, '', !host.onSelectObjective)),
      mkRow(themeSelect, mkBtn('THEME', cycleTheme, signal, 'dbg-btn--accent', !themeEnabled)),
      mkRow(
        buffSelect,
        mkBtn(
          'REWARD',
          () => {
            const b = buffSelect.value as RewardCardId;
            host.onGrantBuff?.(b);
            syncTelemetry();
            setStatus(`Granted ${b}`);
          },
          signal,
          'dbg-btn--accent',
          !host.onGrantBuff,
        ),
        crtBtn,
      ),
    ),
  );
  mountParent.appendChild(root);

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape' && visible) { event.preventDefault(); setVisible(false); return; }
    if (event.code === 'KeyD' && !isEditableElement(event.target)) { event.preventDefault(); setVisible(!visible); }
  }, { signal });

  return {
    isVisible: () => visible,
    setVisible,
    toggle: () => setVisible(!visible),
    recordStageTap: (nowMs?: number) => { const triggered = tapDetector.recordTap(nowMs); if (triggered) setVisible(!visible); return triggered; },
    tick: (deltaMS: number) => {
      if (!visible) return;
      fpsAccumMs += deltaMS; fpsFrames += 1;
      if (fpsAccumMs < PERF_REFRESH_MS) return;
      currentFps = Math.round((fpsFrames * 1000) / fpsAccumMs);
      fpsAccumMs = 0; fpsFrames = 0;
      syncTelemetry();
    },
    refreshNow: () => { if (visible) syncTelemetry(); },
    destroy: () => { abort.abort(); root.remove(); },
  };
}
