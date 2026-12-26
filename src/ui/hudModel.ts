import type { ScoreBreakdown } from '../core/scoring';
import {
  DEFAULT_LANGUAGE,
  formatFinalScoreHint,
  formatHudScoreLine,
  formatMoveHintText,
  formatObjectiveSummaryLocalized,
  formatRunOverBanner,
  formatStageClearBanner,
  formatStageIntroGoalLocalized,
  formatStageLabel,
  getDifficultyLabel,
  getFailReasonLabel,
  getObjectiveTitle,
  getThemeDisplayName,
  getUiStrings,
  type Language,
} from '../shared/i18n';
import type { DifficultyMode, ObjectiveProgressState, PlaceResult, RunFailReason, RunPhase, RunStateView } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, toCssHex, type ThemeDefinition } from '../themes/themeRegistry';

export type UiScreen = 'TITLE' | 'PLAYING' | 'PAUSED' | 'BUFF_PICKER' | 'RUN_OVER';
export type HudTone = 'cyan' | 'gold' | 'magenta' | 'muted';

export interface MoveHint {
  readonly text: string;
  readonly tone: HudTone;
}

export function formatMoveHint(
  result: PlaceResult,
  breakdown: ScoreBreakdown,
  goldSpawned: boolean,
  language: Language = DEFAULT_LANGUAGE,
): MoveHint {
  if (goldSpawned) return { text: formatMoveHintText('gold', breakdown.totalPoints, 0, language), tone: 'gold' };
  if (result.isAllClear) return { text: formatMoveHintText('allClear', breakdown.totalPoints, 0, language), tone: 'gold' };
  if (breakdown.didTriggerComboHit) {
    return { text: formatMoveHintText('comboHit', breakdown.totalPoints, breakdown.comboCount, language), tone: 'gold' };
  }
  if (result.linesCleared >= 4) {
    return { text: formatMoveHintText('mega', breakdown.totalPoints, result.linesCleared, language), tone: 'magenta' };
  }
  if (result.linesCleared === 3) {
    return { text: formatMoveHintText('triple', breakdown.totalPoints, 3, language), tone: 'magenta' };
  }
  if (result.linesCleared === 2) {
    return { text: formatMoveHintText('double', breakdown.totalPoints, 2, language), tone: 'cyan' };
  }
  if (result.linesCleared === 1) {
    return { text: formatMoveHintText('line', breakdown.totalPoints, 1, language), tone: 'cyan' };
  }
  if (breakdown.comboActive) {
    return { text: formatMoveHintText('comboActive', breakdown.totalPoints, breakdown.comboCount, language), tone: 'gold' };
  }
  return { text: formatMoveHintText('points', breakdown.totalPoints, 0, language), tone: 'muted' };
}

export interface HudViewModelInput {
  readonly state: RunStateView;
  readonly bestScore: number;
  readonly bestBeforeRun: number;
  readonly bombArmed: boolean;
  readonly audioMuted: boolean;
  readonly debugEnabled: boolean;
  readonly language?: Language;
  readonly hintOverride?: string;
  readonly hintToneOverride?: HudTone;
}

export interface HudViewModel {
  readonly stageLabel: string;
  readonly scoreLabel: string;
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
  readonly audioLabel: string;
}

export interface StageIntroModel {
  readonly stageNumber: number;
  readonly difficulty: DifficultyMode;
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
  readonly bestStage: number;
  readonly isNewBest: boolean;
  readonly isNewBestStage: boolean;
  readonly failReasonLabel: string;
  readonly difficulty: DifficultyMode;
  readonly difficultyLabel: string;
  readonly seed: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value >= 1 ? 1 : value;
}

export function formatFailReasonLabel(reason: RunFailReason | null, language: Language = DEFAULT_LANGUAGE): string {
  return getFailReasonLabel(reason, language);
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
  const interval = objective.config.hazardIntervalMoves;
  if (interval !== null && interval - objective.hazardMoveCounter <= 1) return true;
  return false;
}

export function isNewBestScore(finalScore: number, bestBeforeRun: number): boolean {
  if (!Number.isFinite(finalScore) || finalScore <= 0) return false;
  const baseline = Number.isFinite(bestBeforeRun) && bestBeforeRun > 0 ? bestBeforeRun : 0;
  return finalScore > baseline;
}

export function isNewBestStage(stageReached: number, bestStageBeforeRun: number): boolean {
  if (!Number.isFinite(stageReached) || stageReached <= 0) return false;
  const baseline = Number.isFinite(bestStageBeforeRun) && bestStageBeforeRun > 0 ? bestStageBeforeRun : 0;
  return stageReached > baseline;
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

export function formatStageIntroGoal(
  objective: ObjectiveProgressState,
  language: Language = DEFAULT_LANGUAGE,
): string {
  return formatStageIntroGoalLocalized(objective, language);
}

export function buildStageIntroModel(
  state: RunStateView,
  theme: ThemeDefinition = getThemeDefinition(DEFAULT_THEME_ID),
  language: Language = DEFAULT_LANGUAGE,
): StageIntroModel {
  const isBossStage = state.objective.config.type === 'CORE_BREAKER';
  return {
    stageNumber: state.stageNumber,
    difficulty: state.difficulty,
    stageLabel: formatStageLabel(state.stageNumber, language, isBossStage, state.difficulty),
    themeName: getThemeDisplayName(theme.id, language),
    themeAccentHex: toCssHex(theme.ui.accentPrimary),
    themeSecondaryHex: toCssHex(theme.ui.accentSecondary),
    themeGoldHex: toCssHex(theme.ui.accentGold),
    themeBgTopHex: toCssHex(theme.ui.hudPanelBg),
    themeBgBottomHex: toCssHex(theme.ui.appBg),
    objectiveTitle: getObjectiveTitle(state.objective.config.type, language),
    objectiveGoal: formatStageIntroGoalLocalized(state.objective, language),
    isBossStage,
  };
}

export function buildRunOverModel(
  state: RunStateView,
  bestScore: number,
  isNewBest: boolean,
  language: Language = DEFAULT_LANGUAGE,
  bestStage = 0,
  isNewBestStageFlag = false,
): RunOverModel {
  return {
    finalScore: state.runScore,
    stageReached: state.stageNumber,
    bestScore: Math.max(bestScore, state.runScore),
    bestStage: Math.max(bestStage, state.stageNumber),
    isNewBest,
    isNewBestStage: isNewBestStageFlag,
    failReasonLabel: formatFailReasonLabel(state.failReason, language),
    difficulty: state.difficulty,
    difficultyLabel: getDifficultyLabel(state.difficulty, language),
    seed: state.seed,
  };
}

export function buildHudViewModel(input: HudViewModelInput): HudViewModel {
  const { state, bombArmed, audioMuted, debugEnabled } = input;
  const lang = input.language ?? DEFAULT_LANGUAGE;
  const ui = getUiStrings(lang);
  const displayBest = Math.max(input.bestScore, state.runScore);
  const isBeatingBest = isNewBestScore(state.runScore, input.bestBeforeRun);
  const needsRescue =
    state.phase === 'PLAYING' &&
    !state.hasAnyValidMove &&
    (state.buffs.rerollCharges > 0 || state.buffs.bombCharges > 0);
  const urgent = state.phase === 'PLAYING' && isObjectiveUrgent(state.objective);

  let objectiveText: string;
  let bannerTone: HudTone = 'cyan';
  let defaultHint = debugEnabled ? ui.hintDebug : ui.hintDrag;
  let defaultHintTone: HudTone = 'muted';

  if (state.phase === 'STAGE_CLEARED') {
    objectiveText = formatStageClearBanner(state.stageNumber, state.lastStageBonus, lang);
    bannerTone = 'gold';
    defaultHint = ui.hintChooseRelic;
    defaultHintTone = 'gold';
  } else if (state.phase === 'RUN_OVER') {
    objectiveText = formatRunOverBanner(state.failReason, lang);
    bannerTone = 'magenta';
    defaultHint = formatFinalScoreHint(state.runScore, lang);
    defaultHintTone = 'magenta';
  } else {
    objectiveText = formatObjectiveSummaryLocalized(state.objective, lang);
    const isGoldObj = state.objective.config.type === 'CORE_BREAKER' || state.objective.config.type === 'GOLD_RUSH';
    bannerTone = urgent ? 'magenta' : isGoldObj ? 'gold' : 'cyan';
    if (bombArmed) {
      defaultHint = ui.hintTapBomb;
      defaultHintTone = 'gold';
    } else if (needsRescue) {
      defaultHint = ui.hintUseRescue;
      defaultHintTone = 'gold';
    }
  }

  return {
    stageLabel: formatStageLabel(state.stageNumber, lang, false, state.difficulty),
    scoreLabel: formatHudScoreLine(state.stageScore, state.runScore, displayBest, lang),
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
    audioLabel: audioMuted ? ui.hudAudioMuted : ui.hudAudioOn,
  };
}
