import type { DomainEventMap } from '../shared/types';

export const STAGE_CLEAR_CELEBRATE_DELAY_SEC = 0.72;
export const STAGE_CLEAR_PICKER_DELAY_SEC = 1.68;

export interface StageClearCallbacks {
  readonly onCelebrate: (
    stageClear: DomainEventMap['STAGE_CLEARED'],
    bonusEvent: DomainEventMap['SCORE_GAINED'] | null,
  ) => void;
  readonly onOpenPicker: () => void;
}

/**
 * 100% Pure TS 3-Beat Stage Clear Choreography Sequencer:
 * - Beat 1 (0.00s -> 0.72s): Lets the winning move's Combo/Clear FX & score orbs finish sucking into Total Score.
 * - Beat 2 (0.72s -> 1.68s): Triggers Stage Clear confetti, bonus score orbs, fanfare & non-overlapping voice.
 * - Beat 3 (1.68s):          Opens the 4-card 2x2 Reward Picker modal cleanly.
 */
export class StageClearSequence {
  private stage: 0 | 1 | 2 = 0;
  private elapsed = 0;
  private celebrateAt = STAGE_CLEAR_CELEBRATE_DELAY_SEC;
  private pickerAt = STAGE_CLEAR_PICKER_DELAY_SEC;
  private pendingClear: DomainEventMap['STAGE_CLEARED'] | null = null;
  private pendingBonus: DomainEventMap['SCORE_GAINED'] | null = null;

  isActive(): boolean {
    return this.stage > 0;
  }

  captureStageCleared(payload: DomainEventMap['STAGE_CLEARED']): void {
    this.pendingClear = payload;
  }

  captureStageBonus(payload: DomainEventMap['SCORE_GAINED']): void {
    if (payload.source === 'STAGE_BONUS') this.pendingBonus = payload;
  }

  begin(hasMoveCombo = true): void {
    if (this.stage > 0) return;
    this.stage = 1;
    this.elapsed = 0;
    this.celebrateAt = hasMoveCombo ? STAGE_CLEAR_CELEBRATE_DELAY_SEC : 0.08;
    this.pickerAt = hasMoveCombo ? STAGE_CLEAR_PICKER_DELAY_SEC : 0.95;
  }

  update(dtSeconds: number, callbacks: StageClearCallbacks): void {
    if (this.stage === 0 || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
    this.elapsed += dtSeconds;

    if (this.stage === 1 && this.elapsed >= this.celebrateAt) {
      this.stage = 2;
      if (this.pendingClear) {
        callbacks.onCelebrate(this.pendingClear, this.pendingBonus);
      }
      this.pendingClear = null;
      this.pendingBonus = null;
    }

    if (this.stage === 2 && this.elapsed >= this.pickerAt) {
      this.stage = 0;
      this.elapsed = 0;
      callbacks.onOpenPicker();
    }
  }

  reset(): void {
    this.stage = 0;
    this.elapsed = 0;
    this.pendingClear = null;
    this.pendingBonus = null;
  }
}
