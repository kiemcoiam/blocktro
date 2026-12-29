import { RUN_REPLAY_VERSION, resolveLeaderboardBoard, type ReplayVerificationResult, type RunReplayAction, type RunReplayPayload } from '../shared/leaderboardTypes';
import type { DifficultyMode, GameMode, RewardCardId } from '../shared/types';
import { isInBounds } from './board';
import { dailyDateKeyToSeed, isDailyDateKey, isGameMode } from './gameModes';
import { isRewardCardId } from './rewardCatalog';
import { normalizeSeed } from './rng';
import { RunController } from './runController';

export const MAX_RUN_REPLAY_ACTIONS = 20_000;
export const MAX_SINGLE_TICK_SECONDS = 300;
export const MAX_TOTAL_TICK_SECONDS = 14_400;

export interface RunReplayStartConfig {
  readonly gameMode: GameMode; readonly difficulty: DifficultyMode;
  readonly seed: number; readonly dailyDateKey: string | null;
}
export interface VerifyRunReplayOptions { readonly claimedScore?: number; readonly requireRunOver?: boolean; }

const isDifficulty = (v: unknown): v is DifficultyMode => v === 'NORMAL' || v === 'HARD';
const isSlotIndex = (v: unknown): v is 0 | 1 | 2 => v === 0 || v === 1 || v === 2;

function validateAction(raw: unknown, index: number): RunReplayAction {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(`Invalid action at step ${index}`);
  const obj = raw as Record<string, unknown>;
  switch (obj.t) {
    case 'P':
      if (!isSlotIndex(obj.s) || typeof obj.r !== 'number' || typeof obj.c !== 'number' || !Number.isInteger(obj.r) || !Number.isInteger(obj.c) || !isInBounds(obj.r, obj.c)) {
        throw new Error(`Invalid place action at step ${index}`);
      }
      return { t: 'P', s: obj.s, r: obj.r, c: obj.c };
    case 'R': return { t: 'R' };
    case 'B':
      if (typeof obj.r !== 'number' || typeof obj.c !== 'number' || !Number.isInteger(obj.r) || !Number.isInteger(obj.c) || !isInBounds(obj.r, obj.c)) {
        throw new Error(`Invalid bomb action at step ${index}`);
      }
      return { t: 'B', r: obj.r, c: obj.c };
    case 'K':
      if (!isRewardCardId(obj.id)) throw new Error(`Invalid reward card at step ${index}`);
      return { t: 'K', id: obj.id };
    case 'S': return { t: 'S' };
    case 'T':
      if (typeof obj.dt !== 'number' || !Number.isFinite(obj.dt) || obj.dt <= 0 || obj.dt > MAX_SINGLE_TICK_SECONDS) {
        throw new Error(`Invalid timer tick at step ${index}`);
      }
      return { t: 'T', dt: obj.dt };
    default: throw new Error(`Unknown action type at step ${index}`);
  }
}

export function validateRunReplayPayload(raw: unknown): RunReplayPayload {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('Replay payload must be an object');
  const obj = raw as Record<string, unknown>;
  if (obj.version !== RUN_REPLAY_VERSION) throw new Error(`Unsupported replay version: ${String(obj.version)}`);
  if (!isGameMode(obj.gameMode)) throw new Error('Invalid replay gameMode');
  if (!isDifficulty(obj.difficulty)) throw new Error('Invalid replay difficulty');
  if (typeof obj.seed !== 'number' || !Number.isFinite(obj.seed)) throw new Error('Invalid replay seed');

  const dailyDateKey = obj.dailyDateKey === null || obj.dailyDateKey === undefined ? null : obj.dailyDateKey;
  if (dailyDateKey !== null && (typeof dailyDateKey !== 'string' || !isDailyDateKey(dailyDateKey))) throw new Error('Invalid replay dailyDateKey');
  if (!Array.isArray(obj.actions)) throw new Error('Replay actions must be an array');
  if (obj.actions.length > MAX_RUN_REPLAY_ACTIONS) throw new Error(`Replay exceeds max action limit (${MAX_RUN_REPLAY_ACTIONS})`);

  const actions: RunReplayAction[] = new Array(obj.actions.length);
  for (let i = 0; i < obj.actions.length; i += 1) actions[i] = validateAction(obj.actions[i], i);
  return {
    version: RUN_REPLAY_VERSION, gameMode: obj.gameMode,
    difficulty: obj.gameMode === 'ROGUELITE' ? obj.difficulty : 'NORMAL',
    seed: normalizeSeed(obj.seed), dailyDateKey: obj.gameMode === 'DAILY' ? dailyDateKey : null, actions,
  };
}

function cloneAction(a: RunReplayAction): RunReplayAction {
  switch (a.t) {
    case 'P': return { t: 'P', s: a.s, r: a.r, c: a.c };
    case 'B': return { t: 'B', r: a.r, c: a.c };
    case 'K': return { t: 'K', id: a.id };
    case 'T': return { t: 'T', dt: a.dt };
    case 'R': return { t: 'R' };
    case 'S': return { t: 'S' };
  }
}

/** Lightweight production replay recorder; coalesces TIME_ATTACK ticks in-place (Zero-GC hot loop). */
export class RunReplayRecorder {
  private gameMode: GameMode = 'ROGUELITE'; private difficulty: DifficultyMode = 'NORMAL';
  private seed = 1; private dailyDateKey: string | null = null;
  private actions: RunReplayAction[] = []; private tainted = false;

  reset(config: RunReplayStartConfig): void {
    this.gameMode = config.gameMode; this.difficulty = config.gameMode === 'ROGUELITE' ? config.difficulty : 'NORMAL';
    this.seed = normalizeSeed(config.seed); this.dailyDateKey = config.gameMode === 'DAILY' ? config.dailyDateKey : null;
    this.actions = []; this.tainted = false;
  }
  markTainted(): void { this.tainted = true; }
  isTainted(): boolean { return this.tainted; }
  getActionCount(): number { return this.actions.length; }

  recordPlace(slotIndex: number, row: number, col: number): void {
    if (isSlotIndex(slotIndex) && isInBounds(row, col) && this.actions.length < MAX_RUN_REPLAY_ACTIONS) {
      this.actions.push({ t: 'P', s: slotIndex, r: row, c: col });
    }
  }
  recordReroll(): void { if (this.actions.length < MAX_RUN_REPLAY_ACTIONS) this.actions.push({ t: 'R' }); }
  recordBomb(row: number, col: number): void {
    if (isInBounds(row, col) && this.actions.length < MAX_RUN_REPLAY_ACTIONS) this.actions.push({ t: 'B', r: row, c: col });
  }
  recordPickReward(cardId: RewardCardId): void {
    if (this.actions.length < MAX_RUN_REPLAY_ACTIONS) this.actions.push({ t: 'K', id: cardId });
  }
  recordSkipReward(): void { if (this.actions.length < MAX_RUN_REPLAY_ACTIONS) this.actions.push({ t: 'S' }); }
  recordTimerTick(dtSeconds: number, didTriggerTimeout = false): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
    const lastIdx = this.actions.length - 1;
    const last = lastIdx >= 0 ? this.actions[lastIdx] : null;
    if (last && last.t === 'T' && last.dt + dtSeconds <= MAX_SINGLE_TICK_SECONDS - 0.1) {
      const nextDt = last.dt + dtSeconds + (didTriggerTimeout ? 0.002 : 0);
      this.actions[lastIdx] = { t: 'T', dt: Math.min(MAX_SINGLE_TICK_SECONDS, Math.round(nextDt * 10000) / 10000) };
      return;
    }
    if (this.actions.length >= MAX_RUN_REPLAY_ACTIONS) return;
    const nextDt = dtSeconds + (didTriggerTimeout ? 0.002 : 0);
    this.actions.push({ t: 'T', dt: Math.min(MAX_SINGLE_TICK_SECONDS, Math.round(nextDt * 10000) / 10000) });
  }
  exportPayload(): RunReplayPayload {
    return {
      version: RUN_REPLAY_VERSION, gameMode: this.gameMode, difficulty: this.difficulty,
      seed: this.seed, dailyDateKey: this.dailyDateKey, actions: this.actions.map(cloneAction),
    };
  }
}

/**
 * Pure deterministic anti-cheat verifier.
 * Re-executes the entire run inside `RunController` and returns the authoritative score.
 */
export function verifyRunReplay(
  rawPayload: unknown,
  options: VerifyRunReplayOptions = {},
): ReplayVerificationResult {
  let payload: RunReplayPayload;
  try {
    payload = validateRunReplayPayload(rawPayload);
  } catch (err) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      message: err instanceof Error ? err.message : 'Invalid replay payload',
    };
  }

  if (payload.gameMode === 'DAILY') {
    if (!payload.dailyDateKey || payload.seed !== normalizeSeed(dailyDateKeyToSeed(payload.dailyDateKey))) {
      return {
        ok: false,
        code: 'INVALID_DAILY_SEED',
        message: 'Daily challenge seed does not match dailyDateKey',
      };
    }
  }

  const controller = new RunController({
    seed: payload.seed,
    gameMode: payload.gameMode,
    difficulty: payload.difficulty,
    dailyDateKey: payload.dailyDateKey,
  });

  let totalLines = 0;
  let maxCombo = 0;
  let totalTickSeconds = 0;

  controller.getEventBus().on('LINES_CLEARED', (ev) => {
    totalLines += ev.linesCleared;
  });
  controller.getEventBus().on('COMBO_HIT', (ev) => {
    if (ev.comboCount > maxCombo) maxCombo = ev.comboCount;
  });

  for (let i = 0; i < payload.actions.length; i += 1) {
    const action = payload.actions[i]!;
    let ok = false;

    switch (action.t) {
      case 'P':
        ok = controller.placePiece(action.s, action.r, action.c).ok;
        break;
      case 'R':
        ok = controller.useReroll();
        break;
      case 'B':
        ok = controller.useBomb(action.r, action.c).ok;
        break;
      case 'K':
        ok = controller.pickReward(action.id);
        break;
      case 'S':
        ok = controller.advanceToNextStage();
        break;
      case 'T': {
        totalTickSeconds += action.dt;
        if (totalTickSeconds > MAX_TOTAL_TICK_SECONDS) {
          return {
            ok: false,
            code: 'ILLEGAL_ACTION',
            message: `Timer total exceeded maximum limit at step ${i}`,
            failedAtStep: i,
          };
        }
        if (controller.getPhase() !== 'PLAYING' || controller.getRemainingTimeSeconds() === null) {
          ok = false;
        } else {
          controller.tickTimer(action.dt);
          ok = true;
        }
        break;
      }
    }

    if (!ok) {
      return {
        ok: false,
        code: 'ILLEGAL_ACTION',
        message: `Replay action "${action.t}" rejected at step ${i}`,
        failedAtStep: i,
      };
    }
  }

  const finalState = controller.getState();
  const verifiedScore = finalState.runScore;
  const board = resolveLeaderboardBoard(payload.gameMode, payload.difficulty);

  if (options.requireRunOver && finalState.phase !== 'RUN_OVER') {
    return {
      ok: false,
      code: 'RUN_NOT_FINISHED',
      message: `Replay ended in phase "${finalState.phase}" instead of RUN_OVER`,
      board,
      verifiedScore,
      verifiedStage: finalState.stageNumber,
      verifiedLines: totalLines,
      phase: finalState.phase,
    };
  }

  if (typeof options.claimedScore === 'number' && Number.isFinite(options.claimedScore)) {
    if (Math.floor(options.claimedScore) !== verifiedScore) {
      return {
        ok: false,
        code: 'SCORE_MISMATCH',
        message: `Claimed score ${Math.floor(options.claimedScore)} does not match verified score ${verifiedScore}`,
        board,
        verifiedScore,
        verifiedStage: finalState.stageNumber,
        verifiedLines: totalLines,
        phase: finalState.phase,
      };
    }
  }

  return {
    ok: true,
    code: 'OK',
    message: 'Replay verified',
    board,
    seed: finalState.seed,
    dailyDateKey: finalState.dailyDateKey,
    verifiedScore,
    verifiedStage: finalState.stageNumber,
    verifiedLines: totalLines,
    verifiedMaxCombo: Math.max(maxCombo, finalState.maxComboInStage),
    phase: finalState.phase,
    failReason: finalState.failReason,
    actionCount: payload.actions.length,
  };
}
