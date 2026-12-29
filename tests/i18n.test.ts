import { describe, expect, it } from 'vitest';
import { ALL_BUFF_IDS, BUFF_DEFINITIONS } from '../src/core/buffs';
import { DEFAULT_ENTITLEMENT_STATE } from '../src/core/entitlements';
import { ALL_OBJECTIVE_TYPES, OBJECTIVE_TITLES, createObjectiveConfig, createObjectiveState } from '../src/core/objectives';
import { RunController } from '../src/core/runController';
import {
  DEFAULT_PLAYER_PROFILE,
  DEFAULT_SETTINGS,
  STORAGE_SCHEMA_VERSION,
  createCapacitorPreferencesAdapter,
  createMemoryStorageAdapter,
  createStorageService,
  parsePersistedState,
  sanitizeSettings,
  type CapacitorPreferencesPlugin,
} from '../src/platform/storage';
import {
  BUFF_TEXTS_I18N,
  DEFAULT_LANGUAGE,
  FAIL_REASON_LABELS_I18N,
  OBJECTIVE_TITLES_I18N,
  SUPPORTED_LANGUAGES,
  THEME_NAMES_I18N,
  UI_MONO_FONT,
  UI_STRINGS,
  formatBombBlastHint,
  formatBuffAcquiredHint,
  formatBuffLevelBadge,
  formatBuffPickerSubtitle,
  formatBuffPickerTitle,
  formatHudScoreLine,
  formatObjectiveSummaryLocalized,
  formatPauseMeta,
  formatSeedMeta,
  formatSkillBombLabel,
  formatSkillRerollLabel,
  formatStageIntroGoalLocalized,
  formatStageLabel,
  getBuffText,
  getFailReasonLabel,
  getNextLanguage,
  getObjectiveTitle,
  getThemeDisplayName,
  isLanguage,
  type Language,
} from '../src/shared/i18n';
import type { RunFailReason } from '../src/shared/types';
import { THEME_IDS, THEME_REGISTRY, getThemeDefinition } from '../src/themes/themeRegistry';
import { buildHudViewModel, buildRunOverModel, buildStageIntroModel, formatMoveHint } from '../src/ui/hudModel';

describe('shared/i18n — bilingual EN / VI completeness & storage compatibility', () => {
  it('defines matching non-empty UI keys for every supported language (EN & VI)', () => {
    expect(SUPPORTED_LANGUAGES).toEqual(['en', 'vi']);
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('vi')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(isLanguage(null)).toBe(false);
    expect(getNextLanguage('en')).toBe('vi');
    expect(getNextLanguage('vi')).toBe('en');

    // Font stack must prioritize Apple/Windows Unicode-complete monospace before Courier New
    expect(UI_MONO_FONT.indexOf('ui-monospace')).toBeLessThan(UI_MONO_FONT.indexOf('Courier New'));

    const enKeys = Object.keys(UI_STRINGS.en).sort();
    const viKeys = Object.keys(UI_STRINGS.vi).sort();
    expect(viKeys).toEqual(enKeys);

    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = UI_STRINGS[lang];
      for (const key of enKeys) {
        const value = dict[key as keyof typeof dict];
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('covers all 6 objectives, 6 buffs, 5 themes, and 3 fail reasons in both EN and VI without missing keys', () => {
    const failReasons: readonly RunFailReason[] = ['TIME_UP', 'OUT_OF_MOVES', 'NO_VALID_MOVES'];

    for (const lang of SUPPORTED_LANGUAGES) {
      for (const objType of ALL_OBJECTIVE_TYPES) {
        const title = getObjectiveTitle(objType, lang);
        expect(OBJECTIVE_TITLES_I18N[lang][objType]).toBe(title);
        expect(title.trim().length).toBeGreaterThan(0);
        if (lang === 'en') expect(title).toBe(OBJECTIVE_TITLES[objType]);
      }

      for (const buffId of ALL_BUFF_IDS) {
        const text = getBuffText(buffId, lang);
        expect(BUFF_TEXTS_I18N[lang][buffId]).toBe(text);
        expect(text.name.trim().length).toBeGreaterThan(0);
        expect(text.shortTag.trim().length).toBeGreaterThan(0);
        expect(text.description.trim().length).toBeGreaterThan(0);
        expect(text.stackHint.trim().length).toBeGreaterThan(0);
        if (lang === 'en') {
          expect(text.name).toBe(BUFF_DEFINITIONS[buffId].name);
          expect(text.shortTag).toBe(BUFF_DEFINITIONS[buffId].shortTag);
        }
      }

      for (const themeId of THEME_IDS) {
        const name = getThemeDisplayName(themeId, lang);
        expect(THEME_NAMES_I18N[lang][themeId]).toBe(name);
        expect(name.trim().length).toBeGreaterThan(0);
        if (lang === 'en') expect(name).toBe(THEME_REGISTRY[themeId].name);
      }

      for (const reason of failReasons) {
        const label = getFailReasonLabel(reason, lang);
        expect(FAIL_REASON_LABELS_I18N[lang][reason]).toBe(label);
        expect(label.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('formats Vietnamese & English Portrait HUD, Stage Intro, Buff Picker, Skill Bar, and Run Over cleanly', () => {
    expect(formatHudScoreLine(120, 450, 900, 'en')).toBe('SCR 120  TOT 450  BEST 900');
    expect(formatHudScoreLine(120, 450, 900, 'vi')).toBe('ĐIỂM 120  TỔNG 450  KỶ LỤC 900');
    expect(formatStageLabel(3, 'vi')).toBe('MÀN 3');
    expect(formatStageLabel(4, 'vi', true)).toBe('MÀN BOSS 4');
    expect(formatSkillRerollLabel(2, 'en')).toBe('REROLL (2)');
    expect(formatSkillRerollLabel(2, 'vi')).toBe('ĐỔI KHAY (2)');
    expect(formatSkillBombLabel(1, false, 'vi')).toBe('BOM (1)');
    expect(formatSkillBombLabel(1, true, 'vi')).toBe('HỦY BOM');
    expect(formatPauseMeta(2, 850, 42, 'vi')).toBe('MÀN 2  •  TỔNG 850  •  SEED 42');
    expect(formatSeedMeta(42, 'vi')).toBe('MÃ SEED 42');
    expect(formatBuffPickerTitle(2, 'vi')).toBe('QUA MÀN 2!');
    expect(formatBuffPickerSubtitle(500, 'vi')).toBe('+500 ĐIỂM THƯỞNG  •  CHỌN 1 THẺ');
    expect(formatBuffLevelBadge(0, 'vi')).toBe('THẺ MỚI');
    expect(formatBuffLevelBadge(2, 'vi')).toBe('CẤP 2 → CẤP 3');
    expect(formatBuffAcquiredHint('SAFETY_BOMB', 1, 'vi')).toBe('BOM HẠT NHÂN CẤP 1');
    expect(formatBombBlastHint(5, 150, 'vi')).toBe('NỔ -5 Ô (+150)');
    expect(formatBombBlastHint(4, 0, 'vi')).toBe('NỔ -4 Ô');

    // Objective HUD summary + Stage Intro goals for all 6 types in both languages
    for (const type of ALL_OBJECTIVE_TYPES) {
      const objState = createObjectiveState(createObjectiveConfig(type, 2));
      for (const lang of SUPPORTED_LANGUAGES) {
        const summary = formatObjectiveSummaryLocalized(objState, lang);
        const goal = formatStageIntroGoalLocalized(objState, lang);
        expect(summary).toContain(getObjectiveTitle(type, lang));
        expect(goal.trim().length).toBeGreaterThan(0);
      }
    }

    const ctrl = new RunController({ seed: 77, forcedObjective: 'CORE_BREAKER' });
    const viHud = buildHudViewModel({
      state: ctrl.getState(),
      bestScore: 2000,
      bestBeforeRun: 2000,
      bombArmed: false,
      audioMuted: false,
      debugEnabled: false,
      language: 'vi',
    });
    expect(viHud.stageLabel).toBe('MÀN 1');
    expect(viHud.scoreLabel).toBe('ĐIỂM 0  TỔNG 0  KỶ LỤC 2000');
    expect(viHud.audioLabel).toBe('LOA');
    expect(viHud.objectiveText).toContain('PHÁ Ô LÕI');
    expect(viHud.hintText).toBe('KÉO GẠCH VÀO LƯỚI');

    const viIntro = buildStageIntroModel(ctrl.getState(), getThemeDefinition('SOLAR_DESERT'), 'vi');
    expect(viIntro.stageLabel).toBe('MÀN BOSS 1');
    expect(viIntro.themeName).toBe('SA MẠC MẶT TRỜI');
    expect(viIntro.objectiveTitle).toBe('PHÁ Ô LÕI');
    expect(viIntro.objectiveGoal).toContain('Ô LÕI PHÁT SÁNG');

    ctrl.debugTriggerFail('OUT_OF_MOVES');
    const viOver = buildRunOverModel(ctrl.getState(), 2000, false, 'vi');
    expect(viOver.failReasonLabel).toBe('HẾT LƯỢT ĐẶT');
  });

  it('localizes moveHint variants accurately in both EN and VI', () => {
    const baseResult = {
      placed: true, placedCells: [], clearedRows: [], clearedCols: [], clearedCells: [],
      linesCleared: 0, clearedCoreCount: 0, clearedGoldCount: 0, remainingCoreCount: 0, isAllClear: false,
    };
    const baseBreak = {
      placed: true, placementPoints: 40, lineClearBasePoints: 0, multiLineBonusPoints: 0, lineClearPoints: 0,
      allClearBonus: 0, goldBonus: 0, totalPoints: 40, comboCount: 0, comboMultiplier: 1,
      comboActive: false, comboBroken: false, didTriggerComboHit: false,
    };

    expect(formatMoveHint(baseResult, baseBreak, false, 'vi')).toEqual({ text: '+40 ĐIỂM', tone: 'muted' });
    expect(formatMoveHint({ ...baseResult, linesCleared: 1 }, { ...baseBreak, totalPoints: 140 }, false, 'vi')).toEqual({ text: 'ĂN HÀNG!  +140', tone: 'cyan' });
    expect(formatMoveHint({ ...baseResult, linesCleared: 2 }, { ...baseBreak, totalPoints: 340 }, false, 'vi')).toEqual({ text: 'ĂN ĐÔI!  +340', tone: 'cyan' });
    expect(formatMoveHint({ ...baseResult, linesCleared: 3 }, { ...baseBreak, totalPoints: 640 }, false, 'vi')).toEqual({ text: 'ĂN BA!  +640', tone: 'magenta' });
    expect(formatMoveHint({ ...baseResult, linesCleared: 4 }, { ...baseBreak, totalPoints: 1200 }, false, 'vi')).toEqual({ text: 'SIÊU NỔ x4!  +1200', tone: 'magenta' });
    expect(formatMoveHint({ ...baseResult, isAllClear: true }, { ...baseBreak, totalPoints: 900 }, false, 'vi')).toEqual({ text: 'DỌN SẠCH BÀN!  +900', tone: 'gold' });
    expect(formatMoveHint(baseResult, { ...baseBreak, totalPoints: 150 }, true, 'vi')).toEqual({ text: 'VÀNG MIDAS!  +150', tone: 'gold' });
  });

  it('falls back safely to EN for legacy storage payloads lacking language and persists VI across reloads', async () => {
    // Legacy v1 payload created before language existed
    const legacyJson = JSON.stringify({
      version: STORAGE_SCHEMA_VERSION,
      bestScore: 4200,
      settings: { crtEnabled: false, sfxMuted: true, bgmMuted: false },
    });
    expect(parsePersistedState(legacyJson)).toEqual({
      version: STORAGE_SCHEMA_VERSION,
      bestScore: 4200,
      bestStage: 0,
      records: { NORMAL: { bestScore: 4200, bestStage: 0 }, HARD: { bestScore: 0, bestStage: 0 } },
      classicRecord: { bestScore: 0, bestLines: 0, bestCombo: 0 },
      dailyRecords: {},
      settings: {
        crtEnabled: false, sfxMuted: true, bgmMuted: false, voiceMuted: false,
        language: 'en', difficulty: 'NORMAL', gameMode: 'ROGUELITE', themeMode: 'dark', themePreference: 'AUTO',
      },
      playerProfile: DEFAULT_PLAYER_PROFILE,
      pendingSubmissions: [],
      entitlement: DEFAULT_ENTITLEMENT_STATE,
    });

    // Invalid language values safely fall back
    expect(sanitizeSettings({ language: 'jp' })).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ language: 123 }, { ...DEFAULT_SETTINGS, language: 'vi' }).language).toBe('vi');

    // Persists language via memory adapter
    const memAdapter = createMemoryStorageAdapter();
    const s1 = createStorageService(memAdapter);
    await s1.load();
    expect(s1.getSettings().language).toBe('en');
    s1.updateSettings({ language: 'vi' });
    await s1.flush();

    const s2 = createStorageService(memAdapter);
    await s2.load();
    expect(s2.getSettings().language).toBe('vi');

    // Persists language via Capacitor Preferences contract
    const backing = new Map<string, string>();
    const mockCap: CapacitorPreferencesPlugin = {
      async get({ key }) { return { value: backing.get(key) ?? null }; },
      async set({ key, value }) { backing.set(key, value); },
      async remove({ key }) { backing.delete(key); },
    };
    const capAdapter = createCapacitorPreferencesAdapter(mockCap);
    const capServiceA = createStorageService(capAdapter);
    await capServiceA.load();
    const nextLang: Language = 'vi';
    capServiceA.updateSettings({ language: nextLang });
    await capServiceA.flush();

    const capServiceB = createStorageService(capAdapter);
    await capServiceB.load();
    expect(capServiceB.getSettings().language).toBe('vi');
  });
});
