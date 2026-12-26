import type { BoardView } from './boardView';
import { pointToBoardCell, type PortraitLayout } from './layout';

export interface BombControllerHost {
  readonly onDetonate: (row: number, col: number) => boolean;
  readonly onArmChange: (armed: boolean) => void;
}

export interface BombControllerOptions {
  readonly canvas: HTMLCanvasElement;
  readonly boardView: BoardView;
  readonly host: BombControllerHost;
}

/**
 * Handles interactive 3x3 Nova Blast targeting on the PixiJS canvas (mouse hover/click & touch tap/drag).
 * Uses direct pointer coordinates so tapping a cell bombs that exact cell while showing a pulsing 3x3 reticle.
 */
export class BombController {
  private readonly canvas: HTMLCanvasElement;
  private readonly boardView: BoardView;
  private readonly host: BombControllerHost;
  private readonly abort = new AbortController();

  private layout: PortraitLayout | null = null;
  private armed = false;
  private hoverRow = -1;
  private hoverCol = -1;
  private activePointerId = -1;

  constructor(options: BombControllerOptions) {
    this.canvas = options.canvas;
    this.boardView = options.boardView;
    this.host = options.host;

    const signal = this.abort.signal;
    this.canvas.addEventListener('pointerdown', this.onPointerDown, { signal });
    this.canvas.addEventListener('pointermove', this.onPointerMove, { signal });
    this.canvas.addEventListener('pointerup', this.onPointerUp, { signal });
    this.canvas.addEventListener('pointercancel', this.onPointerCancel, { signal });
    this.canvas.addEventListener('pointerleave', this.onPointerLeave, { signal });
  }

  isArmed(): boolean {
    return this.armed;
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
  }

  setArmed(next: boolean): void {
    if (this.armed === next) return;
    this.armed = next;
    this.activePointerId = -1;
    this.hoverRow = -1;
    this.hoverCol = -1;
    this.boardView.clearPreview();
    this.canvas.style.cursor = next ? 'crosshair' : '';
    this.host.onArmChange(next);
  }

  destroy(): void {
    this.setArmed(false);
    this.abort.abort();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.armed || !this.layout) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const cell = this.clientToCell(event.clientX, event.clientY);
    if (!cell) return;

    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.updatePreview(cell.row, cell.col);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.armed || !this.layout) return;
    if (this.activePointerId >= 0 && event.pointerId !== this.activePointerId) return;

    const cell = this.clientToCell(event.clientX, event.clientY);
    if (!cell) {
      if (this.hoverRow !== -1 || this.hoverCol !== -1) {
        this.hoverRow = this.hoverCol = -1;
        this.boardView.clearPreview();
      }
      return;
    }
    this.updatePreview(cell.row, cell.col);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (!this.armed || !this.layout) return;
    if (this.activePointerId >= 0 && event.pointerId !== this.activePointerId) return;

    const hadBoardDown = this.activePointerId >= 0;
    this.activePointerId = -1;
    if (!hadBoardDown) return;

    const cell = this.clientToCell(event.clientX, event.clientY);
    if (!cell) {
      this.boardView.clearPreview();
      this.hoverRow = this.hoverCol = -1;
      return;
    }

    event.preventDefault();
    const detonated = this.host.onDetonate(cell.row, cell.col);
    if (detonated) {
      this.setArmed(false);
    } else {
      this.boardView.clearPreview();
      this.hoverRow = this.hoverCol = -1;
    }
  };

  private readonly onPointerCancel = (): void => {
    this.activePointerId = -1;
    this.hoverRow = this.hoverCol = -1;
    if (this.armed) this.boardView.clearPreview();
  };

  private readonly onPointerLeave = (): void => {
    if (!this.armed || this.activePointerId >= 0) return;
    this.hoverRow = this.hoverCol = -1;
    this.boardView.clearPreview();
  };

  private clientToCell(clientX: number, clientY: number) {
    if (!this.layout) return null;
    const rect = this.canvas.getBoundingClientRect();
    return pointToBoardCell(this.layout, clientX - rect.left, clientY - rect.top);
  }

  private updatePreview(row: number, col: number): void {
    if (row === this.hoverRow && col === this.hoverCol) return;
    this.hoverRow = row;
    this.hoverCol = col;
    this.boardView.setBombPreview(row, col);
  }
}
