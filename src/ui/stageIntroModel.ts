import { formatDailyDisplayDate } from '../core/gameModes';
import { isBossObjectiveType } from '../core/objectives';
import {
  DEFAULT_LANGUAGE,
  formatDailyStageLabel,
  formatMysteryRevealText,
  formatStageIntroGoalLocalized,
  formatStageLabel,
  getDifficultyLabel,
  getObjectiveRuleText,
  getObjectiveTitle,
  getPactText,
  getStageBoostText,
  getStageIntensityLabel,
  getThemeDisplayName,
  getUiStrings,
  type Language,
} from '../shared/i18n';
import type { DifficultyMode, ObjectiveProgressState, RunStateView, StageIntensity } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, toCssHex, type ThemeDefinition } from '../themes/themeRegistry';

export interface StageIntroModifierChip {
  readonly kind: 'boost' | 'pact';
  readonly title: string;
  readonly proDetail: string;
  readonly conDetail?: string;
}

export interface StageIntroBoardStats {
  readonly obstacleCount?: number;
  readonly goldCount?: number;
  readonly dailyOfficialDone?: boolean;
}

export interface StageIntroModel {
  readonly stageNumber: number;
  readonly difficulty: DifficultyMode;
  readonly difficultyLabel: string;
  readonly stageIntensity: StageIntensity;
  readonly stageIntensityLabel: string;
  readonly stageLabel: string;
  readonly themeName: string;
  readonly themeAccentHex: string;
  readonly themeSecondaryHex: string;
  readonly themeGoldHex: string;
  readonly themeBgTopHex: string;
  readonly themeBgBottomHex: string;
  readonly objectiveTitle: string;
  readonly objectiveGoal: string;
  readonly objectiveRule: string;
  readonly boardNotices: readonly string[];
  readonly mysteryRevealText: string | null;
  readonly activeModifierChips: readonly StageIntroModifierChip[];
  readonly isBossStage: boolean;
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
  boardStats?: StageIntroBoardStats,
): StageIntroModel {
  const isBossStage = isBossObjectiveType(state.objective.config.type);
  const isDaily = state.gameMode === 'DAILY';
  const boardNotices: string[] = [];
  if (isDaily) {
    const ui = getUiStrings(language);
    const dateTag = state.dailyDateKey ? formatDailyDisplayDate(state.dailyDateKey) : '';
    const statusTag = boardStats?.dailyOfficialDone ? ui.dailyPracticeBadge : ui.dailyOfficialLabel;
    boardNotices.push(dateTag ? `${dateTag} • ${statusTag}` : statusTag);
  }
  if (isBossStage) {
    boardNotices.push(language === 'vi' ? 'BOSS ×1.5 THƯỞNG' : 'BOSS ×1.5 BONUS');
  }
  if (state.coreCount > 0) {
    boardNotices.push(language === 'vi' ? `${state.coreCount} GẠCH LÕI` : `${state.coreCount} CORE TILES`);
  }
  const goldCount = boardStats?.goldCount ?? (state.objective.config.goldSeedCount ?? 0);
  if (goldCount > 0) {
    boardNotices.push(language === 'vi' ? `${goldCount} Ô VÀNG ★` : `${goldCount} GOLD ★`);
  }
  const obstacleCount = boardStats?.obstacleCount ?? 0;
  if (obstacleCount > 0) {
    boardNotices.push(language === 'vi' ? `${obstacleCount} GẠCH CẢN` : `${obstacleCount} OBSTACLES`);
  }
  if (state.buffs.shieldCharges > 0) {
    boardNotices.push(language === 'vi' ? `KHIÊN ×${state.buffs.shieldCharges}` : `SHIELD ×${state.buffs.shieldCharges}`);
  }

  const activeModifierChips: StageIntroModifierChip[] = [];
  for (const boostId of state.buffs.activeStageBoosts) {
    const t = getStageBoostText(boostId, language);
    activeModifierChips.push({ kind: 'boost', title: t.name, proDetail: t.description });
  }
  for (const pactId of state.buffs.activePacts) {
    const p = getPactText(pactId, language);
    activeModifierChips.push({ kind: 'pact', title: p.name, proDetail: p.proText, conDetail: p.conText });
  }

  return {
    stageNumber: state.stageNumber,
    difficulty: state.difficulty,
    difficultyLabel: getDifficultyLabel(state.difficulty, language),
    stageIntensity: state.stageIntensity,
    stageIntensityLabel: getStageIntensityLabel(state.stageIntensity, language),
    stageLabel: isDaily
      ? formatDailyStageLabel(state.stageNumber, language, isBossStage)
      : formatStageLabel(state.stageNumber, language, isBossStage, state.difficulty),
    themeName: getThemeDisplayName(theme.id, language),
    themeAccentHex: toCssHex(theme.ui.accentPrimary),
    themeSecondaryHex: toCssHex(theme.ui.accentSecondary),
    themeGoldHex: toCssHex(theme.ui.accentGold),
    themeBgTopHex: toCssHex(theme.ui.hudPanelBg),
    themeBgBottomHex: toCssHex(theme.ui.appBg),
    objectiveTitle: getObjectiveTitle(state.objective.config.type, language),
    objectiveGoal: formatStageIntroGoalLocalized(state.objective, language),
    objectiveRule: getObjectiveRuleText(state.objective.config.type, language),
    boardNotices,
    mysteryRevealText: formatMysteryRevealText(state.buffs.lastRewardSummary, language),
    activeModifierChips,
    isBossStage,
  };
}
