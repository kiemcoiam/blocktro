import { Application, Container, Graphics, Rectangle, Text, type FederatedPointerEvent, type Ticker } from 'pixi.js';
import { getBuffDefinition } from '../core/buffs';
import { formatObjectiveSummary } from '../core/objectives';
import { getPieceById } from '../core/pieces';
import { RunController } from '../core/runController';
import type { ScoreBreakdown } from '../core/scoring';
import type { DebugBridgeHandle } from '../debug/debugBridge';
import { createDomainEventBus } from '../shared/eventBus';
import { TRAY_SIZE, type PlaceResult, type RunFailReason } from '../shared/types';
import { createTileTextureAtlas } from '../themes/tileTextures';
import { createBuffPickerOverlay } from '../ui/buffPickerOverlay';
import { BoardView } from './boardView';
import { BombController } from './bombController';
import { DragController, type DragHost } from './dragController';
import { clampResolution, computePortraitLayout, type PortraitLayout, type SafeAreaInsets } from './layout';
import { SkillBarView } from './skillBarView';
import { TrayView } from './trayView';

const COLORS = { bg: 0x070913, stage: 0x0c1124, panel: 0x121933, cyan: 0x3bf0ff, magenta: 0xff3d8b, gold: 0xffc857, muted: 0x8ea4d2, text: 0xf0f6ff } as const;
const MONO_FONT = '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace';
const INITIAL_SEED = 20261225;

// Compile-time static guard so Vite/Rollup strips debug code/CSS from Production builds.
const DEBUG_ENABLED =
  import.meta.env.VITE_ENABLE_DEBUG !== 'false' && import.meta.env.VITE_ENABLE_DEBUG !== '0' &&
  (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEBUG === 'true' || import.meta.env.VITE_ENABLE_DEBUG === '1');

function createSafeAreaProbe(): HTMLDivElement {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
  document.body.appendChild(probe);
  return probe;
}

const readSafeAreaInsets = (probe: HTMLDivElement): SafeAreaInsets => {
  const s = window.getComputedStyle(probe);
  return { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
};

function createMonoText(text: string, fontSize: number, fill: number, anchorX = 0.5): Text {
  const label = new Text({ text, style: { fontFamily: MONO_FONT, fontSize, fontWeight: 'bold', letterSpacing: 1.1, fill } });
  label.anchor.set(anchorX, 0.5);
  return label;
}

const isEditableTarget = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const formatFailLabel = (r: RunFailReason | null): string => (r === 'TIME_UP' ? 'TIME UP' : r === 'OUT_OF_MOVES' ? 'OUT OF MOVES' : 'NO MOVES');
const timerBucket = (s: number): number => (s < 10 ? Math.floor(s * 10) : Math.ceil(s));

function formatMoveHint(r: PlaceResult, b: ScoreBreakdown, goldSpawned: boolean): { text: string; color: number } {
  if (goldSpawned) return { text: `MIDAS GOLD!  +${b.totalPoints}`, color: COLORS.gold };
  if (r.isAllClear) return { text: `ALL CLEAR!  +${b.totalPoints}`, color: COLORS.gold };
  if (b.didTriggerComboHit) return { text: `COMBO x${b.comboCount}!  +${b.totalPoints}`, color: COLORS.gold };
  if (r.linesCleared >= 3) return { text: `${r.linesCleared >= 4 ? `MEGA x${r.linesCleared}` : 'TRIPLE'}!  +${b.totalPoints}`, color: COLORS.magenta };
  if (r.linesCleared >= 1) return { text: `${r.linesCleared === 2 ? 'DOUBLE' : 'LINE'}!  +${b.totalPoints}`, color: COLORS.cyan };
  if (b.comboActive) return { text: `COMBO x${b.comboCount}  +${b.totalPoints}`, color: COLORS.gold };
  return { text: `+${b.totalPoints} PTS`, color: COLORS.muted };
}

export async function mountApp(container: HTMLElement): Promise<() => void> {
  const cappedResolution = clampResolution(window.devicePixelRatio || 1);
  const app = new Application();
  await app.init({ antialias: true, backgroundColor: COLORS.bg, resolution: cappedResolution, autoDensity: true, resizeTo: container, powerPreference: 'high-performance' });

  const debugBridgeMod = DEBUG_ENABLED ? await import('../debug/debugBridge') : null;
  container.replaceChildren(app.canvas);
  const safeProbe = createSafeAreaProbe();
  const tileAtlas = createTileTextureAtlas(app.renderer, { resolution: cappedResolution });
  const boardView = new BoardView(tileAtlas); const trayView = new TrayView(tileAtlas);
  const eventBus = createDomainEventBus(); const runController = new RunController({ seed: INITIAL_SEED, eventBus });
  let debugBridge: DebugBridgeHandle | null = null; let sessionBest = 0; let lastSkillBarW = 340;

  const root = new Container({ label: 'RootStage' });
  const cabinetBackdrop = new Graphics(); const hudPanel = new Graphics({ eventMode: 'static', cursor: 'pointer' });
  const scanlines = new Graphics({ eventMode: 'none' });
  const stageBadge = createMonoText('STAGE 1', 12, COLORS.gold, 0);
  const scoreStat = createMonoText('SCORE 0   TOTAL 0   BEST 0', 11, COLORS.text, 1);
  const objectiveText = createMonoText('', 11, COLORS.cyan);
  const hudHintText = createMonoText('', 9, COLORS.magenta); const skillHintText = createMonoText('', 9, COLORS.muted);

  const canDragPlay = (): boolean => runController.getPhase() === 'PLAYING' && !bombController.isArmed() && !buffPicker.isVisible();

  const syncPlayability = (): void => {
    const board = runController.getBoard();
    const playing = runController.getPhase() === 'PLAYING';
    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const piece = runController.getTraySlot(i);
      if (piece) trayView.setSlotPlayable(i, playing && board.canFitPiece(getPieceById(piece.defId)));
    }
  };

  const syncHud = (hintOverride?: string, hintColor?: number): void => {
    const state = runController.getState();
    if (state.runScore > sessionBest) sessionBest = state.runScore;
    if (stageBadge.text !== `STAGE ${state.stageNumber}`) stageBadge.text = `STAGE ${state.stageNumber}`;
    const nextScore = `SCORE ${state.stageScore}   TOTAL ${state.runScore}   BEST ${sessionBest}`;
    if (scoreStat.text !== nextScore) scoreStat.text = nextScore;

    skillBarView.sync(state.buffs, state.phase, bombController.isArmed());
    const needsRescue = state.phase === 'PLAYING' && !state.hasAnyValidMove && (state.buffs.rerollCharges > 0 || state.buffs.bombCharges > 0);
    let nextBanner: string;
    let bannerColor: number = COLORS.cyan;
    let defaultHint = DEBUG_ENABLED ? 'DEBUG [D] / 5×STAGE  •  R NEW RUN' : 'DRAG PIECES TO GRID  •  R NEW RUN';
    let defaultHintColor: number = COLORS.magenta;

    if (state.phase === 'STAGE_CLEARED') {
      nextBanner = `STAGE ${state.stageNumber} CLEAR! +${state.lastStageBonus}`;
      bannerColor = COLORS.gold; defaultHint = 'CHOOSE 1 RELIC TO ADVANCE'; defaultHintColor = COLORS.gold;
    } else if (state.phase === 'RUN_OVER') {
      nextBanner = `RUN OVER (${formatFailLabel(state.failReason)})  •  TAP HUD / SPACE`;
      bannerColor = COLORS.magenta; defaultHint = `FINAL SCORE ${state.runScore}  •  TAP HUD FOR NEW RUN`;
    } else {
      nextBanner = formatObjectiveSummary(state.objective);
      const urgent = (state.objective.remainingTimeSeconds !== null && state.objective.remainingTimeSeconds < 10) || (state.objective.remainingMoves !== null && state.objective.remainingMoves <= 2);
      bannerColor = urgent ? COLORS.magenta : state.objective.config.type === 'CORE_BREAKER' ? COLORS.gold : COLORS.cyan;
      if (bombController.isArmed()) { defaultHint = 'TAP BOARD 3×3'; defaultHintColor = COLORS.gold; }
      else if (needsRescue) { defaultHint = 'USE REROLL / BOMB!'; defaultHintColor = COLORS.gold; }
    }
    if (objectiveText.text !== nextBanner) objectiveText.text = nextBanner;
    objectiveText.style.fill = bannerColor;

    const hintText = hintOverride ?? defaultHint;
    const resolvedColor = hintColor ?? defaultHintColor;
    const showBadgesInHud = skillBarView.hasAnyBadge();
    hudHintText.visible = !showBadgesInHud;
    if (!showBadgesInHud) {
      if (hudHintText.text !== hintText) hudHintText.text = hintText;
      hudHintText.style.fill = resolvedColor;
    }
    const hasSkillBtns = skillBarView.hasAnySkillButton();
    skillHintText.visible = bombController.isArmed() || needsRescue || Boolean(hintOverride) || (showBadgesInHud && !hasSkillBtns);
    if (skillHintText.visible) {
      if (skillHintText.text !== hintText) skillHintText.text = hintText;
      skillHintText.style.fill = resolvedColor;
      skillHintText.scale.set(1);
      const maxW = hasSkillBtns ? Math.max(56, lastSkillBarW - 216) : Math.max(80, lastSkillBarW - 12);
      if (skillHintText.width > maxW) skillHintText.scale.set(maxW / skillHintText.width);
    }
  };

  const syncBuffPicker = (): void => {
    const st = runController.getState();
    if (st.phase === 'STAGE_CLEARED' && st.buffs.pendingChoices.length > 0) {
      if (!buffPicker.isVisible()) buffPicker.show({ stageNumber: st.stageNumber, stageBonus: st.lastStageBonus, choices: st.buffs.pendingChoices, ownedStacks: st.buffs.stacks });
    } else if (buffPicker.isVisible()) buffPicker.hide();
  };

  const syncAll = (animateTray: boolean, hintOverride?: string, hintColor?: number): void => {
    boardView.clearPreview(); boardView.syncBoard(runController.getBoard());
    trayView.setTray(runController.getState().tray, animateTray);
    syncPlayability(); syncHud(hintOverride, hintColor); syncBuffPicker(); debugBridge?.overlay.refreshNow();
  };

  let trayRefilledThisMove = false; let goldSpawnedThisMove = false;
  eventBus.on('TRAY_REFILLED', () => { trayRefilledThisMove = true; });
  eventBus.on('GOLD_TILES_SPAWNED', () => { goldSpawnedThisMove = true; });

  const buffPicker = createBuffPickerOverlay({
    onPickBuff: (buffId) => {
      cancelInteractions();
      if (runController.pickBuff(buffId)) { const def = getBuffDefinition(buffId); syncAll(true, `${def.name} LV.${runController.getBuffLevel(buffId)}`, def.accentColor); }
    },
    onSkip: () => { cancelInteractions(); if (runController.advanceToNextStage()) syncAll(true); },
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
      if (runController.getPhase() !== 'PLAYING' || buffPicker.isVisible()) return;
      cancelInteractions();
      if (runController.useReroll()) { debugBridge?.markSnapshotMode(); syncAll(true, 'TRAY REROLLED!', COLORS.cyan); }
    },
    onBombTap: () => {
      if (runController.getPhase() !== 'PLAYING' || buffPicker.isVisible()) return;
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
      if (trayRefilledThisMove) trayView.setTray(runController.getState().tray, true);
      else trayView.clearSlot(slotIndex);
      syncPlayability();
      const hint = runController.getPhase() === 'PLAYING' ? formatMoveHint(outcome.placeResult, outcome.scoreBreakdown, goldSpawnedThisMove) : null;
      syncHud(hint?.text, hint?.color); syncBuffPicker(); debugBridge?.overlay.refreshNow();
      return true;
    },
  };

  const dragController = new DragController({ canvas: app.canvas, atlas: tileAtlas, boardView, trayView, host: dragHost });
  root.addChild(cabinetBackdrop, hudPanel, stageBadge, scoreStat, objectiveText, hudHintText, boardView.container, trayView.container, skillHintText, skillBarView.container, dragController.container, scanlines);
  app.stage.addChild(root);

  const cancelInteractions = (): void => { dragController.cancelActiveDrag(); bombController.setArmed(false); };
  const resetSession = (nextSeed: number | string): void => {
    cancelInteractions(); runController.startRun(nextSeed); debugBridge?.onReset(runController.getState().seed); syncAll(true);
  };

  const onStageTap = (event: FederatedPointerEvent): void => { event.stopPropagation(); debugBridge?.overlay.recordStageTap(); };
  if (debugBridgeMod) {
    stageBadge.eventMode = 'static'; stageBadge.cursor = 'pointer';
    stageBadge.hitArea = new Rectangle(-10, -18, 96, 36);
    stageBadge.on('pointertap', onStageTap);
    debugBridge = debugBridgeMod.createDebugBridge({ runController, cancelInteractions, syncAll, resetSession });
  }
  syncAll(true);

  const advanceOrRestart = (): void => {
    const phase = runController.getPhase();
    if (phase === 'STAGE_CLEARED' && !buffPicker.isVisible()) { cancelInteractions(); runController.advanceToNextStage(); syncAll(true); }
    else if (phase === 'RUN_OVER') { resetSession(runController.getState().seed + 1); }
  };

  const redrawChrome = (layout: PortraitLayout): void => {
    const { stageRect, hudRect, skillBarRect } = layout;
    lastSkillBarW = skillBarRect.width;
    cabinetBackdrop.clear().roundRect(stageRect.x + 1, stageRect.y + 1, stageRect.width - 2, stageRect.height - 2, 16)
      .fill({ color: COLORS.stage, alpha: 0.98 }).stroke({ width: 1.5, color: COLORS.cyan, alpha: 0.24 });
    const bannerH = Math.max(20, Math.floor(hudRect.height * 0.32));
    const bannerY = hudRect.y + Math.floor(hudRect.height * 0.36);
    hudPanel.clear().roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: COLORS.panel, alpha: 0.96 }).stroke({ width: 1.5, color: COLORS.gold, alpha: 0.38 })
      .roundRect(hudRect.x + 10, bannerY, hudRect.width - 20, bannerH, 6)
      .fill({ color: 0x0a1024, alpha: 0.9 }).stroke({ width: 1, color: COLORS.cyan, alpha: 0.35 });
    const topRowY = hudRect.y + Math.floor(hudRect.height * 0.19);
    stageBadge.position.set(hudRect.x + 12, topRowY); scoreStat.position.set(hudRect.x + hudRect.width - 12, topRowY);
    objectiveText.position.set(hudRect.x + hudRect.width / 2, bannerY + bannerH / 2);
    hudHintText.position.set(hudRect.x + hudRect.width / 2, hudRect.y + hudRect.height - 11);
    skillHintText.position.set(skillBarRect.x + skillBarRect.width / 2, skillBarRect.y + skillBarRect.height / 2);
    scanlines.clear();
    for (let y = stageRect.y + 4; y < stageRect.y + stageRect.height - 4; y += 4) scanlines.moveTo(stageRect.x + 6, y).lineTo(stageRect.x + stageRect.width - 6, y);
    scanlines.stroke({ width: 1, color: 0x000000, alpha: 0.12 });
  };

  const handleResize = (): void => {
    const vp = window.visualViewport;
    const layout = computePortraitLayout(
      { width: container.clientWidth || Math.round(vp?.width ?? window.innerWidth), height: container.clientHeight || Math.round(vp?.height ?? window.innerHeight) },
      readSafeAreaInsets(safeProbe),
    );
    redrawChrome(layout);
    boardView.applyLayout(layout); trayView.applyLayout(layout); dragController.applyLayout(layout);
    skillBarView.applyLayout(layout); bombController.applyLayout(layout);
  };

  const onHudTap = (): void => { if (!dragController.isDragging() && !buffPicker.isVisible()) advanceOrRestart(); };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (isEditableTarget(event.target)) return;
    if (event.code === 'Escape' && bombController.isArmed()) { event.preventDefault(); bombController.setArmed(false); return; }
    if (event.code === 'Space' && !buffPicker.isVisible()) { event.preventDefault(); advanceOrRestart(); }
    else if (event.code === 'KeyR') { event.preventDefault(); resetSession(runController.getState().seed + 1); }
  };
  const onTick = (ticker: Ticker): void => {
    const dtSeconds = Math.min(0.05, ticker.deltaMS * 0.001);
    boardView.update(dtSeconds); trayView.update(dtSeconds); dragController.update(dtSeconds); skillBarView.update(dtSeconds);
    const prevRem = runController.getRemainingTimeSeconds();
    if (prevRem !== null && runController.getPhase() === 'PLAYING') {
      const timedOut = runController.tickTimer(dtSeconds);
      const nextRem = runController.getRemainingTimeSeconds() ?? 0;
      if (timedOut) { cancelInteractions(); syncPlayability(); syncHud(); debugBridge?.overlay.refreshNow(); }
      else if (timerBucket(prevRem) !== timerBucket(nextRem)) syncHud();
    }
    debugBridge?.overlay.tick(ticker.deltaMS);
  };

  hudPanel.on('pointertap', onHudTap);
  window.addEventListener('keydown', onKeyDown); window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize); window.visualViewport?.addEventListener('resize', handleResize);
  app.ticker.add(onTick); handleResize();

  return () => {
    app.ticker.remove(onTick); stageBadge.off('pointertap', onStageTap); hudPanel.off('pointertap', onHudTap);
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize); window.visualViewport?.removeEventListener('resize', handleResize);
    buffPicker.destroy(); bombController.destroy(); skillBarView.destroy(); debugBridge?.destroy(); safeProbe.remove();
    dragController.destroy(); boardView.destroy(); trayView.destroy(); tileAtlas.destroy();
    app.destroy({ removeView: true }, { children: true });
  };
}
