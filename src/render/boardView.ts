import { Container, Graphics, Sprite } from 'pixi.js';
import type { Board } from '../core/board';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import {
  BOARD_CELL_COUNT, BOARD_SIZE, CELL_CORE, CELL_EMPTY, CELL_GOLD,
  type CellValue, type ClearPreview, type DomainEventMap, type PieceDefinition, type TileColorId,
} from '../shared/types';
import type { TileTextureAtlas } from '../themes/tileTextures';
import { BoardGlowView } from './boardGlowView';
import { BoardPhysics } from './brickPhysics';
import { boardCellToPoint, type PortraitLayout } from './layout';

const OVERLAY_NONE = 0; const OVERLAY_GHOST = 1; const OVERLAY_CLEAR = 2; const OVERLAY_CLEAR_CROSS = 3; const OVERLAY_BOMB = 4;
const BOMB_PREVIEW_TINT = 0xff3d8b; const BOMB_PREVIEW_TINT_LIGHT = 0xd91e6b;

/**
 * Zero-GC PixiJS v8 view for the 8x8 BLOCKTRO board.
 * Pre-allocates 64x3 sprites sharing a single RenderTexture Atlas (1 draw call),
 * drives Zero-GC spring squash/rebound, neighbor ripples, weighted board thud,
 * Combo Hype Aura border glow, and bright neon Clear-Line Preview strips.
 */
export class BoardView {
  readonly container: Container;

  private readonly frameGraphics = new Graphics();
  private readonly glowView: BoardGlowView;
  private readonly gridLayer = new Container({ label: 'BoardGridLayer' });
  private readonly tileLayer = new Container({ label: 'BoardTileLayer' });
  private readonly overlayLayer = new Container({ label: 'BoardOverlayLayer' });

  private readonly gridSprites = new Array<Sprite>(BOARD_CELL_COUNT);
  private readonly tileSprites = new Array<Sprite>(BOARD_CELL_COUNT);
  private readonly overlaySprites = new Array<Sprite>(BOARD_CELL_COUNT);
  private readonly cellValues = new Uint8Array(BOARD_CELL_COUNT);
  private readonly overlayMode = new Uint8Array(BOARD_CELL_COUNT);
  private readonly baseTileX = new Float32Array(BOARD_CELL_COUNT);
  private readonly baseTileY = new Float32Array(BOARD_CELL_COUNT);
  private readonly physics = new BoardPhysics();
  private unbindPhysics: Unsubscribe | null = null;

  private atlas: TileTextureAtlas;
  private layout: PortraitLayout | null = null;
  private baseTileScale = 1; private boardCenterX = 0; private boardCenterY = 0;
  private elapsedSeconds = 0; private hasSpecialTiles = false; private hasClearOverlay = false;
  private physicsDirty = false;

  constructor(atlas: TileTextureAtlas, eventBus?: EventBus<DomainEventMap>) {
    this.atlas = atlas;
    this.container = new Container({ label: 'BoardView' });
    this.glowView = new BoardGlowView(atlas.palette, eventBus);

    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      const gridSprite = new Sprite(atlas.empty);
      const tileSprite = new Sprite(atlas.empty);
      const overlaySprite = new Sprite(atlas.highlight);
      tileSprite.anchor.set(0.5, 0.5);
      tileSprite.visible = false;
      overlaySprite.visible = false;

      this.gridSprites[i] = gridSprite; this.tileSprites[i] = tileSprite; this.overlaySprites[i] = overlaySprite;
      this.gridLayer.addChild(gridSprite); this.tileLayer.addChild(tileSprite); this.overlayLayer.addChild(overlaySprite);
    }

    this.overlayLayer.addChild(this.glowView.previewStripContainer);
    this.container.addChild(this.frameGraphics, this.glowView.auraContainer, this.gridLayer, this.tileLayer, this.overlayLayer);
    if (eventBus) this.unbindPhysics = this.physics.bindEvents(eventBus);
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    this.redrawFrame(layout);
    this.glowView.applyLayout(layout);

    const { boardRect, cellSize } = layout;
    this.boardCenterX = boardRect.x + boardRect.width * 0.5;
    this.boardCenterY = boardRect.y + boardRect.height * 0.5;
    this.container.pivot.set(this.boardCenterX, this.boardCenterY);
    this.container.position.set(this.boardCenterX, this.boardCenterY);
    this.container.scale.set(1, 1);
    this.baseTileScale = cellSize / this.atlas.tileSize;

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const idx = row * BOARD_SIZE + col;
        const pos = boardCellToPoint(layout, row, col);
        const cx = pos.x + cellSize * 0.5; const cy = pos.y + cellSize * 0.5;
        this.baseTileX[idx] = cx; this.baseTileY[idx] = cy;

        const gridSprite = this.gridSprites[idx]!;
        gridSprite.position.set(pos.x, pos.y); gridSprite.width = cellSize; gridSprite.height = cellSize;

        const tileSprite = this.tileSprites[idx]!;
        tileSprite.position.set(cx, cy); tileSprite.scale.set(this.baseTileScale);

        const overlaySprite = this.overlaySprites[idx]!;
        overlaySprite.position.set(pos.x, pos.y); overlaySprite.width = cellSize; overlaySprite.height = cellSize;
      }
    }
    if (this.physics.isActive() || this.physicsDirty) this.syncPhysicsTransforms();
  }

  setTextures(atlas: TileTextureAtlas): void {
    this.atlas = atlas;
    this.glowView.setPalette(atlas.palette);
    if (this.layout) this.baseTileScale = this.layout.cellSize / atlas.tileSize;
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      this.gridSprites[i]!.texture = atlas.empty;
      const val = this.cellValues[i] as CellValue;
      const tileSprite = this.tileSprites[i]!;
      tileSprite.texture = val !== CELL_EMPTY ? atlas.getCellTexture(val) : atlas.empty;
      if (!this.physics.isActive()) tileSprite.scale.set(this.baseTileScale);
      if (this.overlayMode[i] !== OVERLAY_GHOST) this.overlaySprites[i]!.texture = atlas.highlight;
    }
    if (this.layout) this.redrawFrame(this.layout);
  }

  /** Read-only lookup of the currently rendered cell value (used by FxPool for pre-clear shard colors). */
  getRenderedCell(row: number, col: number): CellValue {
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return CELL_EMPTY;
    return this.cellValues[row * BOARD_SIZE + col] as CellValue;
  }

  resetPhysics(): void {
    this.physics.reset();
    this.glowView.reset();
    this.physicsDirty = true;
    this.syncPhysicsTransforms();
  }

  syncBoard(board: Board): void {
    let specialFound = false;
    const idlePhysics = !this.physics.isActive();
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const idx = row * BOARD_SIZE + col;
        const val = board.getCell(row, col);
        this.cellValues[idx] = val;

        const sprite = this.tileSprites[idx]!;
        if (val === CELL_EMPTY) {
          sprite.visible = false;
        } else {
          sprite.texture = this.atlas.getCellTexture(val);
          sprite.alpha = 1;
          sprite.visible = true;
          if (idlePhysics && this.layout) {
            sprite.position.set(this.baseTileX[idx]!, this.baseTileY[idx]!);
            sprite.scale.set(this.baseTileScale);
          }
          if (val === CELL_CORE || val === CELL_GOLD) specialFound = true;
        }
      }
    }
    this.hasSpecialTiles = specialFound;
    if (this.physics.isActive()) {
      this.physicsDirty = true;
      this.syncPhysicsTransforms();
    }
  }

  /** Renders Ghost Placement + enhanced neon Line-Clear Highlight without allocations. */
  setGhostPreview(piece: PieceDefinition, originRow: number, originCol: number, colorId: TileColorId, preview: ClearPreview): void {
    this.clearPreview();
    if (!preview.valid) return;

    const isLight = this.atlas.palette.mode === 'light';
    const pieceTexture = this.atlas.colors[colorId];
    for (let i = 0; i < piece.cells.length; i += 1) {
      const cell = piece.cells[i]!;
      const r = originRow + cell.row; const c = originCol + cell.col;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
      const idx = r * BOARD_SIZE + c;
      const sprite = this.overlaySprites[idx]!;
      sprite.texture = pieceTexture; sprite.tint = 0xffffff; sprite.alpha = isLight ? 0.56 : 0.48; sprite.blendMode = 'normal'; sprite.visible = true;
      this.overlayMode[idx] = OVERLAY_GHOST;
    }

    if (preview.fullRows.length === 0 && preview.fullCols.length === 0) return;

    const totalLines = preview.fullRows.length + preview.fullCols.length;
    const highlightTint = isLight
      ? (totalLines >= 3 ? this.atlas.palette.gold.base : this.atlas.palette.colors[colorId].base)
      : (totalLines >= 3 ? this.atlas.palette.gold.light : this.atlas.palette.colors[colorId].light);
    for (let i = 0; i < preview.fullRows.length; i += 1) {
      const r = preview.fullRows[i]!;
      for (let c = 0; c < BOARD_SIZE; c += 1) this.markClearCell(r * BOARD_SIZE + c, highlightTint);
    }
    for (let i = 0; i < preview.fullCols.length; i += 1) {
      const c = preview.fullCols[i]!;
      for (let r = 0; r < BOARD_SIZE; r += 1) this.markClearCell(r * BOARD_SIZE + c, highlightTint);
    }
    this.glowView.setClearLines(preview.fullRows, preview.fullCols, highlightTint);
    this.hasClearOverlay = true;
  }

  /** Renders a Zero-GC pulsing 3x3 target reticle for Nova Blast Bomb targeting. */
  setBombPreview(centerRow: number, centerCol: number): void {
    this.clearPreview();
    if (centerRow < 0 || centerRow >= BOARD_SIZE || centerCol < 0 || centerCol >= BOARD_SIZE) return;
    const isLight = this.atlas.palette.mode === 'light';
    const minR = Math.max(0, centerRow - 1); const maxR = Math.min(BOARD_SIZE - 1, centerRow + 1);
    const minC = Math.max(0, centerCol - 1); const maxC = Math.min(BOARD_SIZE - 1, centerCol + 1);
    for (let r = minR; r <= maxR; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        const idx = r * BOARD_SIZE + c; const sprite = this.overlaySprites[idx]!;
        sprite.texture = this.atlas.highlight; sprite.tint = isLight ? BOMB_PREVIEW_TINT_LIGHT : BOMB_PREVIEW_TINT;
        sprite.blendMode = isLight ? 'normal' : 'add';
        sprite.alpha = r === centerRow && c === centerCol ? (isLight ? 0.62 : 0.78) : (isLight ? 0.36 : 0.48);
        sprite.visible = true; this.overlayMode[idx] = OVERLAY_BOMB;
      }
    }
    this.hasClearOverlay = true;
  }

  clearPreview(): void {
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      if (this.overlayMode[i] !== OVERLAY_NONE) {
        this.overlayMode[i] = OVERLAY_NONE;
        const sp = this.overlaySprites[i]!; sp.visible = false; sp.blendMode = 'normal';
      }
    }
    this.glowView.clearPreviewStrips();
    this.hasClearOverlay = false;
  }

  update(dtSeconds: number): void {
    this.elapsedSeconds += dtSeconds;
    this.glowView.update(dtSeconds);

    if (this.hasSpecialTiles) {
      const specialAlpha = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 4.5));
      for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
        const val = this.cellValues[i];
        if (val === CELL_CORE || val === CELL_GOLD) this.tileSprites[i]!.alpha = specialAlpha;
      }
    }

    if (this.hasClearOverlay) {
      const isLight = this.atlas.palette.mode === 'light';
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * 9.5);
      const clearAlpha = isLight ? 0.24 + 0.16 * wave : 0.16 + 0.14 * wave;
      const crossAlpha = isLight ? 0.38 + 0.18 * wave : 0.28 + 0.16 * wave;
      for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
        const mode = this.overlayMode[i];
        if (mode === OVERLAY_CLEAR || mode === OVERLAY_BOMB) this.overlaySprites[i]!.alpha = clearAlpha;
        else if (mode === OVERLAY_CLEAR_CROSS) this.overlaySprites[i]!.alpha = crossAlpha;
      }
    }

    this.physics.update(dtSeconds);
    if (this.physics.isActive() || this.physicsDirty) this.syncPhysicsTransforms();
  }

  destroy(): void {
    this.unbindPhysics?.(); this.unbindPhysics = null;
    this.glowView.destroy();
    this.container.destroy({ children: true });
  }

  private syncPhysicsTransforms(): void {
    if (!this.layout) return;
    const cellSize = this.layout.cellSize;
    this.container.position.set(this.boardCenterX, this.boardCenterY + this.physics.boardOffsetY);
    this.container.scale.set(this.physics.boardScaleX, this.physics.boardScaleY);

    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      if (this.cellValues[i] === CELL_EMPTY) continue;
      const sprite = this.tileSprites[i]!;
      sprite.position.set(
        this.baseTileX[i]! + this.physics.cellOffX[i]! * cellSize,
        this.baseTileY[i]! + this.physics.cellOffY[i]! * cellSize,
      );
      sprite.scale.set(
        this.baseTileScale * this.physics.getCellScaleX(i),
        this.baseTileScale * this.physics.getCellScaleY(i),
      );
    }
    this.physicsDirty = this.physics.isActive();
  }

  private markClearCell(index: number, tint: number): void {
    const sprite = this.overlaySprites[index]!;
    const isLight = this.atlas.palette.mode === 'light';
    const isCross = this.overlayMode[index] === OVERLAY_CLEAR;
    sprite.texture = this.atlas.highlight; sprite.blendMode = isLight ? 'normal' : 'add';
    sprite.tint = isCross ? (isLight ? this.atlas.palette.boardPulse : 0xffffff) : tint;
    sprite.alpha = isCross ? (isLight ? 0.44 : 0.36) : (isLight ? 0.28 : 0.22);
    sprite.visible = true; this.overlayMode[index] = isCross ? OVERLAY_CLEAR_CROSS : OVERLAY_CLEAR;
  }

  private redrawFrame(layout: PortraitLayout): void {
    const { boardFrameRect: f } = layout;
    const { palette } = this.atlas;
    const isLight = palette.mode === 'light';
    this.frameGraphics.clear().roundRect(f.x, f.y, f.width, f.height, 10)
      .fill({ color: palette.boardBg, alpha: isLight ? 0.98 : 0.93 })
      .stroke({ width: isLight ? 2.2 : 2, color: palette.boardBorder, alpha: isLight ? 0.78 : 0.62 });
  }
}
