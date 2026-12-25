import { Application, Container, Graphics, Rectangle, Text, type FederatedPointerEvent, type Ticker } from 'pixi.js';
import { formatObjectiveSummary } from '../core/objectives';
import { getPieceById } from '../core/pieces';
import { RUN_SNAPSHOT_KIND, RunController, parseRunSnapshotJson } from '../core/runController';
import type { ScoreBreakdown } from '../core/scoring';
import type { DebugOverlayController } from '../debug/debugOverlay';
import type { ReplayCommand } from '../debug/replayRecorder';
import { createDomainEventBus } from '../shared/eventBus';
import { TRAY_SIZE, type PlaceResult, type RunFailReason } from '../shared/types';
import { createTileTextureAtlas } from '../themes/tileTextures';
import { BoardView } from './boardView';
import { DragController, type DragHost } from './dragController';
import { clampResolution, computePortraitLayout, type PortraitLayout, type SafeAreaInsets } from './layout';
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

function createMonoText(text: string, fontSize: number, fill: number, anchorX = 0.5, bold = true): Text {
  const label = new Text({ text, style: { fontFamily: MONO_FONT, fontSize, fontWeight: bold ? 'bold' : 'normal', letterSpacing: 1.2, fill } });
  label.anchor.set(anchorX, 0.5);
  return label;
}

const isEditableTarget = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const formatFailLabel = (r: RunFailReason | null): string => (r === 'TIME_UP' ? 'TIME UP' : r === 'OUT_OF_MOVES' ? 'OUT OF MOVES' : 'NO MOVES');
const timerBucket = (s: number): number => (s < 10 ? Math.floor(s * 10) : Math.ceil(s));

function formatMoveHint(r: PlaceResult, b: ScoreBreakdown): { text: string; color: number } {
  if (r.isAllClear) return { text: `ALL CLEAR!  +${b.totalPoints} PTS`, color: COLORS.gold };
  if (b.didTriggerComboHit) return { text: `COMBO x${b.comboCount}!  +${b.totalPoints} PTS`, color: COLORS.gold };
  if (r.linesCleared >= 3) return { text: `${r.linesCleared >= 4 ? `MEGA CLEAR x${r.linesCleared}` : 'TRIPLE CLEAR'}!  +${b.totalPoints} PTS`, color: COLORS.magenta };
  if (r.linesCleared >= 1) return { text: `${r.linesCleared === 2 ? 'DOUBLE' : 'LINE'} CLEAR!  +${b.totalPoints} PTS`, color: COLORS.cyan };
  if (b.comboActive) return { text: `COMBO x${b.comboCount} READY  •  +${b.totalPoints} PTS`, color: COLORS.gold };
  return { text: `PLACED  +${b.totalPoints} PTS  •  ${DEBUG_ENABLED ? 'DEBUG [D] / 5×STAGE' : 'R NEW RUN'}`, color: COLORS.muted };
}

export async function mountApp(container: HTMLElement): Promise<() => void> {
  const cappedResolution = clampResolution(window.devicePixelRatio || 1);
  const app = new Application();
  await app.init({ antialias: true, backgroundColor: COLORS.bg, resolution: cappedResolution, autoDensity: true, resizeTo: container, powerPreference: 'high-performance' });

  const debugModules = DEBUG_ENABLED ? await Promise.all([import('../debug/replayRecorder'), import('../debug/debugOverlay')]) : null;
  container.replaceChildren(app.canvas);
  const safeProbe = createSafeAreaProbe();
  const tileAtlas = createTileTextureAtlas(app.renderer, { resolution: cappedResolution });
  const boardView = new BoardView(tileAtlas);
  const trayView = new TrayView(tileAtlas);
  const eventBus = createDomainEventBus();
  const runController = new RunController({ seed: INITIAL_SEED, eventBus });
  const replayRecorder = debugModules ? new debugModules[0].ReplayRecorder(runController.getState().seed) : null;
  let debugOverlay: DebugOverlayController | null = null;
  let usedStageCheat = false;
  let sessionBest = 0;

  const root = new Container({ label: 'RootStage' });
  const cabinetBackdrop = new Graphics();
  const hudPanel = new Graphics({ eventMode: 'static', cursor: 'pointer' });
  const scanlines = new Graphics({ eventMode: 'none' });
  const stageBadge = createMonoText('STAGE 1', 12, COLORS.gold, 0);
  const scoreStat = createMonoText('SCORE 0   TOTAL 0   BEST 0', 11, COLORS.text, 1);
  const objectiveText = createMonoText('', 11, COLORS.cyan);
  const hudHintText = createMonoText('', 9, COLORS.magenta);
  const trayMetaText = createMonoText('', 9, COLORS.muted, 0.5, false);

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
    const nextStage = `STAGE ${state.stageNumber}`;
    if (stageBadge.text !== nextStage) stageBadge.text = nextStage;
    const nextScore = `SCORE ${state.stageScore}   TOTAL ${state.runScore}   BEST ${sessionBest}`;
    if (scoreStat.text !== nextScore) scoreStat.text = nextScore;

    let nextBanner: string;
    let bannerColor: number = COLORS.cyan;
    let defaultHint = DEBUG_ENABLED ? 'M3.1 DEBUG [D] / 5×STAGE  •  R NEW RUN' : 'DRAG PIECES TO GRID  •  R NEW RUN';
    let defaultHintColor: number = COLORS.magenta;
    if (state.phase === 'STAGE_CLEARED') {
      nextBanner = `STAGE ${state.stageNumber} CLEAR! +${state.lastStageBonus}  •  TAP HUD / SPACE`;
      bannerColor = COLORS.gold; defaultHint = `TAP HUD OR PRESS SPACE FOR STAGE ${state.stageNumber + 1}`; defaultHintColor = COLORS.gold;
    } else if (state.phase === 'RUN_OVER') {
      nextBanner = `RUN OVER (${formatFailLabel(state.failReason)})  •  TAP HUD / SPACE`;
      bannerColor = COLORS.magenta; defaultHint = `FINAL SCORE ${state.runScore}  •  TAP HUD / SPACE FOR NEW RUN`;
    } else {
      nextBanner = formatObjectiveSummary(state.objective);
      const urgent = (state.objective.remainingTimeSeconds !== null && state.objective.remainingTimeSeconds < 10) || (state.objective.remainingMoves !== null && state.objective.remainingMoves <= 2);
      bannerColor = urgent ? COLORS.magenta : state.objective.config.type === 'CORE_BREAKER' ? COLORS.gold : COLORS.cyan;
    }
    if (objectiveText.text !== nextBanner) objectiveText.text = nextBanner;
    objectiveText.style.fill = bannerColor;
    const nextHint = hintOverride ?? defaultHint;
    if (hudHintText.text !== nextHint) hudHintText.text = nextHint;
    hudHintText.style.fill = hintColor ?? defaultHintColor;
  };

  const syncAll = (animateTray: boolean, hintOverride?: string, hintColor?: number): void => {
    boardView.clearPreview();
    boardView.syncBoard(runController.getBoard());
    trayView.setTray(runController.getState().tray, animateTray);
    syncPlayability();
    syncHud(hintOverride, hintColor);
    debugOverlay?.refreshNow();
  };

  let trayRefilledThisMove = false;
  eventBus.on('TRAY_REFILLED', () => { trayRefilledThisMove = true; });

  const dragHost: DragHost = {
    getPiece: (slotIndex) => (runController.getPhase() === 'PLAYING' ? runController.getTraySlot(slotIndex) : null),
    canPlacePiece: (def, row, col) => runController.getPhase() === 'PLAYING' && runController.getBoard().canPlacePiece(def, row, col),
    previewPlacement: (def, row, col) => runController.getBoard().previewPlacement(def, row, col),
    onCommitPlacement: (slotIndex, originRow, originCol) => {
      trayRefilledThisMove = false;
      const outcome = runController.placePiece(slotIndex, originRow, originCol);
      if (!outcome.ok || !outcome.placeResult || !outcome.scoreBreakdown) return false;
      replayRecorder?.recordPlacement(slotIndex, originRow, originCol);
      boardView.syncBoard(runController.getBoard());
      if (trayRefilledThisMove) trayView.setTray(runController.getState().tray, true);
      else trayView.clearSlot(slotIndex);
      syncPlayability();
      const hint = runController.getPhase() === 'PLAYING' ? formatMoveHint(outcome.placeResult, outcome.scoreBreakdown) : null;
      syncHud(hint?.text, hint?.color);
      debugOverlay?.refreshNow();
      return true;
    },
  };

  const dragController = new DragController({ canvas: app.canvas, atlas: tileAtlas, boardView, trayView, host: dragHost });
  root.addChild(cabinetBackdrop, hudPanel, stageBadge, scoreStat, objectiveText, hudHintText, boardView.container, trayView.container, trayMetaText, dragController.container, scanlines);
  app.stage.addChild(root);

  const resetSession = (nextSeed: number | string): void => {
    dragController.cancelActiveDrag(); usedStageCheat = false;
    runController.startRun(nextSeed); replayRecorder?.reset(runController.getState().seed);
    syncAll(true);
  };
  syncAll(true);

  const advanceOrRestart = (): void => {
    const phase = runController.getPhase();
    if (phase === 'STAGE_CLEARED') { dragController.cancelActiveDrag(); runController.advanceToNextStage(); syncAll(true); }
    else if (phase === 'RUN_OVER') { resetSession(runController.getState().seed + 1); }
  };

  const onStageTap = (event: FederatedPointerEvent): void => { event.stopPropagation(); debugOverlay?.recordStageTap(); };

  if (debugModules && replayRecorder) {
    const [{ parseReplayJson }, { createDebugOverlay }] = debugModules;
    stageBadge.eventMode = 'static'; stageBadge.cursor = 'pointer';
    stageBadge.hitArea = new Rectangle(-10, -18, 96, 36);
    stageBadge.on('pointertap', onStageTap);

    const runBoardCheat = (command: ReplayCommand, hint: string, action: () => boolean): void => {
      dragController.cancelActiveDrag();
      if (!action()) return;
      replayRecorder.recordCommand(command);
      syncAll(command.type === 'REDEAL_TRAY', hint, COLORS.gold);
    };

    debugOverlay = createDebugOverlay({
      getSnapshot: () => {
        const st = runController.getState();
        return {
          seed: st.seed, moveCount: st.moveCount, occupiedCells: st.occupiedCells, coreCount: st.coreCount,
          stageScore: st.stageScore, comboCount: st.comboCount, activeParticles: null,
          stageNumber: st.stageNumber, objectiveType: st.objective.config.type, phase: st.phase,
        };
      },
      exportReplayJson: () => (usedStageCheat || runController.getState().stageNumber > 1 ? runController.exportSnapshotJson(true) : replayRecorder.exportJson(true)),
      loadReplayJson: (rawJson) => {
        const backup = runController.exportSnapshot();
        try {
          if (rawJson.includes(RUN_SNAPSHOT_KIND)) {
            const snap = parseRunSnapshotJson(rawJson);
            dragController.cancelActiveDrag(); runController.importSnapshot(snap); usedStageCheat = true;
            syncAll(false, `SNAPSHOT LOADED (STG ${snap.stageNumber})`, COLORS.gold);
            return { ok: true, message: `Loaded snapshot Stg ${snap.stageNumber} (${snap.objective.config.type})` };
          }
          const replay = parseReplayJson(rawJson);
          dragController.cancelActiveDrag(); runController.startRun(replay.seed);
          for (let i = 0; i < replay.moves.length; i += 1) {
            const cmd = replay.moves[i]!;
            const ok = cmd.type === 'PLACE_PIECE' ? runController.placePiece(cmd.slotIndex, cmd.row, cmd.col).ok
              : cmd.type === 'REDEAL_TRAY' ? runController.debugRedealTray()
                : cmd.type === 'CLEAR_BOARD' ? runController.debugClearBoard() : runController.debugSpawnCoreTiles(cmd.count);
            if (!ok) { runController.importSnapshot(backup); return { ok: false, message: `Illegal move at step #${i + 1}` }; }
          }
          usedStageCheat = false; replayRecorder.loadReplayData(replay);
          syncAll(false, `REPLAY LOADED (${replay.moves.length} MOVES)`, COLORS.gold);
          return { ok: true, message: `Loaded seed ${replay.seed} (${replay.moves.length} moves)` };
        } catch (err) {
          runController.importSnapshot(backup);
          return { ok: false, message: err instanceof Error ? err.message : 'Invalid Replay / Snapshot JSON' };
        }
      },
      resetToSeed: (seed) => resetSession(seed),
      redealTray: () => runBoardCheat({ type: 'REDEAL_TRAY' }, 'CHEAT: TRAY REDEALT', () => runController.debugRedealTray()),
      clearBoard: () => runBoardCheat({ type: 'CLEAR_BOARD' }, 'CHEAT: BOARD CLEARED', () => runController.debugClearBoard()),
      spawnCoreTiles: (count) => runBoardCheat({ type: 'SPAWN_CORE', count }, `CHEAT: SPAWNED ${count} CORE`, () => runController.debugSpawnCoreTiles(count)),
      onNextStage: () => { usedStageCheat = true; dragController.cancelActiveDrag(); runController.advanceToNextStage({ allowFromAnyPhase: true }); syncAll(true, 'CHEAT: JUMPED NEXT STAGE', COLORS.gold); },
      onWinStage: () => { usedStageCheat = true; dragController.cancelActiveDrag(); if (runController.debugWinStage()) syncAll(false); },
      onTriggerFail: () => { usedStageCheat = true; dragController.cancelActiveDrag(); if (runController.debugTriggerFail()) syncAll(false); },
      onSelectObjective: (objective) => { usedStageCheat = true; dragController.cancelActiveDrag(); runController.debugSelectObjective(objective); syncAll(true, `CHEAT: ${objective}`, COLORS.gold); },
    });
  }

  const redrawChrome = (layout: PortraitLayout): void => {
    const { stageRect, hudRect, skillBarRect, safeInsets, viewport } = layout;
    cabinetBackdrop.clear().roundRect(stageRect.x + 1, stageRect.y + 1, stageRect.width - 2, stageRect.height - 2, 16)
      .fill({ color: COLORS.stage, alpha: 0.98 }).stroke({ width: 1.5, color: COLORS.cyan, alpha: 0.24 });
    const bannerH = Math.max(20, Math.floor(hudRect.height * 0.32));
    const bannerY = hudRect.y + Math.floor(hudRect.height * 0.38);
    hudPanel.clear().roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: COLORS.panel, alpha: 0.96 }).stroke({ width: 1.5, color: COLORS.gold, alpha: 0.38 })
      .roundRect(hudRect.x + 10, bannerY, hudRect.width - 20, bannerH, 6)
      .fill({ color: 0x0a1024, alpha: 0.9 }).stroke({ width: 1, color: COLORS.cyan, alpha: 0.35 });
    const topRowY = hudRect.y + Math.floor(hudRect.height * 0.2);
    stageBadge.position.set(hudRect.x + 12, topRowY);
    scoreStat.position.set(hudRect.x + hudRect.width - 12, topRowY);
    objectiveText.position.set(hudRect.x + hudRect.width / 2, bannerY + bannerH / 2);
    hudHintText.position.set(hudRect.x + hudRect.width / 2, hudRect.y + hudRect.height - 11);
    const liveRes = clampResolution(window.devicePixelRatio || 1);
    trayMetaText.visible = skillBarRect.height >= 12;
    trayMetaText.text = `${viewport.width}x${viewport.height} • DPR ${liveRes.toFixed(1)} • SAFE T${safeInsets.top} B${safeInsets.bottom} • CELL ${layout.cellSize}px`;
    trayMetaText.position.set(skillBarRect.x + skillBarRect.width / 2, skillBarRect.y + skillBarRect.height / 2);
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
    redrawChrome(layout); boardView.applyLayout(layout); trayView.applyLayout(layout); dragController.applyLayout(layout);
  };

  const onHudTap = (): void => { if (!dragController.isDragging()) advanceOrRestart(); };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (isEditableTarget(event.target)) return;
    if (event.code === 'Space') { event.preventDefault(); advanceOrRestart(); }
    else if (event.code === 'KeyR') { event.preventDefault(); resetSession(runController.getState().seed + 1); }
  };
  const onTick = (ticker: Ticker): void => {
    const dtSeconds = Math.min(0.05, ticker.deltaMS * 0.001);
    boardView.update(dtSeconds); trayView.update(dtSeconds); dragController.update(dtSeconds);
    const prevRem = runController.getRemainingTimeSeconds();
    if (prevRem !== null && runController.getPhase() === 'PLAYING') {
      const timedOut = runController.tickTimer(dtSeconds);
      const nextRem = runController.getRemainingTimeSeconds() ?? 0;
      if (timedOut) { dragController.cancelActiveDrag(); syncPlayability(); syncHud(); debugOverlay?.refreshNow(); }
      else if (timerBucket(prevRem) !== timerBucket(nextRem)) { syncHud(); }
    }
    debugOverlay?.tick(ticker.deltaMS);
  };

  hudPanel.on('pointertap', onHudTap);
  window.addEventListener('keydown', onKeyDown); window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize); window.visualViewport?.addEventListener('resize', handleResize);
  app.ticker.add(onTick); handleResize();

  return () => {
    app.ticker.remove(onTick); stageBadge.off('pointertap', onStageTap); hudPanel.off('pointertap', onHudTap);
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize); window.visualViewport?.removeEventListener('resize', handleResize);
    debugOverlay?.destroy(); safeProbe.remove();
    dragController.destroy(); boardView.destroy(); trayView.destroy(); tileAtlas.destroy();
    app.destroy({ removeView: true }, { children: true });
  };
}
