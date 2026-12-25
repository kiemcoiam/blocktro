import { Application, Container, Graphics, Rectangle, Text, type FederatedPointerEvent, type Ticker } from 'pixi.js';
import { Board } from '../core/board';
import { getPieceById } from '../core/pieces';
import { createRng, normalizeSeed } from '../core/rng';
import { ScoreTracker, type ScoreBreakdown } from '../core/scoring';
import { PieceSpawner } from '../core/spawner';
import type { DebugOverlayController } from '../debug/debugOverlay';
import type { ReplayCommand } from '../debug/replayRecorder';
import { createDomainEventBus } from '../shared/eventBus';
import { TRAY_SIZE, type PieceDefinition, type PieceInstance, type PlaceResult } from '../shared/types';
import { createTileTextureAtlas } from '../themes/tileTextures';
import { BoardView } from './boardView';
import { DragController, type DragHost } from './dragController';
import { clampResolution, computePortraitLayout, type PortraitLayout, type SafeAreaInsets } from './layout';
import { TrayView } from './trayView';

const COLOR_BG = 0x070913;
const COLOR_STAGE_FILL = 0x0c1124;
const COLOR_PANEL_FILL = 0x121933;
const COLOR_CYAN = 0x3bf0ff;
const COLOR_MAGENTA = 0xff3d8b;
const COLOR_GOLD = 0xffc857;
const COLOR_MUTED = 0x8ea4d2;
const COLOR_TEXT = 0xf0f6ff;
const MONO_FONT = '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace';
const INITIAL_SEED = 20261225;

// Compile-time static guard so Vite/Rollup strips debug code/CSS from Production builds.
const DEBUG_ENABLED =
  import.meta.env.VITE_ENABLE_DEBUG !== 'false' &&
  import.meta.env.VITE_ENABLE_DEBUG !== '0' &&
  (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEBUG === 'true' || import.meta.env.VITE_ENABLE_DEBUG === '1');

function createSafeAreaProbe(): HTMLDivElement {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
  document.body.appendChild(probe);
  return probe;
}

function readSafeAreaInsets(probe: HTMLDivElement): SafeAreaInsets {
  const s = window.getComputedStyle(probe);
  return { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
}

function createMonoText(text: string, fontSize: number, fill: number, anchorX = 0.5, bold = true): Text {
  const label = new Text({ text, style: { fontFamily: MONO_FONT, fontSize, fontWeight: bold ? 'bold' : 'normal', letterSpacing: 1.2, fill } });
  label.anchor.set(anchorX, 0.5);
  return label;
}

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
}

function formatMoveBanner(result: PlaceResult, breakdown: ScoreBreakdown): { text: string; color: number } {
  if (result.isAllClear) return { text: `ALL CLEAR!  +${breakdown.totalPoints} PTS`, color: COLOR_GOLD };
  if (breakdown.didTriggerComboHit) return { text: `COMBO x${breakdown.comboCount}!  +${breakdown.totalPoints} PTS`, color: COLOR_GOLD };
  if (result.linesCleared >= 4) return { text: `MEGA CLEAR x${result.linesCleared}!  +${breakdown.totalPoints}`, color: COLOR_MAGENTA };
  if (result.linesCleared === 3) return { text: `TRIPLE CLEAR!  +${breakdown.totalPoints} PTS`, color: COLOR_MAGENTA };
  if (result.linesCleared === 2) return { text: `DOUBLE CLEAR!  +${breakdown.totalPoints} PTS`, color: COLOR_CYAN };
  if (result.linesCleared === 1) return { text: `LINE CLEAR!  +${breakdown.totalPoints} PTS`, color: COLOR_CYAN };
  if (breakdown.comboActive) return { text: `COMBO x${breakdown.comboCount} READY  •  +${breakdown.totalPoints}`, color: COLOR_GOLD };
  return { text: `DRAG PIECES TO GRID  •  +${breakdown.totalPoints}`, color: COLOR_CYAN };
}

export async function mountApp(container: HTMLElement): Promise<() => void> {
  const cappedResolution = clampResolution(window.devicePixelRatio || 1);
  const app = new Application();
  await app.init({ antialias: true, backgroundColor: COLOR_BG, resolution: cappedResolution, autoDensity: true, resizeTo: container, powerPreference: 'high-performance' });

  const debugModules = DEBUG_ENABLED
    ? await Promise.all([import('../debug/replayRecorder'), import('../debug/debugOverlay')])
    : null;

  container.replaceChildren(app.canvas);
  const safeProbe = createSafeAreaProbe();
  const tileAtlas = createTileTextureAtlas(app.renderer, { resolution: cappedResolution });
  const boardView = new BoardView(tileAtlas);
  const trayView = new TrayView(tileAtlas);

  let sessionSeed = normalizeSeed(INITIAL_SEED);
  let rng = createRng(sessionSeed);
  let board = new Board();
  let spawner = new PieceSpawner();
  let scoreTracker = new ScoreTracker();
  const eventBus = createDomainEventBus();
  const traySlots: (PieceInstance | null)[] = [null, null, null];
  const remainingDefsScratch: (PieceDefinition | null)[] = [null, null, null];
  const replayRecorder = debugModules ? new debugModules[0].ReplayRecorder(sessionSeed) : null;
  let debugOverlay: DebugOverlayController | null = null;
  let sessionBest = 0;

  const root = new Container({ label: 'RootStage' });
  const cabinetBackdrop = new Graphics();
  const hudPanel = new Graphics({ eventMode: 'static', cursor: 'pointer' });
  const scanlines = new Graphics({ eventMode: 'none' });
  const stageBadge = createMonoText('STAGE 1', 12, COLOR_GOLD, 0);
  const scoreStat = createMonoText('SCORE 0   TOTAL 0   BEST 0', 11, COLOR_TEXT, 1);
  const objectiveText = createMonoText('DRAG PIECES TO GRID  •  CLEAR LINES', 11, COLOR_CYAN);
  const hudHintText = createMonoText(DEBUG_ENABLED ? 'M2.3 DEBUG [D] / 5×STAGE  •  SPACE TO RESET' : 'DRAG PIECES TO GRID  •  TAP HUD / SPACE TO RESET', 9, COLOR_MAGENTA);
  const trayMetaText = createMonoText('', 9, COLOR_MUTED, 0.5, false);

  const updateHud = (bannerText?: string, bannerColor?: number): void => {
    const { stageScore, runScore } = scoreTracker.getState();
    const nextScore = `SCORE ${stageScore}   TOTAL ${runScore}   BEST ${sessionBest}`;
    if (scoreStat.text !== nextScore) scoreStat.text = nextScore;
    if (bannerText !== undefined && objectiveText.text !== bannerText) objectiveText.text = bannerText;
    if (bannerColor !== undefined) objectiveText.style.fill = bannerColor;
  };

  const refreshPlayability = (): boolean => {
    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const piece = traySlots[i] ?? null;
      if (!piece) { remainingDefsScratch[i] = null; continue; }
      const def = getPieceById(piece.defId);
      remainingDefsScratch[i] = def;
      trayView.setSlotPlayable(i, board.canFitPiece(def));
    }
    return board.hasAnyValidMove(remainingDefsScratch);
  };

  const dealNextTray = (animate: boolean): boolean => {
    const pieces = spawner.spawnTray(board, rng);
    for (let i = 0; i < TRAY_SIZE; i += 1) traySlots[i] = pieces[i] ?? null;
    trayView.setTray(pieces, animate);
    eventBus.emit('TRAY_REFILLED', { pieces });
    return refreshPlayability();
  };

  const dragHost: DragHost = {
    getPiece: (slotIndex) => traySlots[slotIndex] ?? null,
    canPlacePiece: (def, row, col) => board.canPlacePiece(def, row, col),
    previewPlacement: (def, row, col) => board.previewPlacement(def, row, col),
    onCommitPlacement: (slotIndex, originRow, originCol) => {
      const piece = traySlots[slotIndex];
      if (!piece) return false;
      const def = getPieceById(piece.defId);
      const result = board.placePiece(def, originRow, originCol, piece.colorId);
      if (!result.placed) return false;

      replayRecorder?.recordPlacement(slotIndex, originRow, originCol);
      const breakdown = scoreTracker.recordPlacement(result);
      const { runScore } = scoreTracker.getState();
      if (runScore > sessionBest) sessionBest = runScore;

      eventBus.emit('PIECE_PLACED', { pieceId: def.id, originRow, originCol, colorId: piece.colorId, placedCells: result.placedCells });
      if (result.linesCleared > 0) {
        eventBus.emit('LINES_CLEARED', {
          rows: result.clearedRows, cols: result.clearedCols, clearedCells: result.clearedCells,
          linesCleared: result.linesCleared, clearedCoreCount: result.clearedCoreCount,
          clearedGoldCount: result.clearedGoldCount, isAllClear: result.isAllClear,
        });
      }
      if (breakdown.didTriggerComboHit) {
        eventBus.emit('COMBO_HIT', { comboCount: breakdown.comboCount, multiplier: breakdown.comboMultiplier, pointsAwarded: breakdown.totalPoints });
      }

      traySlots[slotIndex] = null;
      trayView.clearSlot(slotIndex);
      boardView.syncBoard(board);
      const trayEmpty = traySlots[0] === null && traySlots[1] === null && traySlots[2] === null;
      const hasMove = trayEmpty ? dealNextTray(true) : refreshPlayability();
      const banner = hasMove ? formatMoveBanner(result, breakdown) : { text: 'NO MOVES  •  TAP HUD TO RESTART', color: COLOR_MAGENTA };
      updateHud(banner.text, banner.color);
      debugOverlay?.refreshNow();
      return true;
    },
  };

  const dragController = new DragController({ canvas: app.canvas, atlas: tileAtlas, boardView, trayView, host: dragHost });
  root.addChild(cabinetBackdrop, hudPanel, stageBadge, scoreStat, objectiveText, hudHintText, boardView.container, trayView.container, trayMetaText, dragController.container, scanlines);
  app.stage.addChild(root);

  const resetSession = (nextSeed: number | string): void => {
    dragController.cancelActiveDrag();
    sessionSeed = normalizeSeed(nextSeed);
    rng = createRng(sessionSeed);
    board = new Board();
    spawner = new PieceSpawner();
    scoreTracker = new ScoreTracker();
    replayRecorder?.reset(sessionSeed);
    boardView.clearPreview();
    boardView.syncBoard(board);
    dealNextTray(true);
    updateHud('DRAG PIECES TO GRID  •  CLEAR LINES', COLOR_CYAN);
  };
  resetSession(sessionSeed);

  const onStageTap = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    debugOverlay?.recordStageTap();
  };

  if (debugModules && replayRecorder) {
    const [{ executeReplay, parseReplayJson }, { createDebugOverlay }] = debugModules;
    stageBadge.eventMode = 'static';
    stageBadge.cursor = 'pointer';
    stageBadge.hitArea = new Rectangle(-10, -18, 96, 36);
    stageBadge.on('pointertap', onStageTap);

    const runCheat = (command: ReplayCommand, banner: string, action: () => boolean): void => {
      dragController.cancelActiveDrag();
      replayRecorder.recordCommand(command);
      const hasMove = action();
      updateHud(hasMove ? banner : 'NO MOVES  •  TAP HUD TO RESTART', hasMove ? COLOR_GOLD : COLOR_MAGENTA);
    };

    debugOverlay = createDebugOverlay({
      getSnapshot: () => ({
        seed: sessionSeed, moveCount: replayRecorder.getMoveCount(), occupiedCells: board.getOccupiedCount(),
        coreCount: board.getCoreCount(), stageScore: scoreTracker.getState().stageScore, comboCount: scoreTracker.getState().comboCount, activeParticles: null,
      }),
      exportReplayJson: () => replayRecorder.exportJson(true),
      loadReplayJson: (rawJson) => {
        try {
          const replay = parseReplayJson(rawJson);
          const result = executeReplay(replay);
          if (result.failedAtStep !== null) return { ok: false, message: `Illegal move at step #${result.failedAtStep + 1}` };
          dragController.cancelActiveDrag();
          sessionSeed = result.seed; rng = result.rng; board = result.board; spawner = result.spawner; scoreTracker = result.scoreTracker;
          for (let i = 0; i < TRAY_SIZE; i += 1) traySlots[i] = result.tray[i] ?? null;
          replayRecorder.loadReplayData(replay);
          boardView.clearPreview(); boardView.syncBoard(board); trayView.setTray(traySlots, false);
          const playable = refreshPlayability();
          updateHud(playable ? `REPLAY LOADED (${result.appliedMoves} MOVES)` : 'NO MOVES  •  REPLAY END', playable ? COLOR_GOLD : COLOR_MAGENTA);
          return { ok: true, message: `Loaded seed ${result.seed} (${result.appliedMoves} moves)` };
        } catch (err) {
          return { ok: false, message: err instanceof Error ? err.message : 'Invalid Replay JSON' };
        }
      },
      resetToSeed: (seed) => resetSession(seed),
      redealTray: () => runCheat({ type: 'REDEAL_TRAY' }, 'CHEAT: TRAY REDEALT', () => dealNextTray(true)),
      clearBoard: () => runCheat({ type: 'CLEAR_BOARD' }, 'CHEAT: BOARD CLEARED', () => { board.clear(); boardView.clearPreview(); boardView.syncBoard(board); return refreshPlayability(); }),
      spawnCoreTiles: (count) => runCheat({ type: 'SPAWN_CORE', count }, `CHEAT: SPAWNED ${count} CORE`, () => { board.spawnCoreTiles(count, rng); boardView.syncBoard(board); return refreshPlayability(); }),
    });
  }

  const redrawChrome = (layout: PortraitLayout): void => {
    const { stageRect, hudRect, skillBarRect, safeInsets, viewport } = layout;
    cabinetBackdrop.clear().roundRect(stageRect.x + 1, stageRect.y + 1, stageRect.width - 2, stageRect.height - 2, 16)
      .fill({ color: COLOR_STAGE_FILL, alpha: 0.98 }).stroke({ width: 1.5, color: COLOR_CYAN, alpha: 0.24 });

    const bannerPadX = 10;
    const bannerH = Math.max(20, Math.floor(hudRect.height * 0.32));
    const bannerY = hudRect.y + Math.floor(hudRect.height * 0.38);
    hudPanel.clear().roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: COLOR_PANEL_FILL, alpha: 0.96 }).stroke({ width: 1.5, color: COLOR_GOLD, alpha: 0.38 })
      .roundRect(hudRect.x + bannerPadX, bannerY, hudRect.width - bannerPadX * 2, bannerH, 6)
      .fill({ color: 0x0a1024, alpha: 0.9 }).stroke({ width: 1, color: COLOR_CYAN, alpha: 0.35 });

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
    const width = container.clientWidth || Math.round(vp?.width ?? window.innerWidth);
    const height = container.clientHeight || Math.round(vp?.height ?? window.innerHeight);
    const layout = computePortraitLayout({ width, height }, readSafeAreaInsets(safeProbe));
    redrawChrome(layout); boardView.applyLayout(layout); trayView.applyLayout(layout); dragController.applyLayout(layout);
  };

  const onHudTap = (): void => { if (!dragController.isDragging()) resetSession(sessionSeed + 1); };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (isEditableTarget(event.target)) return;
    if (event.code === 'Space' || event.code === 'KeyR') { event.preventDefault(); resetSession(sessionSeed + 1); }
  };
  const onTick = (ticker: Ticker): void => {
    const dtSeconds = Math.min(0.05, ticker.deltaMS * 0.001);
    boardView.update(dtSeconds); trayView.update(dtSeconds); dragController.update(dtSeconds);
    debugOverlay?.tick(ticker.deltaMS);
  };

  hudPanel.on('pointertap', onHudTap);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);
  app.ticker.add(onTick);
  handleResize();

  return () => {
    app.ticker.remove(onTick);
    stageBadge.off('pointertap', onStageTap);
    hudPanel.off('pointertap', onHudTap);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize);
    window.visualViewport?.removeEventListener('resize', handleResize);
    debugOverlay?.destroy(); safeProbe.remove();
    dragController.destroy(); boardView.destroy(); trayView.destroy(); tileAtlas.destroy();
    app.destroy({ removeView: true }, { children: true });
  };
}
