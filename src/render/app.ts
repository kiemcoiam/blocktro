import { Application, Container, Graphics, Text, type Ticker } from 'pixi.js';
import {
  GRID_SIZE,
  clampResolution,
  computePortraitLayout,
  type PortraitLayout,
  type SafeAreaInsets,
} from './layout';

const COLOR_BG = 0x070913;
const COLOR_STAGE_FILL = 0x0d1226;
const COLOR_PANEL_FILL = 0x131a36;
const COLOR_CELL_FILL = 0x172042;
const COLOR_CYAN = 0x3bf0ff;
const COLOR_MAGENTA = 0xff3d8b;
const COLOR_GOLD = 0xffc857;
const COLOR_MUTED = 0x8ea4d2;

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

  // Pre-allocated display objects (Zero-GC hot loop)
  const root = new Container();
  const staticBackdrop = new Graphics();
  const pulseAccent = new Graphics();
  const scanlines = new Graphics();

  const titleText = new Text({
    text: 'BLOCKTRO',
    style: {
      fontFamily: '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 28,
      fontWeight: 'bold',
      letterSpacing: 5,
      fill: COLOR_GOLD,
    },
  });
  titleText.anchor.set(0.5, 0.5);

  const subtitleText = new Text({
    text: 'M1.1 • CRT ENGINE ONLINE',
    style: {
      fontFamily: '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 11,
      fontWeight: 'bold',
      letterSpacing: 2,
      fill: COLOR_CYAN,
    },
  });
  subtitleText.anchor.set(0.5, 0.5);

  const boardLabelText = new Text({
    text: '8×8 MATRIX READY',
    style: {
      fontFamily: '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 12,
      fontWeight: 'bold',
      letterSpacing: 2,
      fill: COLOR_MUTED,
    },
  });
  boardLabelText.anchor.set(0.5, 0.5);
  boardLabelText.alpha = 0.72;

  const trayInfoText = new Text({
    text: '',
    style: {
      fontFamily: '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 11,
      letterSpacing: 1,
      fill: COLOR_MUTED,
      align: 'center',
    },
  });
  trayInfoText.anchor.set(0.5, 0.5);

  const trayHintText = new Text({
    text: 'PORTRAIT SAFE AREA • 60FPS WEBGL',
    style: {
      fontFamily: '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 10,
      fontWeight: 'bold',
      letterSpacing: 1.5,
      fill: COLOR_MAGENTA,
    },
  });
  trayHintText.anchor.set(0.5, 0.5);

  root.addChild(
    staticBackdrop,
    pulseAccent,
    scanlines,
    titleText,
    subtitleText,
    boardLabelText,
    trayInfoText,
    trayHintText,
  );
  app.stage.addChild(root);

  const redrawScene = (layout: PortraitLayout): void => {
    const { stageRect, hudRect, boardRect, trayRect, cellSize, safeInsets, viewport } = layout;

    staticBackdrop.clear();
    // Portrait stage cabinet
    staticBackdrop
      .roundRect(stageRect.x + 2, stageRect.y + 2, stageRect.width - 4, stageRect.height - 4, 18)
      .fill({ color: COLOR_STAGE_FILL, alpha: 0.96 })
      .stroke({ width: 1.5, color: COLOR_CYAN, alpha: 0.28 });

    // HUD zone
    staticBackdrop
      .roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: COLOR_PANEL_FILL, alpha: 0.95 })
      .stroke({ width: 1.5, color: COLOR_GOLD, alpha: 0.35 });

    // 8x8 board container + cells
    const boardPad = 4;
    staticBackdrop
      .roundRect(
        boardRect.x - boardPad,
        boardRect.y - boardPad,
        boardRect.width + boardPad * 2,
        boardRect.height + boardPad * 2,
        10,
      )
      .fill({ color: 0x0a0f21, alpha: 0.98 })
      .stroke({ width: 2, color: COLOR_CYAN, alpha: 0.45 });

    const cellInset = Math.max(2, Math.floor(cellSize * 0.08));
    const drawCell = Math.max(2, cellSize - cellInset * 2);
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let col = 0; col < GRID_SIZE; col += 1) {
        const cx = boardRect.x + col * cellSize + cellInset;
        const cy = boardRect.y + row * cellSize + cellInset;
        staticBackdrop
          .roundRect(cx, cy, drawCell, drawCell, 4)
          .fill({ color: COLOR_CELL_FILL, alpha: 0.72 })
          .stroke({ width: 1, color: COLOR_CYAN, alpha: 0.12 });
      }
    }

    // Bottom tray zone + 3 placeholder piece slots
    staticBackdrop
      .roundRect(trayRect.x, trayRect.y, trayRect.width, trayRect.height, 12)
      .fill({ color: COLOR_PANEL_FILL, alpha: 0.95 })
      .stroke({ width: 1.5, color: COLOR_MAGENTA, alpha: 0.35 });

    const slotGap = 10;
    const slotPad = 10;
    const slotWidth = Math.max(20, Math.floor((trayRect.width - slotPad * 2 - slotGap * 2) / 3));
    const slotHeight = Math.max(24, Math.floor(trayRect.height * 0.44));
    const slotY = trayRect.y + 10;
    for (let i = 0; i < 3; i += 1) {
      const sx = trayRect.x + slotPad + i * (slotWidth + slotGap);
      staticBackdrop
        .roundRect(sx, slotY, slotWidth, slotHeight, 8)
        .fill({ color: 0x0b1024, alpha: 0.85 })
        .stroke({ width: 1, color: COLOR_MAGENTA, alpha: 0.22 });
    }

    // Pulse accent border (animated in ticker without reallocation)
    pulseAccent.clear();
    pulseAccent
      .roundRect(
        boardRect.x - boardPad - 2,
        boardRect.y - boardPad - 2,
        boardRect.width + (boardPad + 2) * 2,
        boardRect.height + (boardPad + 2) * 2,
        12,
      )
      .stroke({ width: 2, color: COLOR_MAGENTA, alpha: 0.75 });

    // Subtle CRT scanlines drawn once per resize
    scanlines.clear();
    for (let y = stageRect.y + 4; y < stageRect.y + stageRect.height - 4; y += 4) {
      scanlines.moveTo(stageRect.x + 6, y).lineTo(stageRect.x + stageRect.width - 6, y);
    }
    scanlines.stroke({ width: 1, color: 0x000000, alpha: 0.14 });

    // Position text elements
    titleText.style.fontSize = Math.min(30, Math.max(20, Math.floor(hudRect.width * 0.075)));
    titleText.position.set(hudRect.x + hudRect.width / 2, hudRect.y + hudRect.height * 0.38);

    subtitleText.position.set(hudRect.x + hudRect.width / 2, hudRect.y + hudRect.height * 0.74);

    boardLabelText.position.set(
      boardRect.x + boardRect.width / 2,
      boardRect.y + boardRect.height / 2,
    );

    const liveDpr = window.devicePixelRatio || 1;
    const liveRes = clampResolution(liveDpr);
    trayInfoText.text = `${viewport.width}x${viewport.height} • DPR ${liveRes.toFixed(1)} (RAW ${liveDpr.toFixed(1)}) • SAFE T${safeInsets.top} B${safeInsets.bottom}`;
    trayInfoText.position.set(
      trayRect.x + trayRect.width / 2,
      trayRect.y + trayRect.height - 30,
    );

    trayHintText.position.set(
      trayRect.x + trayRect.width / 2,
      trayRect.y + trayRect.height - 13,
    );
  };

  const handleResize = (): void => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const insets = readSafeAreaInsets(safeProbe);
    const layout = computePortraitLayout({ width, height }, insets);
    redrawScene(layout);
  };

  let elapsedSeconds = 0;
  const onTick = (ticker: Ticker): void => {
    elapsedSeconds += ticker.deltaMS * 0.001;
    pulseAccent.alpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(elapsedSeconds * 2.4));
  };

  app.ticker.add(onTick);
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  handleResize();

  return () => {
    app.ticker.remove(onTick);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize);
    safeProbe.remove();
    app.destroy({ removeView: true }, { children: true });
  };
}
