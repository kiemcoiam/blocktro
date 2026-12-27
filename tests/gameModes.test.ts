import { describe, expect, it } from 'vitest';
import {
  dailyDateKeyToSeed,
  formatDailyDateKey,
  formatDailyDisplayDate,
  getDailyChallengeInfo,
} from '../src/core/gameModes';
import { getPieceById } from '../src/core/pieces';
import { RunController } from '../src/core/runController';
import {
  BLOCKTRO_STORAGE_KEY,
  MAX_STORED_DAILY_DAYS,
  createMemoryStorageAdapter,
  createStorageService,
  parsePersistedState,
} from '../src/platform/storage';
import { createDomainEventBus } from '../src/shared/eventBus';
import { formatPauseMeta, formatSeedMeta, getGameModeHint, getGameModeLabel, getUiStrings } from '../src/shared/i18n';
import { THEME_IDS, getThemeDefinition, resolveThemeForStage } from '../src/themes/themeRegistry';
import { buildHudViewModel, buildStageIntroModel } from '../src/ui/hudModel';
import {
  buildTitlePayload,
  finalizeRunOver,
  getActiveModeBaseline,
  recordStageClearIfApplicable,
} from '../src/ui/modeSessionHelper';

describe('M4.7: Classic Endless, Daily Challenge & Theme Selector', () => {
  it('Classic Endless plays without stage goals, timer, relics, or stage clear, and fails only on deadlock', () => {
    const bus = createDomainEventBus();
    let stageClearedEmitted = false;
    bus.on('STAGE_CLEARED', () => { stageClearedEmitted = true; });

    const run = new RunController({ seed: 777123, gameMode: 'CLASSIC', difficulty: 'HARD', eventBus: bus });
    const init = run.getState();
    expect(init.gameMode).toBe('CLASSIC');
    expect(init.difficulty).toBe('NORMAL');
    expect(init.dailyDateKey).toBeNull();
    expect(init.occupiedCells).toBe(0);
    expect(init.coreCount).toBe(0);
    expect(init.objective.config.timeLimitSeconds).toBeNull();
    expect(init.objective.config.moveLimit).toBeNull();
    expect(run.tickTimer(120)).toBe(false);
    expect(run.advanceToNextStage({ allowFromAnyPhase: true })).toBe(false);
    expect(run.debugWinStage()).toBe(false);

    // Play 15 deterministic valid moves; ensure we never leave PLAYING unless deadlocked
    let placedMoves = 0;
    for (let step = 0; step < 15 && run.getPhase() === 'PLAYING'; step += 1) {
      const board = run.getBoard();
      let moved = false;
      for (let slot = 0; slot < 3 && !moved; slot += 1) {
        const piece = run.getTraySlot(slot);
        if (!piece) continue;
        const def = getPieceById(piece.defId);
        for (let r = 0; r < 8 && !moved; r += 1) {
          for (let c = 0; c < 8 && !moved; c += 1) {
            if (board.canPlacePiece(def, r, c)) {
              const res = run.placePiece(slot, r, c);
              expect(res.ok).toBe(true);
              placedMoves += 1;
              moved = true;
            }
          }
        }
      }
      if (!moved) break;
    }

    expect(placedMoves).toBeGreaterThanOrEqual(6);
    expect(stageClearedEmitted).toBe(false);
    expect(run.getState().objective.completed).toBe(false);
    expect(run.getState().runScore).toBeGreaterThan(0);

    // Snapshot round-trip preserves Classic mode & stats
    const snap = run.exportSnapshot();
    const restored = new RunController({ seed: 1 });
    restored.importSnapshot(snap);
    expect(restored.getState().gameMode).toBe('CLASSIC');
    expect(restored.getState().runScore).toBe(run.getState().runScore);
    expect(restored.getState().objective.linesClearedTotal).toBe(run.getState().objective.linesClearedTotal);

    // Triggering fail marks NO_VALID_MOVES
    expect(run.debugTriggerFail('NO_VALID_MOVES')).toBe(true);
    expect(run.getPhase()).toBe('RUN_OVER');
    expect(run.getState().failReason).toBe('NO_VALID_MOVES');
  });

  it('Daily Challenge generates deterministic YYYYMMDD shared seed and identical board/trays across runs', () => {
    const fixedDate = new Date(2026, 11, 27, 14, 30, 0);
    const info = getDailyChallengeInfo(fixedDate);
    expect(formatDailyDateKey(fixedDate)).toBe('20261227');
    expect(formatDailyDisplayDate(info.dateKey)).toBe('2026-12-27');
    expect(info.seed).toBe(20261227);
    expect(dailyDateKeyToSeed('20261227')).toBe(20261227);

    const runA = new RunController({ seed: 999, gameMode: 'DAILY', dailyDateKey: info.dateKey, difficulty: 'HARD' });
    const runB = new RunController({ seed: 123, gameMode: 'DAILY', dailyDateKey: info.dateKey, difficulty: 'NORMAL' });

    expect(runA.getState().seed).toBe(20261227);
    expect(runB.getState().seed).toBe(20261227);
    expect(runA.getState().difficulty).toBe('NORMAL');
    expect(runA.getState().dailyDateKey).toBe('20261227');
    expect(runA.getState().objective.config).toEqual(runB.getState().objective.config);
    expect(runA.getState().tray).toEqual(runB.getState().tray);
    expect(runA.getBoard().toArray()).toEqual(runB.getBoard().toArray());
  });

  it('Storage locks Daily first official attempt, tracks daily replays, isolates Classic, and preserves legacy saves', async () => {
    const legacyJson = JSON.stringify({
      version: 1,
      bestScore: 4200,
      bestStage: 4,
      settings: { crtEnabled: false, language: 'vi', themeMode: 'light' },
    });
    const parsedLegacy = parsePersistedState(legacyJson);
    expect(parsedLegacy.records.NORMAL.bestScore).toBe(4200);
    expect(parsedLegacy.classicRecord).toEqual({ bestScore: 0, bestLines: 0, bestCombo: 0 });
    expect(parsedLegacy.dailyRecords).toEqual({});
    expect(parsedLegacy.settings.gameMode).toBe('ROGUELITE');
    expect(parsedLegacy.settings.themePreference).toBe('AUTO');
    expect(parsedLegacy.settings.language).toBe('vi');

    const adapter = createMemoryStorageAdapter({ [BLOCKTRO_STORAGE_KEY]: legacyJson });
    const storage = createStorageService(adapter);
    await storage.load();

    // Classic record stays isolated from NORMAL/HARD
    const c1 = storage.recordClassicRun(3100, 18, 4);
    expect(c1.isNewBestScore).toBe(true);
    expect(storage.getClassicRecord()).toEqual({ bestScore: 3100, bestLines: 18, bestCombo: 4 });
    expect(storage.getBestScore('NORMAL')).toBe(4200);

    // Daily Challenge: 1st run locks official score, 2nd higher run updates bestScore but keeps officialScore immutable
    const d1 = storage.recordDailyRun('20261227', 2400, 3);
    expect(d1.isOfficialRun).toBe(true);
    expect(d1.record.officialScore).toBe(2400);
    expect(d1.record.officialStage).toBe(3);
    expect(d1.record.bestScore).toBe(2400);
    expect(d1.record.attempts).toBe(1);

    const d2 = storage.recordDailyRun('20261227', 5800, 5);
    expect(d2.isOfficialRun).toBe(false);
    expect(d2.isNewBestScore).toBe(true);
    expect(d2.record.officialScore).toBe(2400);
    expect(d2.record.officialStage).toBe(3);
    expect(d2.record.bestScore).toBe(5800);
    expect(d2.record.bestStage).toBe(5);
    expect(d2.record.attempts).toBe(2);

    // Different day is isolated & pruning caps at MAX_STORED_DAILY_DAYS
    for (let day = 1; day <= MAX_STORED_DAILY_DAYS + 5; day += 1) {
      const m = day <= 28 ? '01' : '02';
      const d = String(day <= 28 ? day : day - 28).padStart(2, '0');
      storage.recordDailyRun(`2026${m}${d}`, 100 * day, 1);
    }
    expect(Object.keys(storage.getState().dailyRecords).length).toBe(MAX_STORED_DAILY_DAYS);

    // Persist & reload verifies themePreference + gameMode + records
    storage.updateSettings({ gameMode: 'DAILY', themePreference: 'ABYSSAL_SEA' });
    await storage.flush();

    const reloaded = createStorageService(adapter);
    await reloaded.load();
    expect(reloaded.getSettings().gameMode).toBe('DAILY');
    expect(reloaded.getSettings().themePreference).toBe('ABYSSAL_SEA');
    expect(reloaded.getClassicRecord().bestScore).toBe(3100);
    expect(reloaded.getDailyRecord('20261227')?.officialScore).toBe(2400);
    expect(reloaded.getDailyRecord('20261227')?.bestScore).toBe(5800);
  });

  it('Daily official run does not lock prematurely on STAGE_CLEARED and finalizes on RUN_OVER', () => {
    const storage = createStorageService(createMemoryStorageAdapter());
    const run = new RunController({ seed: 20261227, gameMode: 'DAILY', dailyDateKey: '20261227' });

    run.debugWinStage();
    expect(run.getPhase()).toBe('STAGE_CLEARED');
    recordStageClearIfApplicable(storage, run.getState());
    expect(storage.getDailyRecord('20261227')).toBeNull();

    run.advanceToNextStage();
    run.debugTriggerFail('NO_VALID_MOVES');
    const baseline = getActiveModeBaseline(storage, 'DAILY', 'NORMAL', '20261227');
    const over = finalizeRunOver(storage, run.getState(), baseline.bestScore, baseline.bestStage, 'vi');
    expect(over.gameMode).toBe('DAILY');
    expect(over.isDailyOfficialRun).toBe(true);
    expect(over.stageReached).toBe(2);
    expect(storage.getDailyRecord('20261227')?.officialStage).toBe(2);

    // Title payload reflects recorded Daily official score
    const payload = buildTitlePayload(storage, 'DAILY', 'NORMAL', new Date(2026, 11, 27));
    expect(payload.dailyRecord?.officialStage).toBe(2);
    expect(payload.dailyInfo?.seed).toBe(20261227);
  });

  it('Theme Selector supports AUTO stage rotation and pinning any of the 5 CRT themes', () => {
    // AUTO rotates across stages without repeating previous stage
    let prev = resolveThemeForStage('AUTO', 1, 20261227, null);
    const visited = new Set([prev]);
    for (let stage = 2; stage <= 10; stage += 1) {
      const next = resolveThemeForStage('AUTO', stage, 20261227, prev);
      expect(next).not.toBe(prev);
      visited.add(next);
      prev = next;
    }
    expect(visited.size).toBe(THEME_IDS.length);

    // Pinned theme stays locked across all stages
    for (const pinned of THEME_IDS) {
      for (let stage = 1; stage <= 6; stage += 1) {
        expect(resolveThemeForStage(pinned, stage, 20261227, 'DEEP_SPACE')).toBe(pinned);
      }
    }
  });

  it('Bilingual EN/VI HUD, Stage Intro & Meta labels work cleanly for CLASSIC and DAILY', () => {
    const classicRun = new RunController({ seed: 55, gameMode: 'CLASSIC' });
    const classicHudEn = buildHudViewModel({
      state: classicRun.getState(), bestScore: 900, bestBeforeRun: 900,
      bombArmed: false, audioMuted: false, debugEnabled: false, language: 'en',
    });
    const classicHudVi = buildHudViewModel({
      state: classicRun.getState(), bestScore: 900, bestBeforeRun: 900,
      bombArmed: false, audioMuted: false, debugEnabled: false, language: 'vi',
    });
    expect(classicHudEn.stageLabel).toBe('CLASSIC');
    expect(classicHudEn.objectiveText).toContain('CLASSIC ENDLESS');
    expect(classicHudEn.timerRatio).toBeNull();
    expect(classicHudVi.stageLabel).toBe('CỔ ĐIỂN');
    expect(classicHudVi.objectiveText).toContain('CỔ ĐIỂN VÔ TẬN');

    const dailyRun = new RunController({ seed: 20261227, gameMode: 'DAILY', dailyDateKey: '20261227' });
    const dailyHudVi = buildHudViewModel({
      state: dailyRun.getState(), bestScore: 0, bestBeforeRun: 0,
      bombArmed: false, audioMuted: false, debugEnabled: false, language: 'vi',
    });
    expect(dailyHudVi.stageLabel).toBe('NGÀY M1');

    const dailyIntro = buildStageIntroModel(
      dailyRun.getState(),
      getThemeDefinition('SOLAR_DESERT', 'dark'),
      'en',
      { dailyOfficialDone: false },
    );
    expect(dailyIntro.stageLabel).toContain('DAILY');
    expect(dailyIntro.boardNotices.some((n) => n.includes('2026-12-27') && n.includes('OFFICIAL'))).toBe(true);

    for (const lang of ['en', 'vi'] as const) {
      expect(getUiStrings(lang).settingThemeSelect.length).toBeGreaterThan(0);
      expect(getUiStrings(lang).themeAuto.length).toBeGreaterThan(0);
      expect(getGameModeLabel('CLASSIC', lang).length).toBeGreaterThan(0);
      expect(getGameModeHint('DAILY', lang).length).toBeGreaterThan(0);
      expect(formatPauseMeta(1, 500, 20261227, lang, 'NORMAL', 'DAILY')).toContain('20261227');
      expect(formatSeedMeta(55, lang, 'NORMAL', 'CLASSIC')).toContain('55');
    }
  });
});
