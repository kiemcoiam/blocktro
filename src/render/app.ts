import { Application, Container, Graphics, type Ticker } from 'pixi.js';
import { getBuffDefinition } from '../core/buffs';
import { getPieceById } from '../core/pieces';
import { RunController } from '../core/runController';
import type { DebugBridgeHandle } from '../debug/debugBridge';
import { createStorageService } from '../platform/storage';
import { createDomainEventBus } from '../shared/eventBus';
import { TRAY_SIZE } from '../shared/types';
import { createTileTextureAtlas } from '../themes/tileTextures';
import { createBuffPickerOverlay } from '../ui/buffPickerOverlay';
import {
  buildHudViewModel, buildRunOverModel, buildStageIntroModel, canInteractWithBoard, formatMoveHint,
  isNewBestScore, resolveRunSeed, shouldTickStageTimer, type HudTone, type UiScreen,
} from '../ui/hudModel';
import { HudView, hudToneToColor } from '../ui/hudView';
import { createGameOverlays } from '../ui/overlays';
import { BoardView } from './boardView';
import { BombController } from './bombController';
import { DragController, type DragHost } from './dragController';
import { clampResolution, computePortraitLayout, type PortraitLayout, type SafeAreaInsets } from './layout';
import { SkillBarView } from './skillBarView';
import { TrayView } from './trayView';

const COLORS = { bg: 0x070913, stage: 0x0c1124, cyan: 0x3bf0ff, magenta: 0xff3d8b, gold: 0xffc857, muted: 0x8ea4d2 } as const;
const INITIAL_SEED = 20261225;

// Compile-time static guard so Vite/Rollup strips debug code/CSS from Production builds.
const DEBUG_ENABLED =
  import.meta.env.VITE_ENABLE_DEBUG !== 'false' && import.meta.env.VITE_ENABLE_DEBUG !== '0' &&
  (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEBUG === 'true' || import.meta.env.VITE_ENABLE_DEBUG === '1');

function createSafeAreaProbe(): HTMLDivElement {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
  document.body.appendChild(probe); return probe;
}
const readSafeAreaInsets = (probe: HTMLDivElement): SafeAreaInsets => {
  const s = window.getComputedStyle(probe);
  return { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
};
const isEditableTarget = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const timerBucket = (s: number): number => (s < 10 ? Math.floor(s * 10) : Math.ceil(s));
const colorToTone = (c?: number): HudTone | undefined =>
  c === undefined ? undefined : c === COLORS.gold ? 'gold' : c === COLORS.magenta ? 'magenta' : c === COLORS.muted ? 'muted' : 'cyan';

export async function mountApp(container: HTMLElement): Promise<() => void> {
  const cappedResolution = clampResolution(window.devicePixelRatio || 1);
  const app = new Application();
  await app.init({ antialias: true, backgroundColor: COLORS.bg, resolution: cappedResolution, autoDensity: true, resizeTo: container, powerPreference: 'high-performance' });

  const storage = createStorageService();
  await storage.load();
  const debugBridgeMod = DEBUG_ENABLED ? await import('../debug/debugBridge') : null;
  container.replaceChildren(app.canvas);

  const safeProbe = createSafeAreaProbe();
  const tileAtlas = createTileTextureAtlas(app.renderer, { resolution: cappedResolution });
  const boardView = new BoardView(tileAtlas); const trayView = new TrayView(tileAtlas);
  const eventBus = createDomainEventBus(); const runController = new RunController({ seed: INITIAL_SEED, eventBus });

  let debugBridge: DebugBridgeHandle | null = null;
  let screen: UiScreen = 'TITLE'; let pauseFromTitle = false; let stageIntroActive = false;
  let bestBeforeRun = storage.getBestScore(); let autoSeedCounter = 0;
  const nextAutoSeed = (): number => (((Date.now() & 0x7fffffff) ^ Math.imul(++autoSeedCounter, 2654435761)) >>> 0) || 1;

  const root = new Container({ label: 'RootStage' });
  const cabinetBackdrop = new Graphics(); const scanlines = new Graphics({ eventMode: 'none' });

  const cancelInteractions = (): void => { dragController.cancelActiveDrag(); bombController.setArmed(false); };
  const canDragPlay = (): boolean => runController.getPhase() === 'PLAYING' && canInteractWithBoard(screen, stageIntroActive, bombController.isArmed());
  const showStageIntro = (): void => { stageIntroActive = true; overlays.showStageIntro(buildStageIntroModel(runController.getState())); };
  const closeTransient = (): void => { cancelInteractions(); overlays.dismissStageIntro(); stageIntroActive = false; };

  const syncPlayability = (): void => {
    const board = runController.getBoard();
    const playable = screen === 'PLAYING' && runController.getPhase() === 'PLAYING';
    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const piece = runController.getTraySlot(i);
      if (piece) trayView.setSlotPlayable(i, playable && board.canFitPiece(getPieceById(piece.defId)));
    }
  };

  const syncHud = (hintOverride?: string, hintColor?: number): void => {
    const state = runController.getState(); const settings = storage.getSettings();
    skillBarView.sync(state.buffs, state.phase, bombController.isArmed());
    const model = buildHudViewModel({
      state, bestScore: storage.getBestScore(), bestBeforeRun, bombArmed: bombController.isArmed(),
      audioMuted: settings.sfxMuted && settings.bgmMuted, debugEnabled: DEBUG_ENABLED,
      hintOverride, hintToneOverride: colorToTone(hintColor),
    });
    hudView.sync(model, skillBarView.hasAnyBadge());
    const showHint = bombController.isArmed() || model.needsRescue || Boolean(hintOverride) || (skillBarView.hasAnyBadge() && !skillBarView.hasAnySkillButton());
    skillBarView.syncHint(model.hintText, hintColor ?? hudToneToColor(model.hintTone), showHint);
  };

  const openTitleScreen = (): void => {
    closeTransient(); buffPicker.hide(); screen = 'TITLE'; pauseFromTitle = false;
    overlays.showTitle({ bestScore: storage.getBestScore() }); syncPlayability(); syncHud();
  };
  const openPauseModal = (fromTitle: boolean): void => {
    closeTransient(); pauseFromTitle = fromTitle; screen = 'PAUSED';
    const st = runController.getState();
    overlays.showPause({ stageNumber: st.stageNumber, runScore: st.runScore, seed: st.seed, settings: storage.getSettings(), fromTitle });
    syncPlayability();
  };
  const enterRunOver = (): void => {
    closeTransient(); buffPicker.hide();
    const st = runController.getState();
    storage.recordRunScore(st.runScore); screen = 'RUN_OVER';
    overlays.showRunOver(buildRunOverModel(st, storage.getBestScore(), isNewBestScore(st.runScore, bestBeforeRun)));
    syncPlayability(); syncHud(); debugBridge?.overlay.refreshNow();
  };

  const syncPhaseOverlays = (): void => {
    const st = runController.getState();
    if (st.phase === 'STAGE_CLEARED') {
      storage.recordRunScore(st.runScore); overlays.dismissStageIntro(); stageIntroActive = false; overlays.hideModal();
      screen = 'BUFF_PICKER';
      if (st.buffs.pendingChoices.length > 0 && !buffPicker.isVisible()) {
        buffPicker.show({ stageNumber: st.stageNumber, stageBonus: st.lastStageBonus, choices: st.buffs.pendingChoices, ownedStacks: st.buffs.stacks });
      }
      return;
    }
    if (buffPicker.isVisible()) buffPicker.hide();
    if (st.phase === 'RUN_OVER') { if (screen !== 'RUN_OVER') enterRunOver(); return; }
    if (screen === 'BUFF_PICKER' || screen === 'RUN_OVER') { overlays.hideModal(); screen = 'PLAYING'; }
  };

  const syncAll = (animateTray: boolean, hintOverride?: string, hintColor?: number): void => {
    boardView.clearPreview(); boardView.syncBoard(runController.getBoard());
    trayView.setTray(runController.getState().tray, animateTray);
    syncPhaseOverlays(); syncPlayability(); syncHud(hintOverride, hintColor); debugBridge?.overlay.refreshNow();
  };
  const startNewRun = (seedInput?: number | string, skipIntro = false): void => {
    closeTransient(); overlays.hideModal(); buffPicker.hide();
    bestBeforeRun = storage.getBestScore();
    runController.startRun(typeof seedInput === 'string' ? resolveRunSeed(seedInput, nextAutoSeed) : (seedInput ?? nextAutoSeed()));
    debugBridge?.onReset(runController.getState().seed);
    screen = 'PLAYING'; syncAll(true); if (!skipIntro) showStageIntro();
  };

  let trayRefilledThisMove = false; let goldSpawnedThisMove = false;
  eventBus.on('TRAY_REFILLED', () => { trayRefilledThisMove = true; });
  eventBus.on('GOLD_TILES_SPAWNED', () => { goldSpawnedThisMove = true; });

  const hudView = new HudView({
    onPauseTap: () => { if (screen === 'PLAYING') openPauseModal(false); else if (screen === 'TITLE') openPauseModal(true); },
    onAudioToggleTap: () => {
      const s = storage.getSettings(); const nextMuted = !(s.sfxMuted && s.bgmMuted);
      overlays.updatePauseSettings(storage.updateSettings({ sfxMuted: nextMuted, bgmMuted: nextMuted })); syncHud();
    },
    onStageTap: DEBUG_ENABLED ? () => debugBridge?.overlay.recordStageTap() : undefined,
  });

  const overlays = createGameOverlays({
    onPlay: (rawSeed) => startNewRun(rawSeed, false),
    onOpenSettingsFromTitle: () => openPauseModal(true),
    onResume: () => { if (pauseFromTitle) openTitleScreen(); else { overlays.hideModal(); screen = 'PLAYING'; syncPlayability(); syncHud(); } },
    onRestartRun: () => startNewRun(undefined, false),
    onReturnTitle: openTitleScreen,
    onNewRun: () => startNewRun(undefined, false),
    onToggleSetting: (key, nextValue) => {
      const updated = storage.updateSettings({ [key]: nextValue });
      scanlines.visible = updated.crtEnabled; overlays.updatePauseSettings(updated); syncHud();
    },
    onStageIntroDone: () => { stageIntroActive = false; },
  });

  const buffPicker = createBuffPickerOverlay({
    onPickBuff: (buffId) => {
      cancelInteractions();
      if (runController.pickBuff(buffId)) {
        const def = getBuffDefinition(buffId); screen = 'PLAYING';
        syncAll(true, `${def.name} LV.${runController.getBuffLevel(buffId)}`, def.accentColor); showStageIntro();
      }
    },
    onSkip: () => { cancelInteractions(); if (runController.advanceToNextStage()) { screen = 'PLAYING'; syncAll(true); showStageIntro(); } },
  });

  const bombController = new BombController({
    canvas: app.canvas, boardView,
    host: {
      onDetonate: (row, col) => {
        const res = runController.useBomb(row, col);
        if (!res.ok || !res.bombResult) { syncHud('EMPTY 3×3 ZONE', COLORS.magenta); return false; }
        debugBridge?.markSnapshotMode();
        const b = res.bombResult;
        syncAll(false, b.bonusPoints > 0 ? `BLAST -${b.destroyedCells.length} (+${b.bonusPoints})` : `BLAST -${b.destroyedCells.length}`, COLORS.gold);
        return true;
      },
      onArmChange: () => syncHud(),
    },
  });

  const skillBarView = new SkillBarView({
    onRerollTap: () => {
      if (screen !== 'PLAYING' || stageIntroActive || runController.getPhase() !== 'PLAYING') return;
      cancelInteractions();
      if (runController.useReroll()) { debugBridge?.markSnapshotMode(); syncAll(true, 'TRAY REROLLED!', COLORS.cyan); }
    },
    onBombTap: () => {
      if (screen !== 'PLAYING' || stageIntroActive || runController.getPhase() !== 'PLAYING') return;
      if (bombController.isArmed()) { bombController.setArmed(false); return; }
      if (runController.getState().buffs.bombCharges > 0) { dragController.cancelActiveDrag(); bombController.setArmed(true); }
    },
  });

  const dragHost: DragHost = {
    getPiece: (slotIndex) => (canDragPlay() ? runController.getTraySlot(slotIndex) : null),
    canPlacePiece: (def, row, col) => canDragPlay() && runController.getBoard().canPlacePiece(def, row, col),
    previewPlacement: (def, row, col) => runController.getBoard().previewPlacement(def, row, col),
    onCommitPlacement: (slotIndex, originRow, originCol) => {
      trayRefilledThisMove = false; goldSpawnedThisMove = false;
      const outcome = runController.placePiece(slotIndex, originRow, originCol);
      if (!outcome.ok || !outcome.placeResult || !outcome.scoreBreakdown) return false;
      debugBridge?.recordPlacement(slotIndex, originRow, originCol);
      boardView.syncBoard(runController.getBoard());
      if (trayRefilledThisMove) trayView.setTray(runController.getState().tray, true); else trayView.clearSlot(slotIndex);
      syncPhaseOverlays(); syncPlayability();
      const hint = runController.getPhase() === 'PLAYING' ? formatMoveHint(outcome.placeResult, outcome.scoreBreakdown, goldSpawnedThisMove) : null;
      syncHud(hint?.text, hint ? hudToneToColor(hint.tone) : undefined); debugBridge?.overlay.refreshNow();
      return true;
    },
  };

  const dragController = new DragController({ canvas: app.canvas, atlas: tileAtlas, boardView, trayView, host: dragHost });
  root.addChild(cabinetBackdrop, hudView.container, boardView.container, trayView.container, skillBarView.container, dragController.container, scanlines);
  app.stage.addChild(root);

  if (debugBridgeMod) {
    debugBridge = debugBridgeMod.createDebugBridge({
      runController, cancelInteractions, resetSession: (seed) => startNewRun(seed, true),
      syncAll: (animateTray, hintOverride, hintColor) => {
        if (screen === 'TITLE' || screen === 'PAUSED') { overlays.hideModal(); screen = 'PLAYING'; }
        syncAll(animateTray, hintOverride, hintColor);
      },
    });
  }

  const handleResize = (): void => {
    const vp = window.visualViewport;
    const layout: PortraitLayout = computePortraitLayout(
      { width: container.clientWidth || Math.round(vp?.width ?? window.innerWidth), height: container.clientHeight || Math.round(vp?.height ?? window.innerHeight) },
      readSafeAreaInsets(safeProbe),
    );
    const { stageRect } = layout;
    cabinetBackdrop.clear().roundRect(stageRect.x + 1, stageRect.y + 1, stageRect.width - 2, stageRect.height - 2, 16)
      .fill({ color: COLORS.stage, alpha: 0.98 }).stroke({ width: 1.5, color: COLORS.cyan, alpha: 0.24 });
    scanlines.clear();
    for (let y = stageRect.y + 4; y < stageRect.y + stageRect.height - 4; y += 4) scanlines.moveTo(stageRect.x + 6, y).lineTo(stageRect.x + stageRect.width - 6, y);
    scanlines.stroke({ width: 1, color: 0x000000, alpha: 0.12 });
    hudView.applyLayout(layout); boardView.applyLayout(layout); trayView.applyLayout(layout);
    dragController.applyLayout(layout); skillBarView.applyLayout(layout); bombController.applyLayout(layout);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isEditableTarget(event.target)) return;
    if (event.code === 'Escape') {
      if (bombController.isArmed()) { event.preventDefault(); bombController.setArmed(false); return; }
      if (screen === 'PLAYING') { event.preventDefault(); openPauseModal(false); return; }
      if (screen === 'PAUSED') { event.preventDefault(); if (pauseFromTitle) openTitleScreen(); else { overlays.hideModal(); screen = 'PLAYING'; syncPlayability(); } return; }
    }
    if ((event.code === 'Space' || event.code === 'Enter') && screen === 'RUN_OVER' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); startNewRun(undefined, false); }
    else if (event.code === 'KeyR' && screen === 'PLAYING') { event.preventDefault(); startNewRun(undefined, false); }
  };

  const onTick = (ticker: Ticker): void => {
    const dt = Math.min(0.05, ticker.deltaMS * 0.001);
    hudView.update(dt); boardView.update(dt); trayView.update(dt); dragController.update(dt); skillBarView.update(dt);
    const prevRem = runController.getRemainingTimeSeconds();
    if (prevRem !== null && shouldTickStageTimer(screen, stageIntroActive, runController.getPhase())) {
      const timedOut = runController.tickTimer(dt);
      if (timedOut) enterRunOver();
      else if (timerBucket(prevRem) !== timerBucket(runController.getRemainingTimeSeconds() ?? 0)) syncHud();
    }
    debugBridge?.overlay.tick(ticker.deltaMS);
  };

  scanlines.visible = storage.getSettings().crtEnabled;
  window.addEventListener('keydown', onKeyDown); window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize); window.visualViewport?.addEventListener('resize', handleResize);
  app.ticker.add(onTick); handleResize();
  boardView.syncBoard(runController.getBoard()); trayView.setTray(runController.getState().tray, false);
  openTitleScreen();

  return () => {
    app.ticker.remove(onTick); window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', handleResize); window.removeEventListener('orientationchange', handleResize);
    window.visualViewport?.removeEventListener('resize', handleResize);
    overlays.destroy(); buffPicker.destroy(); bombController.destroy(); skillBarView.destroy();
    hudView.destroy(); debugBridge?.destroy(); safeProbe.remove();
    dragController.destroy(); boardView.destroy(); trayView.destroy(); tileAtlas.destroy();
    app.destroy({ removeView: true }, { children: true });
  };
}
