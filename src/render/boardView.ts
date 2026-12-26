import { Container, Graphics, Sprite } from 'pixi.js';
import type { Board } from '../core/board';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import {
  BOARD_CELL_COUNT, BOARD_SIZE, CELL_CORE, CELL_EMPTY, CELL_GOLD,
  type CellValue, type ClearPreview, type DomainEventMap, type PieceDefinition, type TileColorId,
} from '../shared/types';
import type { TileTextureAtlas } from '../themes/tileTextures';
import { BoardPhysics } from './brickPhysics';
import { boardCellToPoint, type PortraitLayout } from './layout';

const OVERLAY_NONE = 0; const OVERLAY_GHOST = 1; const OVERLAY_CLEAR = 2; const OVERLAY_BOMB = 3;
const BOMB_PREVIEW_TINT = 0xff3d8b;

/**
 * Zero-GC PixiJS v8 view for the 8x8 BLOCKTRO board.
 * Pre-allocates 64x3 sprites sharing a single RenderTexture Atlas (1 draw call)
 * and drives Zero-GC spring squash/rebound, neighbor ripples, and weighted board thud.
 */
export class BoardView {
  readonly container: Container;

  private readonly frameGraphics = new Graphics();
  private readonly pulseBorderGraphics = new Graphics();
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

    this.container.addChild(this.frameGraphics, this.pulseBorderGraphics, this.gridLayer, this.tileLayer, this.overlayLayer);
    if (eventBus) this.unbindPhysics = this.physics.bindEvents(eventBus);
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    this.redrawFrame(layout);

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

  /** Renders Ghost Placement + Line-Clear Highlight without allocations (used by M2.2 drag). */
  setGhostPreview(piece: PieceDefinition, originRow: number, originCol: number, colorId: TileColorId, preview: ClearPreview): void {
    this.clearPreview();
    if (!preview.valid) return;

    const pieceTexture = this.atlas.colors[colorId];
    for (let i = 0; i < piece.cells.length; i += 1) {
      const cell = piece.cells[i]!;
      const r = originRow + cell.row; const c = originCol + cell.col;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
      const idx = r * BOARD_SIZE + c;
      const sprite = this.overlaySprites[idx]!;
      sprite.texture = pieceTexture; sprite.tint = 0xffffff; sprite.alpha = 0.44; sprite.visible = true;
      this.overlayMode[idx] = OVERLAY_GHOST;
    }

    if (preview.fullRows.length === 0 && preview.fullCols.length === 0) return;

    const highlightTint = this.atlas.palette.colors[colorId].light;
    for (let i = 0; i < preview.fullRows.length; i += 1) {
      const r = preview.fullRows[i]!;
      for (let c = 0; c < BOARD_SIZE; c += 1) this.markClearCell(r * BOARD_SIZE + c, highlightTint);
    }
    for (let i = 0; i < preview.fullCols.length; i += 1) {
      const c = preview.fullCols[i]!;
      for (let r = 0; r < BOARD_SIZE; r += 1) this.markClearCell(r * BOARD_SIZE + c, highlightTint);
    }
    this.hasClearOverlay = true;
  }

  /** Renders a Zero-GC pulsing 3x3 target reticle for Nova Blast Bomb targeting. */
  setBombPreview(centerRow: number, centerCol: number): void {
    this.clearPreview();
    if (centerRow < 0 || centerRow >= BOARD_SIZE || centerCol < 0 || centerCol >= BOARD_SIZE) return;
    const minR = Math.max(0, centerRow - 1); const maxR = Math.min(BOARD_SIZE - 1, centerRow + 1);
    const minC = Math.max(0, centerCol - 1); const maxC = Math.min(BOARD_SIZE - 1, centerCol + 1);
    for (let r = minR; r <= maxR; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        const idx = r * BOARD_SIZE + c;
        const sprite = this.overlaySprites[idx]!;
        sprite.texture = this.atlas.highlight; sprite.tint = BOMB_PREVIEW_TINT;
        sprite.alpha = r === centerRow && c === centerCol ? 0.72 : 0.45; sprite.visible = true;
        this.overlayMode[idx] = OVERLAY_BOMB;
      }
    }
    this.hasClearOverlay = true;
  }

  clearPreview(): void {
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      if (this.overlayMode[i] !== OVERLAY_NONE) {
        this.overlayMode[i] = OVERLAY_NONE;
        this.overlaySprites[i]!.visible = false;
      }
    }
    this.hasClearOverlay = false;
  }

  update(dtSeconds: number): void {
    this.elapsedSeconds += dtSeconds;
    const wave = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * 2.2);
    this.pulseBorderGraphics.alpha = 0.3 + 0.42 * wave;

    if (this.hasSpecialTiles) {
      const specialAlpha = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 4.5));
      for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
        const val = this.cellValues[i];
        if (val === CELL_CORE || val === CELL_GOLD) this.tileSprites[i]!.alpha = specialAlpha;
      }
    }

    if (this.hasClearOverlay) {
      const clearAlpha = 0.34 + 0.34 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 9.0));
      for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
        if (this.overlayMode[i] === OVERLAY_CLEAR || this.overlayMode[i] === OVERLAY_BOMB) {
          this.overlaySprites[i]!.alpha = clearAlpha;
        }
      }
    }

    this.physics.update(dtSeconds);
    if (this.physics.isActive() || this.physicsDirty) this.syncPhysicsTransforms();
  }

  destroy(): void {
    this.unbindPhysics?.(); this.unbindPhysics = null;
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
    sprite.texture = this.atlas.highlight; sprite.tint = tint; sprite.alpha = 0.55; sprite.visible = true;
    this.overlayMode[index] = OVERLAY_CLEAR;
  }

  private redrawFrame(layout: PortraitLayout): void {
    const { boardFrameRect: f } = layout;
    const { palette } = this.atlas;
    this.frameGraphics.clear().roundRect(f.x, f.y, f.width, f.height, 10)
      .fill({ color: palette.boardBg, alpha: 0.93 }).stroke({ width: 2, color: palette.boardBorder, alpha: 0.58 });
    this.pulseBorderGraphics.clear().roundRect(f.x - 2, f.y - 2, f.width + 4, f.height + 4, 12)
      .stroke({ width: 1.75, color: palette.boardPulse, alpha: 0.85 });
  }
}
