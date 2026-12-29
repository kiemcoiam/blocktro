import { Container, Graphics, Sprite } from 'pixi.js';
import { getPieceById } from '../core/pieces';
import { TRAY_SIZE, type PieceInstance } from '../shared/types';
import type { TileTextureAtlas } from '../themes/tileTextures';
import { computePieceOffsetInSlot, computePieceTrayCellSize, type Point2D, type PortraitLayout } from './layout';

const MAX_PIECE_CELLS = 9; // Covers up to SQUARE_3 (3x3)
const POP_IN_DURATION = 0.24;
const POP_IN_STAGGER = 0.06;
const IDLE_FLOAT_AMPLITUDE = 1.4;
const UNPLAYABLE_ALPHA = 0.36;
const UNPLAYABLE_TINT = 0x8691a6;

interface TraySlotNode {
  readonly root: Container;
  readonly sprites: Sprite[];
  piece: PieceInstance | null;
  baseX: number;
  baseY: number;
  animElapsed: number;
  animDelay: number;
  animating: boolean;
  dragged: boolean;
  playable: boolean;
}

function easeOutBack(t: number): number {
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = clamped - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

/**
 * Zero-GC PixiJS v8 view for the 3-piece bottom tray.
 * Pre-allocates 3x9 sprites sharing the same RenderTexture Atlas as BoardView.
 */
export class TrayView {
  readonly container: Container;

  private readonly backdropGraphics: Graphics;
  private readonly slotsLayer: Container;
  private readonly slots: TraySlotNode[];

  private atlas: TileTextureAtlas;
  private layout: PortraitLayout | null = null;
  private elapsedSeconds = 0;

  constructor(atlas: TileTextureAtlas) {
    this.atlas = atlas;
    this.container = new Container({ label: 'TrayView' });
    this.backdropGraphics = new Graphics();
    this.slotsLayer = new Container({ label: 'TraySlotsLayer' });
    this.slots = new Array<TraySlotNode>(TRAY_SIZE);

    for (let slotIndex = 0; slotIndex < TRAY_SIZE; slotIndex += 1) {
      const root = new Container({ label: `TraySlot_${slotIndex}` });
      const sprites = new Array<Sprite>(MAX_PIECE_CELLS);
      for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
        const sprite = new Sprite(atlas.empty);
        sprite.visible = false;
        sprites[i] = sprite;
        root.addChild(sprite);
      }

      this.slots[slotIndex] = {
        root,
        sprites,
        piece: null,
        baseX: 0,
        baseY: 0,
        animElapsed: 0,
        animDelay: 0,
        animating: false,
        dragged: false,
        playable: true,
      };
      this.slotsLayer.addChild(root);
    }

    this.container.addChild(this.backdropGraphics, this.slotsLayer);
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    this.redrawBackdrop(layout);

    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const slot = this.slots[i]!;
      const rect = layout.traySlotRects[i]!;
      slot.baseX = rect.x + Math.floor(rect.width / 2);
      slot.baseY = rect.y + Math.floor(rect.height / 2);
      slot.root.position.set(slot.baseX, slot.baseY);
      this.layoutSlotPiece(i);
    }
  }

  setTextures(atlas: TileTextureAtlas): void {
    this.atlas = atlas;
    for (let i = 0; i < TRAY_SIZE; i += 1) {
      this.layoutSlotPiece(i);
    }
    if (this.layout) {
      this.redrawBackdrop(this.layout);
    }
  }

  setTray(pieces: readonly (PieceInstance | null)[], animate = true): void {
    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const slot = this.slots[i]!;
      slot.piece = pieces[i] ?? null;
      slot.dragged = false;
      slot.playable = true;

      if (slot.piece && animate) {
        slot.animating = true;
        slot.animElapsed = 0;
        slot.animDelay = i * POP_IN_STAGGER;
        slot.root.scale.set(0.01);
        slot.root.alpha = 0;
      } else {
        slot.animating = false;
        slot.root.scale.set(1);
        slot.root.alpha = 1;
      }

      this.layoutSlotPiece(i);
      this.refreshSlotVisibility(slot);
    }
  }

  clearSlot(slotIndex: number): void {
    const slot = this.slots[slotIndex];
    if (!slot) return;
    slot.piece = null;
    slot.dragged = false;
    slot.animating = false;
    slot.playable = true;
    this.layoutSlotPiece(slotIndex);
    this.refreshSlotVisibility(slot);
  }

  setSlotDragged(slotIndex: number, isDragged: boolean): void {
    const slot = this.slots[slotIndex];
    if (!slot) return;
    slot.dragged = isDragged;
    if (isDragged && slot.animating) {
      slot.animating = false;
      slot.root.scale.set(1);
      slot.root.alpha = slot.playable ? 1 : UNPLAYABLE_ALPHA;
      slot.root.y = slot.baseY;
    }
    this.refreshSlotVisibility(slot);
  }

  setSlotPlayable(slotIndex: number, playable: boolean): void {
    const slot = this.slots[slotIndex];
    if (!slot) return;
    slot.playable = playable;
    const tint = playable ? 0xffffff : UNPLAYABLE_TINT;
    for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
      slot.sprites[i]!.tint = tint;
    }
    if (!slot.animating) {
      slot.root.alpha = playable ? 1 : UNPLAYABLE_ALPHA;
    }
  }

  getSlotCenter(slotIndex: number): Point2D | null {
    const slot = this.slots[slotIndex];
    if (!slot) return null;
    return { x: slot.baseX, y: slot.baseY };
  }

  update(dtSeconds: number): void {
    this.elapsedSeconds += dtSeconds;

    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const slot = this.slots[i]!;
      if (!slot.piece || slot.dragged) {
        continue;
      }

      if (slot.animating) {
        slot.animElapsed += dtSeconds;
        const activeTime = slot.animElapsed - slot.animDelay;
        if (activeTime <= 0) {
          slot.root.scale.set(0.01);
          slot.root.alpha = 0;
          continue;
        }
        const progress = Math.min(1, activeTime / POP_IN_DURATION);
        const scale = Math.max(0.01, easeOutBack(progress));
        slot.root.scale.set(scale);
        slot.root.alpha = (slot.playable ? 1 : UNPLAYABLE_ALPHA) * Math.min(1, progress * 1.4);
        slot.root.y = slot.baseY;

        if (progress >= 1) {
          slot.animating = false;
          slot.root.scale.set(1);
          slot.root.alpha = slot.playable ? 1 : UNPLAYABLE_ALPHA;
        }
        continue;
      }

      // Subtle Balatro idle float (staggered phase per slot)
      const floatOffset = slot.playable
        ? Math.sin(this.elapsedSeconds * 2.3 + i * 1.45) * IDLE_FLOAT_AMPLITUDE
        : 0;
      slot.root.y = slot.baseY + floatOffset;
    }
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }

  private refreshSlotVisibility(slot: TraySlotNode): void {
    slot.root.visible = slot.piece !== null && !slot.dragged;
  }

  private layoutSlotPiece(slotIndex: number): void {
    const slot = this.slots[slotIndex]!;
    const piece = slot.piece;

    if (!piece || !this.layout) {
      for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
        const sprite = slot.sprites[i]!;
        sprite.texture = this.atlas.empty;
        sprite.visible = false;
      }
      return;
    }

    const def = getPieceById(piece.defId);
    const slotRect = this.layout.traySlotRects[slotIndex]!;
    const cellSize = computePieceTrayCellSize(slotRect, def.width, def.height, this.layout.trayCellSize, this.layout.cellSize);
    const origin = computePieceOffsetInSlot(slotRect, def.width, def.height, cellSize);
    const texture = this.atlas.colors[piece.colorId];

    const tint = slot.playable ? 0xffffff : UNPLAYABLE_TINT;
    for (let i = 0; i < MAX_PIECE_CELLS; i += 1) {
      const sprite = slot.sprites[i]!;
      if (i < def.cells.length) {
        const cell = def.cells[i]!;
        sprite.texture = texture;
        sprite.tint = tint;
        sprite.position.set(
          origin.x - slot.baseX + cell.col * cellSize,
          origin.y - slot.baseY + cell.row * cellSize,
        );
        sprite.width = cellSize;
        sprite.height = cellSize;
        sprite.visible = true;
      } else {
        sprite.texture = this.atlas.empty;
        sprite.visible = false;
      }
    }
  }

  private redrawBackdrop(layout: PortraitLayout): void {
    const { trayRect, traySlotRects } = layout;
    const { palette } = this.atlas;
    const light = palette.mode === 'light';

    this.backdropGraphics.clear();
    if (light) {
      this.backdropGraphics
        .roundRect(trayRect.x + 3, trayRect.y + 3, trayRect.width, trayRect.height, 8)
        .fill({ color: 0x2c2620, alpha: 0.16 });
    }
    this.backdropGraphics
      .roundRect(trayRect.x, trayRect.y, trayRect.width, trayRect.height, 8)
      .fill({ color: palette.trayBg, alpha: light ? 0.56 : 0.44 })
      .stroke({ width: 2, color: palette.trayBorder, alpha: light ? 0.92 : 0.68 });

    for (let i = 0; i < TRAY_SIZE; i += 1) {
      const rect = traySlotRects[i]!;
      this.backdropGraphics
        .roundRect(rect.x, rect.y, rect.width, rect.height, 6)
        .fill({ color: palette.slotBg, alpha: light ? 0.36 : 0.32 })
        .stroke({ width: 1.5, color: palette.slotBorder, alpha: light ? 0.72 : 0.44 });

      const tick = 5;
      const x0 = rect.x + 4; const y0 = rect.y + 4;
      const x1 = rect.x + rect.width - 4; const y1 = rect.y + rect.height - 4;
      this.backdropGraphics
        .moveTo(x0, y0 + tick).lineTo(x0, y0).lineTo(x0 + tick, y0)
        .moveTo(x1 - tick, y0).lineTo(x1, y0).lineTo(x1, y0 + tick)
        .moveTo(x0, y1 - tick).lineTo(x0, y1).lineTo(x0 + tick, y1)
        .moveTo(x1 - tick, y1).lineTo(x1, y1).lineTo(x1, y1 - tick)
        .stroke({ width: 1.2, color: palette.trayBorder, alpha: light ? 0.64 : 0.42 });
    }
  }
}
