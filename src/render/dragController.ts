import { Container, Sprite } from 'pixi.js';
import { getPieceById } from '../core/pieces';
import type { ClearPreview, PieceDefinition, PieceInstance } from '../shared/types';
import type { TileTextureAtlas } from '../themes/tileTextures';
import type { BoardView } from './boardView';
import { DragPhysics } from './brickPhysics';
import { TOUCH_OFFSET_Y, easeOutCubic, findSnapOrigin, findTraySlotForPickup, getTouchOffsetY } from './dragMath';
import type { PortraitLayout } from './layout';
import type { TrayView } from './trayView';

const MAX_PIECE_CELLS = 9;
const LIFT_DURATION = 0.075;
const RETURN_DURATION = 0.16;
const DRAG_PIECE_ALPHA = 0.94;

type DragMode = 'idle' | 'dragging' | 'returning';

export interface DragHost {
  getPiece(slotIndex: number): PieceInstance | null;
  canPlacePiece(piece: PieceDefinition, originRow: number, originCol: number): boolean;
  previewPlacement(piece: PieceDefinition, originRow: number, originCol: number): ClearPreview;
  onCommitPlacement(slotIndex: number, originRow: number, originCol: number): boolean;
  onPickup?: (cellCount: number) => void;
  onInvalidDrop?: () => void;
}

export interface DragControllerOptions {
  readonly canvas: HTMLCanvasElement;
  readonly atlas: TileTextureAtlas;
  readonly boardView: BoardView;
  readonly trayView: TrayView;
  readonly host: DragHost;
  readonly touchOffsetY?: number;
}

/**
 * Zero-GC touch & pointer drag controller for BLOCKTRO.
 * Pre-allocates 9 shadow + 9 tile sprites sharing the RenderTexture Atlas,
 * applies touch lift, spring inertia tilt + lift-depth drop shadow, Ghost + Clear-Line Preview, and magnetic snap.
 */
export class DragController {
  readonly container = new Container({ label: 'DragLayer', eventMode: 'none' });

  private readonly canvas: HTMLCanvasElement;
  private readonly boardView: BoardView;
  private readonly trayView: TrayView;
  private readonly host: DragHost;
  private readonly touchOffsetY: number;
  private readonly pieceRoot = new Container({ label: 'DraggedPieceRoot', visible: false });
  private readonly shadowLayer = new Container({ label: 'DragShadowLayer' });
  private readonly shadowSprites = new Array<Sprite>(MAX_PIECE_CELLS);
  private readonly tileSprites = new Array<Sprite>(MAX_PIECE_CELLS);
  private readonly physics = new DragPhysics();
  private readonly anchorScratch = { x: 0, y: 0 };
  private readonly eventAbort = new AbortController();

  private atlas: TileTextureAtlas;
  private layout: PortraitLayout | null = null;
  private mode: DragMode = 'idle';
  private activePointerId = -1; private activePointerType = 'mouse'; private activeSlotIndex = -1;
  private activePiece: PieceInstance | null = null; private activeDef: PieceDefinition | null = null;
  private startX = 0; private startY = 0; private targetX = 0; private targetY = 0;
  private currentX = 0; private currentY = 0; private startScale = 1; private currentScale = 1;
  private animElapsed = 0; private snapRow = -1; private snapCol = -1;

  constructor(options: DragControllerOptions) {
    this.canvas = options.canvas; this.atlas = options.atlas; this.boardView = options.boardView;
    this.trayView = options.trayView; this.host = options.host;
    this.touchOffsetY = options.touchOffsetY ?? TOUCH_OFFSET_Y;

    const tileLayer = new Container({ label: 'DragTileLayer' });
    for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
      const shadow = new Sprite({ texture: this.atlas.empty, tint: 0x000000, alpha: 1, visible: false });
      const tile = new Sprite({ texture: this.atlas.empty, alpha: DRAG_PIECE_ALPHA, visible: false });
      this.shadowSprites[i] = shadow; this.tileSprites[i] = tile;
      this.shadowLayer.addChild(shadow); tileLayer.addChild(tile);
    }
    this.pieceRoot.addChild(this.shadowLayer, tileLayer);
    this.container.addChild(this.pieceRoot);

    const signal = this.eventAbort.signal;
    this.canvas.addEventListener('pointerdown', this.onPointerDown, { signal });
    this.canvas.addEventListener('pointermove', this.onPointerMove, { signal });
    this.canvas.addEventListener('pointerup', this.onPointerUp, { signal });
    this.canvas.addEventListener('pointercancel', this.onPointerCancel, { signal });
    this.canvas.addEventListener('lostpointercapture', this.onPointerCancel, { signal });
    window.addEventListener('blur', this.onWindowBlur, { signal });
  }

  applyLayout(layout: PortraitLayout): void {
    if (this.mode !== 'idle') this.cancelActiveDrag();
    this.layout = layout;
  }

  setTextures(atlas: TileTextureAtlas): void {
    this.atlas = atlas;
    if (this.activePiece && this.activeDef && this.layout) {
      this.bindPieceSprites(this.activePiece, this.activeDef, this.layout);
      return;
    }
    for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
      this.shadowSprites[i]!.texture = atlas.empty;
      this.tileSprites[i]!.texture = atlas.empty;
    }
  }

  isDragging(): boolean { return this.mode === 'dragging'; }

  cancelActiveDrag(): void {
    if (this.mode === 'idle') return;
    const slotToRestore = this.activeSlotIndex;
    this.releaseCapture(); this.boardView.clearPreview(); this.resetState();
    if (slotToRestore >= 0) this.trayView.setSlotDragged(slotToRestore, false);
  }

  update(dtSeconds: number): void {
    if (this.mode === 'idle' || !this.layout) return;

    const isDragging = this.mode === 'dragging';
    const duration = isDragging ? LIFT_DURATION : RETURN_DURATION;
    this.animElapsed = Math.min(duration, this.animElapsed + dtSeconds);
    const progress = this.animElapsed / duration;
    const t = easeOutCubic(progress);
    const endScale = isDragging ? 1 : this.layout.trayCellSize / this.layout.cellSize;

    this.currentX = this.startX + (this.targetX - this.startX) * t;
    this.currentY = this.startY + (this.targetY - this.startY) * t;
    this.currentScale = this.startScale + (endScale - this.startScale) * t;
    this.physics.update(dtSeconds, this.currentX, this.currentY, isDragging ? t : 1 - t, !isDragging);

    this.pieceRoot.position.set(this.currentX, this.currentY);
    this.pieceRoot.scale.set(this.currentScale);
    this.applyPhysicsVisuals();

    if (!isDragging && progress >= 1) {
      const slotToRestore = this.activeSlotIndex;
      this.resetState();
      if (slotToRestore >= 0) this.trayView.setSlotDragged(slotToRestore, false);
    }
  }

  destroy(): void {
    this.cancelActiveDrag(); this.eventAbort.abort();
    this.container.destroy({ children: true });
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.layout || this.mode === 'dragging') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left; const y = event.clientY - rect.top;
    const slotIndex = findTraySlotForPickup(this.layout, x, y, this.hasPieceAt);
    const piece = slotIndex >= 0 ? this.host.getPiece(slotIndex) : null;
    if (!piece) return;

    if (this.mode === 'returning') {
      const prevSlot = this.activeSlotIndex;
      this.resetState();
      if (prevSlot >= 0) this.trayView.setSlotDragged(prevSlot, false);
    }

    event.preventDefault();
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* noop */ }

    const def = getPieceById(piece.defId);
    const slotCenter = this.trayView.getSlotCenter(slotIndex);
    this.startX = this.currentX = slotCenter ? slotCenter.x : x;
    this.startY = this.currentY = slotCenter ? slotCenter.y : y;
    this.startScale = this.currentScale = this.layout.trayCellSize / this.layout.cellSize;
    this.activePointerId = event.pointerId; this.activePointerType = event.pointerType || 'mouse';
    this.activeSlotIndex = slotIndex; this.activePiece = piece; this.activeDef = def;
    this.animElapsed = 0; this.snapRow = this.snapCol = -1; this.mode = 'dragging';

    this.physics.beginDrag(this.currentX, this.currentY, def.cellCount);
    this.updateTarget(event.clientX, event.clientY, rect);
    this.bindPieceSprites(piece, def, this.layout);
    this.pieceRoot.position.set(this.currentX, this.currentY);
    this.pieceRoot.scale.set(this.currentScale);
    this.applyPhysicsVisuals();
    this.pieceRoot.visible = true;
    this.trayView.setSlotDragged(slotIndex, true);
    this.host.onPickup?.(def.cellCount);
    this.refreshSnapPreview();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.mode !== 'dragging' || event.pointerId !== this.activePointerId) return;
    event.preventDefault();
    this.updateTarget(event.clientX, event.clientY, this.canvas.getBoundingClientRect());
    this.refreshSnapPreview();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.mode !== 'dragging' || event.pointerId !== this.activePointerId) return;
    event.preventDefault();
    this.updateTarget(event.clientX, event.clientY, this.canvas.getBoundingClientRect());
    this.refreshSnapPreview();
    this.releaseCapture();

    if (this.snapRow >= 0 && this.snapCol >= 0) {
      if (this.host.onCommitPlacement(this.activeSlotIndex, this.snapRow, this.snapCol)) {
        this.boardView.clearPreview(); this.resetState(); return;
      }
    }
    this.host.onInvalidDrop?.();
    this.startReturnAnimation();
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    if (this.mode !== 'dragging' || event.pointerId !== this.activePointerId) return;
    this.releaseCapture(); this.startReturnAnimation();
  };

  private readonly onWindowBlur = (): void => this.cancelActiveDrag();
  private readonly hasPieceAt = (slotIndex: number): boolean => this.host.getPiece(slotIndex) !== null;
  private readonly canPlaceActiveDef = (row: number, col: number): boolean =>
    this.activeDef !== null && this.host.canPlacePiece(this.activeDef, row, col);

  private updateTarget(clientX: number, clientY: number, rect: DOMRect): void {
    this.targetX = clientX - rect.left;
    this.targetY = clientY - rect.top - getTouchOffsetY(this.activePointerType, this.touchOffsetY);
  }

  private refreshSnapPreview(): void {
    if (!this.layout || !this.activePiece || !this.activeDef) return;
    this.anchorScratch.x = this.targetX; this.anchorScratch.y = this.targetY;

    const snap = findSnapOrigin(this.anchorScratch, this.activeDef, this.layout, this.canPlaceActiveDef);
    const nextRow = snap ? snap.row : -1; const nextCol = snap ? snap.col : -1;
    if (nextRow === this.snapRow && nextCol === this.snapCol) return;

    this.snapRow = nextRow; this.snapCol = nextCol;
    if (nextRow < 0 || nextCol < 0) { this.boardView.clearPreview(); return; }
    const preview = this.host.previewPlacement(this.activeDef, nextRow, nextCol);
    this.boardView.setGhostPreview(this.activeDef, nextRow, nextCol, this.activePiece.colorId, preview);
  }

  private startReturnAnimation(): void {
    this.boardView.clearPreview(); this.snapRow = this.snapCol = -1;
    const slotCenter = this.trayView.getSlotCenter(this.activeSlotIndex);
    if (!slotCenter || !this.layout) { this.cancelActiveDrag(); return; }
    this.mode = 'returning'; this.activePointerId = -1;
    this.startX = this.currentX; this.startY = this.currentY; this.startScale = this.currentScale;
    this.targetX = slotCenter.x; this.targetY = slotCenter.y; this.animElapsed = 0;
  }

  private bindPieceSprites(piece: PieceInstance, def: PieceDefinition, layout: PortraitLayout): void {
    const cellSize = layout.cellSize;
    const halfW = (def.width * cellSize) / 2; const halfH = (def.height * cellSize) / 2;
    const texture = this.atlas.colors[piece.colorId];

    for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
      const shadow = this.shadowSprites[i]!; const tile = this.tileSprites[i]!;
      if (i < def.cells.length) {
        const cell = def.cells[i]!;
        const lx = cell.col * cellSize - halfW; const ly = cell.row * cellSize - halfH;
        shadow.texture = tile.texture = texture;
        shadow.position.set(lx, ly); tile.position.set(lx, ly);
        shadow.width = shadow.height = tile.width = tile.height = cellSize;
        shadow.visible = tile.visible = true;
      } else {
        shadow.texture = tile.texture = this.atlas.empty;
        shadow.visible = tile.visible = false;
      }
    }
  }

  private applyPhysicsVisuals(): void {
    this.pieceRoot.rotation = this.physics.tiltRad;
    this.shadowLayer.position.set(this.physics.shadowOffsetX, this.physics.shadowOffsetY);
    this.shadowLayer.scale.set(this.physics.shadowScale);
    this.shadowLayer.alpha = this.physics.shadowAlpha;
  }

  private releaseCapture(): void {
    if (this.activePointerId < 0) return;
    try {
      if (this.canvas.hasPointerCapture(this.activePointerId)) this.canvas.releasePointerCapture(this.activePointerId);
    } catch { /* noop */ }
  }

  private resetState(): void {
    this.mode = 'idle';
    this.activePointerId = this.activeSlotIndex = this.snapRow = this.snapCol = -1;
    this.activePiece = this.activeDef = null;
    this.pieceRoot.visible = false;
    this.physics.reset();
    this.applyPhysicsVisuals();
  }
}
