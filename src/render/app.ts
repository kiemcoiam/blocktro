import { Application, Container, Graphics, Text, type Ticker } from 'pixi.js';
import { Board } from '../core/board';
import { getPieceById } from '../core/pieces';
import { createRng } from '../core/rng';
import { PieceSpawner } from '../core/spawner';
import { createTileTextureAtlas } from '../themes/tileTextures';
import { BoardView } from './boardView';
import {
  clampResolution,
  computePortraitLayout,
  type PortraitLayout,
  type SafeAreaInsets,
} from './layout';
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

const DEMO_SEED = 20261225;
const DEMO_BOARD_PATTERN = [
  '........',
  '.11..22.',
  '.1C..2..',
  '....33..',
  '..44.3G.',
  '..4..55.',
  '.66...5.',
  '........',
] as const;

function createSafeAreaProbe(): HTMLDivElement {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.top = '0';
  probe.style.left = '0';
  probe.style.width = '0';
  probe.style.height = '0';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
  probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
  probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
  probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
  document.body.appendChild(probe);
  return probe;
}

function readSafeAreaInsets(probe: HTMLDivElement): SafeAreaInsets {
  const style = window.getComputedStyle(probe);
  return {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
}

function createMonoText(text: string, fontSize: number, fill: number, bold = true): Text {
  return new Text({
    text,
    style: {
      fontFamily: MONO_FONT,
      fontSize,
      fontWeight: bold ? 'bold' : 'normal',
      letterSpacing: 1.2,
      fill,
    },
  });
}

export async function mountApp(container: HTMLElement): Promise<() => void> {
  const rawDpr = window.devicePixelRatio || 1;
  const cappedResolution = clampResolution(rawDpr);

  const app = new Application();
  await app.init({
    antialias: true,
    backgroundColor: COLOR_BG,
    resolution: cappedResolution,
    autoDensity: true,
    resizeTo: container,
    powerPreference: 'high-performance',
  });

  container.replaceChildren(app.canvas);
  const safeProbe = createSafeAreaProbe();

  // Single RenderTexture Atlas shared by BoardView & TrayView (1-2 draw calls)
  const tileAtlas = createTileTextureAtlas(app.renderer, { resolution: cappedResolution });
  const boardView = new BoardView(tileAtlas);
  const trayView = new TrayView(tileAtlas);

  // Deterministic preview state (M2.1 visual verification on Windows & iPhone)
  const rng = createRng(DEMO_SEED);
  const board = Board.fromPattern(DEMO_BOARD_PATTERN);
  const spawner = new PieceSpawner();

  const root = new Container({ label: 'RootStage' });
  const cabinetBackdrop = new Graphics();
  const hudPanel = new Graphics();
  hudPanel.eventMode = 'static';
  hudPanel.cursor = 'pointer';
  const scanlines = new Graphics();
  scanlines.eventMode = 'none';

  const stageBadge = createMonoText('STAGE 1', 12, COLOR_GOLD);
  const scoreStat = createMonoText('SCORE 0   TOTAL 0   BEST 0', 11, COLOR_TEXT);
  const objectiveText = createMonoText('SCORE RUSH  •  TARGET 1200', 11, COLOR_CYAN);
  const hudHintText = createMonoText('M2.1 RENDER  •  TAP HUD / SPACE TO REDEAL', 9, COLOR_MAGENTA);
  const trayMetaText = createMonoText('', 9, COLOR_MUTED, false);

  stageBadge.anchor.set(0, 0.5);
  scoreStat.anchor.set(1, 0.5);
  objectiveText.anchor.set(0.5, 0.5);
  hudHintText.anchor.set(0.5, 0.5);
  trayMetaText.anchor.set(0.5, 0.5);

  root.addChild(
    cabinetBackdrop,
    hudPanel,
    stageBadge,
    scoreStat,
    objectiveText,
    hudHintText,
    boardView.container,
    trayView.container,
    trayMetaText,
    scanlines,
  );
  app.stage.addChild(root);

  const dealSampleTray = (animate: boolean): void => {
    const pieces = spawner.spawnTray(board, rng);
    trayView.setTray(pieces, animate);
    for (let i = 0; i < pieces.length; i += 1) {
      const piece = pieces[i]!;
      trayView.setSlotPlayable(i, board.canFitPiece(getPieceById(piece.defId)));
    }
  };

  boardView.syncBoard(board);
  dealSampleTray(true);

  const redrawChrome = (layout: PortraitLayout): void => {
    const { stageRect, hudRect, skillBarRect, safeInsets, viewport } = layout;

    cabinetBackdrop.clear();
    cabinetBackdrop
      .roundRect(stageRect.x + 1, stageRect.y + 1, stageRect.width - 2, stageRect.height - 2, 16)
      .fill({ color: COLOR_STAGE_FILL, alpha: 0.98 })
      .stroke({ width: 1.5, color: COLOR_CYAN, alpha: 0.24 });

    hudPanel.clear();
    hudPanel
      .roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: COLOR_PANEL_FILL, alpha: 0.96 })
      .stroke({ width: 1.5, color: COLOR_GOLD, alpha: 0.38 });

    // Objective sub-banner inside HUD (mirrors GDD Section 7)
    const bannerPadX = 10;
    const bannerH = Math.max(20, Math.floor(hudRect.height * 0.32));
    const bannerY = hudRect.y + Math.floor(hudRect.height * 0.38);
    hudPanel
      .roundRect(hudRect.x + bannerPadX, bannerY, hudRect.width - bannerPadX * 2, bannerH, 6)
      .fill({ color: 0x0a1024, alpha: 0.9 })
      .stroke({ width: 1, color: COLOR_CYAN, alpha: 0.35 });

    const topRowY = hudRect.y + Math.floor(hudRect.height * 0.2);
    stageBadge.position.set(hudRect.x + 12, topRowY);
    scoreStat.position.set(hudRect.x + hudRect.width - 12, topRowY);
    objectiveText.position.set(hudRect.x + hudRect.width / 2, bannerY + bannerH / 2);
    hudHintText.position.set(hudRect.x + hudRect.width / 2, hudRect.y + hudRect.height - 11);

    const liveDpr = window.devicePixelRatio || 1;
    const liveRes = clampResolution(liveDpr);
    trayMetaText.visible = skillBarRect.height >= 12;
    trayMetaText.text = `${viewport.width}x${viewport.height} • DPR ${liveRes.toFixed(1)} • SAFE T${safeInsets.top} B${safeInsets.bottom} • CELL ${layout.cellSize}px`;
    trayMetaText.position.set(
      skillBarRect.x + skillBarRect.width / 2,
      skillBarRect.y + skillBarRect.height / 2,
    );

    // Subtle static CRT scanlines drawn only on resize
    scanlines.clear();
    for (let y = stageRect.y + 4; y < stageRect.y + stageRect.height - 4; y += 4) {
      scanlines.moveTo(stageRect.x + 6, y).lineTo(stageRect.x + stageRect.width - 6, y);
    }
    scanlines.stroke({ width: 1, color: 0x000000, alpha: 0.12 });
  };

  const handleResize = (): void => {
    const vp = window.visualViewport;
    const width = container.clientWidth || Math.round(vp?.width ?? window.innerWidth);
    const height = container.clientHeight || Math.round(vp?.height ?? window.innerHeight);
    const insets = readSafeAreaInsets(safeProbe);
    const layout = computePortraitLayout({ width, height }, insets);

    redrawChrome(layout);
    boardView.applyLayout(layout);
    trayView.applyLayout(layout);
  };

  const onHudTap = (): void => dealSampleTray(true);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Space') {
      event.preventDefault();
      dealSampleTray(true);
    }
  };

  // Zero-GC 60fps tick loop
  const onTick = (ticker: Ticker): void => {
    const dtSeconds = Math.min(0.05, ticker.deltaMS * 0.001);
    boardView.update(dtSeconds);
    trayView.update(dtSeconds);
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
    hudPanel.off('pointertap', onHudTap);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize);
    window.visualViewport?.removeEventListener('resize', handleResize);
    safeProbe.remove();
    boardView.destroy();
    trayView.destroy();
    tileAtlas.destroy();
    app.destroy({ removeView: true }, { children: true });
  };
}
