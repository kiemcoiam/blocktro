import { formatObjectiveSummary } from '../core/objectives';
import type { ScoreBreakdown } from '../core/scoring';
import type { ObjectiveProgressState, PlaceResult, RunFailReason, RunPhase, RunStateView } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, toCssHex, type ThemeDefinition } from '../themes/themeRegistry';

export type UiScreen = 'TITLE' | 'PLAYING' | 'PAUSED' | 'BUFF_PICKER' | 'RUN_OVER';
export type HudTone = 'cyan' | 'gold' | 'magenta' | 'muted';

export interface MoveHint {
  readonly text: string;
  readonly tone: HudTone;
}

export function formatMoveHint(result: PlaceResult, breakdown: ScoreBreakdown, goldSpawned: boolean): MoveHint {
  if (goldSpawned) return { text: `MIDAS GOLD!  +${breakdown.totalPoints}`, tone: 'gold' };
  if (result.isAllClear) return { text: `ALL CLEAR!  +${breakdown.totalPoints}`, tone: 'gold' };
  if (breakdown.didTriggerComboHit) return { text: `COMBO x${breakdown.comboCount}!  +${breakdown.totalPoints}`, tone: 'gold' };
  if (result.linesCleared >= 3) {
    return { text: `${result.linesCleared >= 4 ? `MEGA x${result.linesCleared}` : 'TRIPLE'}!  +${breakdown.totalPoints}`, tone: 'magenta' };
  }
  if (result.linesCleared >= 1) return { text: `${result.linesCleared === 2 ? 'DOUBLE' : 'LINE'}!  +${breakdown.totalPoints}`, tone: 'cyan' };
  if (breakdown.comboActive) return { text: `COMBO x${breakdown.comboCount}  +${breakdown.totalPoints}`, tone: 'gold' };
  return { text: `+${breakdown.totalPoints} PTS`, tone: 'muted' };
}

export interface HudViewModelInput {
  readonly state: RunStateView;
  readonly bestScore: number;
  readonly bestBeforeRun: number;
  readonly bombArmed: boolean;
  readonly audioMuted: boolean;
  readonly debugEnabled: boolean;
  readonly hintOverride?: string;
  readonly hintToneOverride?: HudTone;
}

export interface HudViewModel {
  readonly stageLabel: string;
  readonly stageScore: number;
  readonly runScore: number;
  readonly bestScore: number;
  readonly isBeatingBest: boolean;
  readonly objectiveText: string;
  readonly progressRatio: number;
  readonly timerRatio: number | null;
  readonly isUrgent: boolean;
  readonly bannerTone: HudTone;
  readonly hintText: string;
  readonly hintTone: HudTone;
  readonly needsRescue: boolean;
  readonly audioMuted: boolean;
}

export interface StageIntroModel {
  readonly stageNumber: number;
  readonly stageLabel: string;
  readonly themeName: string;
  readonly themeAccentHex: string;
  readonly themeSecondaryHex: string;
  readonly themeGoldHex: string;
  readonly themeBgTopHex: string;
  readonly themeBgBottomHex: string;
  readonly objectiveTitle: string;
  readonly objectiveGoal: string;
  readonly isBossStage: boolean;
}

export interface RunOverModel {
  readonly finalScore: number;
  readonly stageReached: number;
  readonly bestScore: number;
  readonly isNewBest: boolean;
  readonly failReasonLabel: string;
  readonly seed: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value >= 1 ? 1 : value;
}

export function formatFailReasonLabel(reason: RunFailReason | null): string {
  if (reason === 'TIME_UP') return 'TIME UP';
  if (reason === 'OUT_OF_MOVES') return 'OUT OF MOVES';
  return 'NO VALID MOVES';
}

export function computeObjectiveProgressRatio(objective: ObjectiveProgressState): number {
  if (objective.completed) return 1;
  if (objective.config.target <= 0) return 0;
  return clamp01(objective.current / objective.config.target);
}

export function computeTimerRatio(objective: ObjectiveProgressState): number | null {
  if (objective.config.type !== 'TIME_ATTACK') return null;
  const limit = objective.config.timeLimitSeconds;
  if (limit === null || limit <= 0) return 0;
  return clamp01((objective.remainingTimeSeconds ?? 0) / limit);
}

export function isObjectiveUrgent(objective: ObjectiveProgressState): boolean {
  if (objective.completed) return false;
  if (objective.remainingTimeSeconds !== null && objective.remainingTimeSeconds < 10) return true;
  if (objective.remainingMoves !== null && objective.remainingMoves <= 2) return true;
  return false;
}

export function isNewBestScore(finalScore: number, bestBeforeRun: number): boolean {
  if (!Number.isFinite(finalScore) || finalScore <= 0) return false;
  const baseline = Number.isFinite(bestBeforeRun) && bestBeforeRun > 0 ? bestBeforeRun : 0;
  return finalScore > baseline;
}

export function canInteractWithBoard(screen: UiScreen, stageIntroActive: boolean, bombArmed: boolean): boolean {
  return screen === 'PLAYING' && !stageIntroActive && !bombArmed;
}

export function shouldTickStageTimer(screen: UiScreen, stageIntroActive: boolean, phase: RunPhase): boolean {
  return screen === 'PLAYING' && !stageIntroActive && phase === 'PLAYING';
}

export function resolveRunSeed(rawInput: string, nextAutoSeed: () => number): number | string {
  const trimmed = rawInput.trim();
  if (trimmed.length === 0) return nextAutoSeed();
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return trimmed;
}

export function formatStageIntroGoal(objective: ObjectiveProgressState): string {
  const { config } = objective;
  switch (config.type) {
    case 'SCORE_TARGET':
      return `REACH ${config.target} PTS`;
    case 'TIME_ATTACK':
      return `SCORE ${config.target} PTS IN ${Math.ceil(config.timeLimitSeconds ?? 0)}s`;
    case 'COMBO_STREAK':
      return `HIT A x${config.target} COMBO STREAK`;
    case 'BIG_BLAST':
      return `SCORE ${config.target}+ OR CLEAR ${config.altLinesTarget ?? 3} LINES`;
    case 'LINE_HUNTER':
      return `CLEAR ${config.target} LINES IN ${config.moveLimit ?? 0} MOVES`;
    case 'CORE_BREAKER':
      return `SHATTER ALL ${config.target} CORE TILES`;
  }
}

export function buildStageIntroModel(
  state: RunStateView,
  theme: ThemeDefinition = getThemeDefinition(DEFAULT_THEME_ID),
): StageIntroModel {
  const isBossStage = state.objective.config.type === 'CORE_BREAKER';
  return {
    stageNumber: state.stageNumber,
    stageLabel: isBossStage ? `BOSS STAGE ${state.stageNumber}` : `STAGE ${state.stageNumber}`,
    themeName: theme.name,
    themeAccentHex: toCssHex(theme.ui.accentPrimary),
    themeSecondaryHex: toCssHex(theme.ui.accentSecondary),
    themeGoldHex: toCssHex(theme.ui.accentGold),
    themeBgTopHex: toCssHex(theme.ui.hudPanelBg),
    themeBgBottomHex: toCssHex(theme.ui.appBg),
    objectiveTitle: state.objective.config.title,
    objectiveGoal: formatStageIntroGoal(state.objective),
    isBossStage,
  };
}

export function buildRunOverModel(
  state: RunStateView,
  bestScore: number,
  isNewBest: boolean,
): RunOverModel {
  return {
    finalScore: state.runScore,
    stageReached: state.stageNumber,
    bestScore: Math.max(bestScore, state.runScore),
    isNewBest,
    failReasonLabel: formatFailReasonLabel(state.failReason),
    seed: state.seed,
  };
}

export function buildHudViewModel(input: HudViewModelInput): HudViewModel {
  const { state, bombArmed, audioMuted, debugEnabled } = input;
  const displayBest = Math.max(input.bestScore, state.runScore);
  const isBeatingBest = isNewBestScore(state.runScore, input.bestBeforeRun);
  const needsRescue =
    state.phase === 'PLAYING' &&
    !state.hasAnyValidMove &&
    (state.buffs.rerollCharges > 0 || state.buffs.bombCharges > 0);
  const urgent = state.phase === 'PLAYING' && isObjectiveUrgent(state.objective);

  let objectiveText: string;
  let bannerTone: HudTone = 'cyan';
  let defaultHint = debugEnabled ? 'DEBUG [D] / 5×STAGE' : 'DRAG PIECES TO GRID';
  let defaultHintTone: HudTone = 'muted';

  if (state.phase === 'STAGE_CLEARED') {
    objectiveText = `STAGE ${state.stageNumber} CLEAR!  +${state.lastStageBonus}`;
    bannerTone = 'gold';
    defaultHint = 'CHOOSE 1 RELIC TO ADVANCE';
    defaultHintTone = 'gold';
  } else if (state.phase === 'RUN_OVER') {
    objectiveText = `RUN OVER  •  ${formatFailReasonLabel(state.failReason)}`;
    bannerTone = 'magenta';
    defaultHint = `FINAL SCORE ${state.runScore}`;
    defaultHintTone = 'magenta';
  } else {
    objectiveText = formatObjectiveSummary(state.objective);
    bannerTone = urgent ? 'magenta' : state.objective.config.type === 'CORE_BREAKER' ? 'gold' : 'cyan';
    if (bombArmed) {
      defaultHint = 'TAP BOARD 3×3';
      defaultHintTone = 'gold';
    } else if (needsRescue) {
      defaultHint = 'USE REROLL / BOMB!';
      defaultHintTone = 'gold';
    }
  }

  return {
    stageLabel: `STAGE ${state.stageNumber}`,
    stageScore: state.stageScore,
    runScore: state.runScore,
    bestScore: displayBest,
    isBeatingBest,
    objectiveText,
    progressRatio: state.phase === 'STAGE_CLEARED' ? 1 : computeObjectiveProgressRatio(state.objective),
    timerRatio: state.phase === 'PLAYING' ? computeTimerRatio(state.objective) : null,
    isUrgent: urgent,
    bannerTone,
    hintText: input.hintOverride ?? defaultHint,
    hintTone: input.hintToneOverride ?? defaultHintTone,
    needsRescue,
    audioMuted,
  };
}
