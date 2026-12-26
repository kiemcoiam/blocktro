import { describe, expect, it } from 'vitest';
import { SynthEngine } from '../src/audio/synthEngine';
import { ALL_VOICE_KEYS, VoiceAnnouncer } from '../src/audio/voiceAnnouncer';
import {
  getInitialObstacleCount,
  getStageIntensityBonusMultiplier,
  rollStageIntensity,
} from '../src/core/difficulty';
import { createObjectiveConfig } from '../src/core/objectiveCatalog';
import { createRng } from '../src/core/rng';
import { RunController } from '../src/core/runController';
import { createMemoryStorageAdapter, createStorageService, parsePersistedState } from '../src/platform/storage';
import { computePortraitLayout } from '../src/render/layout';
import {
  ScoreFlySimulation,
  classifyScoreTier,
  evaluateSmartMovePraise,
} from '../src/render/scoreFxModel';
import { StageClearSequence } from '../src/render/stageClearSequence';
import { createDomainEventBus } from '../src/shared/eventBus';
import { formatBestLabel, getStageIntensityLabel } from '../src/shared/i18n';
import type { DomainEventMap, StageIntensity } from '../src/shared/types';
import { buildHudViewModel, buildStageIntroModel } from '../src/ui/hudModel';

function makeScoreEvent(
  overrides: Partial<DomainEventMap['SCORE_GAINED']> = {},
): DomainEventMap['SCORE_GAINED'] {
  return {
    points: 40,
    placementPoints: 40,
    lineClearPoints: 0,
    comboCount: 0,
    linesCleared: 0,
    clearedRowsCount: 0,
    clearedColsCount: 0,
    isAllClear: false,
    clearedGoldCount: 0,
    source: 'PLACE',
    originCells: [{ row: 3, col: 3 }],
    newRunScore: 40,
    ...overrides,
  };
}

describe('feat/ui-polish — Randomized Stage Intensity, Score FX, Flying Orbs & AI Voice Praise', () => {
  it('keeps early stages gentle and rolls deterministic varied StageIntensity on Stage 3+', () => {
    const rngA = createRng(2026);
    const rngB = createRng(2026);
    expect(rollStageIntensity(1, 'NORMAL', rngA)).toBe('CHILL');
    expect(rollStageIntensity(1, 'NORMAL', rngB)).toBe('CHILL');

    const seqA: StageIntensity[] = [];
    const seqB: StageIntensity[] = [];
    for (let stage = 3; stage <= 30; stage += 1) {
      seqA.push(rollStageIntensity(stage, 'NORMAL', rngA));
      seqB.push(rollStageIntensity(stage, 'NORMAL', rngB));
    }
    expect(seqA).toEqual(seqB);
    expect(new Set(seqA).size).toBe(3); // CHILL, STANDARD, and SPICY all appear

    const chillScore = createObjectiveConfig('SCORE_TARGET', 5, undefined, 'NORMAL', 'CHILL');
    const spicyScore = createObjectiveConfig('SCORE_TARGET', 5, undefined, 'NORMAL', 'SPICY');
    expect(spicyScore.target).toBeGreaterThan(chillScore.target);
    expect(getStageIntensityBonusMultiplier('SPICY')).toBeGreaterThan(getStageIntensityBonusMultiplier('CHILL'));
    expect(getInitialObstacleCount(1, 'NORMAL', 'SCORE_TARGET', 'CHILL')).toBe(0);
    expect(getInitialObstacleCount(5, 'NORMAL', 'SCORE_TARGET', 'SPICY')).toBeGreaterThan(
      getInitialObstacleCount(5, 'NORMAL', 'SCORE_TARGET', 'CHILL'),
    );
  });

  it('emits SCORE_GAINED on piece placement and stage objective clear, pumping runScore', () => {
    const bus = createDomainEventBus();
    const events: DomainEventMap['SCORE_GAINED'][] = [];
    bus.on('SCORE_GAINED', (e) => events.push(e));

    const ctrl = new RunController({ seed: 77, eventBus: bus });
    const placed = ctrl.placePiece(0, 0, 0);
    expect(placed.ok).toBe(true);
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events[0]!.source === 'PLACE' || events[0]!.source === 'CLEAR').toBe(true);
    expect(events[0]!.points).toBeGreaterThan(0);

    expect(ctrl.debugWinStage()).toBe(true);
    const bonusEvent = events.find((e) => e.source === 'STAGE_BONUS');
    expect(bonusEvent).toBeDefined();
    expect(bonusEvent!.points).toBe(ctrl.getState().lastStageBonus);
    expect(bonusEvent!.newRunScore).toBe(ctrl.getState().runScore);
  });

  it('classifies 5 escalating score tiers and praises smart moves bilingually (EN / VI)', () => {
    expect(classifyScoreTier(makeScoreEvent({ points: 30, source: 'PLACE' }))).toBe(1);
    expect(evaluateSmartMovePraise(makeScoreEvent({ points: 30, source: 'PLACE' }), 'en')).toBeNull();

    expect(classifyScoreTier(makeScoreEvent({ points: 130, linesCleared: 1, clearedRowsCount: 1, source: 'CLEAR' }))).toBe(2);

    const doubleEv = makeScoreEvent({ points: 360, linesCleared: 2, clearedRowsCount: 2, source: 'CLEAR' });
    expect(classifyScoreTier(doubleEv)).toBe(3);
    expect(evaluateSmartMovePraise(doubleEv, 'en')?.key).toBe('nice');
    expect(evaluateSmartMovePraise(doubleEv, 'vi')?.text).toBe('TUYỆT VỜI!');

    const crossEv = makeScoreEvent({ points: 420, linesCleared: 2, clearedRowsCount: 1, clearedColsCount: 1, source: 'CLEAR' });
    expect(classifyScoreTier(crossEv)).toBe(4);
    expect(evaluateSmartMovePraise(crossEv, 'en')?.key).toBe('brilliant');
    expect(evaluateSmartMovePraise(crossEv, 'vi')?.text).toBe('NƯỚC ĐI THÔNG MINH!');

    const allClearEv = makeScoreEvent({ points: 1600, linesCleared: 2, isAllClear: true, source: 'CLEAR' });
    expect(classifyScoreTier(allClearEv)).toBe(5);
    expect(evaluateSmartMovePraise(allClearEv, 'en')?.key).toBe('perfection');
    expect(evaluateSmartMovePraise(allClearEv, 'vi')?.text).toBe('HOÀN HẢO!');

    const stageEv = makeScoreEvent({ points: 500, source: 'STAGE_BONUS', originCells: [] });
    expect(classifyScoreTier(stageEv)).toBe(5);
    expect(evaluateSmartMovePraise(stageEv, 'en')?.key).toBe('stage_clear');
  });

  it('simulates Zero-GC curved flying score orbs landing at HUD Total Score with exact point sum', () => {
    const layout = computePortraitLayout({ width: 393, height: 852 }, { top: 59, right: 0, bottom: 34, left: 0 });
    const fly = new ScoreFlySimulation();
    fly.applyLayout(layout);
    fly.setTarget(210, 82);

    const tier = fly.launch(
      makeScoreEvent({
        points: 777,
        linesCleared: 3,
        clearedRowsCount: 2,
        clearedColsCount: 1,
        source: 'CLEAR',
        originCells: [{ row: 2, col: 2 }, { row: 5, col: 5 }],
      }),
    );
    expect(tier).toBe(4);
    expect(fly.getActiveCount()).toBe(12);

    let landedSum = 0;
    let landedCount = 0;
    let lastX = 0;
    let lastY = 0;
    for (let i = 0; i < 120; i += 1) {
      fly.update(1 / 60, (pts, _t, x, y) => {
        landedSum += pts;
        landedCount += 1;
        lastX = x;
        lastY = y;
      });
    }
    expect(fly.getActiveCount()).toBe(0);
    expect(landedCount).toBe(12);
    expect(landedSum).toBe(777);
    expect(lastX).toBe(210);
    expect(lastY).toBe(82);
  });

  it('gates VoiceAnnouncer with cooldown + higher-priority override and persists voiceMuted safely', async () => {
    expect(ALL_VOICE_KEYS).toHaveLength(8);
    let now = 5000;
    const engine = new SynthEngine({ contextFactory: () => null, autoBindLifecycle: false });
    const announcer = new VoiceAnnouncer({ engine, language: 'vi', muted: false, nowFn: () => now });

    const nicePraise = evaluateSmartMovePraise(makeScoreEvent({ linesCleared: 2, clearedRowsCount: 2, source: 'CLEAR', points: 350 }), 'vi')!;
    const comboPraise = evaluateSmartMovePraise(makeScoreEvent({ linesCleared: 1, comboCount: 2, source: 'CLEAR', points: 240 }), 'vi')!;
    const perfectPraise = evaluateSmartMovePraise(makeScoreEvent({ linesCleared: 2, isAllClear: true, source: 'CLEAR', points: 1500 }), 'vi')!;

    expect(announcer.announcePraise(nicePraise)).toBe(true);
    // Strict non-overlapping anti-spam: no consecutive praises within 4.5s (even epic perfection won't double-speak!)
    now += 1800;
    expect(announcer.announcePraise(comboPraise)).toBe(false);
    expect(announcer.announcePraise(perfectPraise)).toBe(false);
    // Stage clear can announce cleanly after 1.6s when not speaking
    expect(announcer.announceStageClear()).toBe(true);
    // After 4.6s quiet gap, normal praise is allowed again
    now += 4600;
    expect(announcer.announcePraise(comboPraise)).toBe(true);
    // Muted blocks announcements
    announcer.setMuted(true);
    now += 5000;
    expect(announcer.announcePraise(perfectPraise)).toBe(false);
    announcer.destroy();

    // 3-Beat Stage Clear Choreography waits for Combo FX (0.72s) then Stage Bonus (1.68s) before opening Buff Picker
    const seq = new StageClearSequence();
    let celebrated = 0;
    let openedPicker = 0;
    const cbs = { onCelebrate: () => { celebrated += 1; }, onOpenPicker: () => { openedPicker += 1; } };
    seq.captureStageCleared({ stageNumber: 1, stageScore: 650, stageBonus: 250, runScore: 900 });
    seq.captureStageBonus(makeScoreEvent({ points: 250, source: 'STAGE_BONUS', originCells: [] }));
    seq.begin(true);
    seq.update(0.5, cbs);
    expect(celebrated).toBe(0);
    expect(openedPicker).toBe(0);
    seq.update(0.3, cbs); // 0.8s -> Beat 2 Stage Clear celebration fires, picker still waits
    expect(celebrated).toBe(1);
    expect(openedPicker).toBe(0);
    seq.update(1.0, cbs); // 1.8s -> Beat 3 opens Reward Picker cleanly
    expect(openedPicker).toBe(1);
    expect(seq.isActive()).toBe(false);

    // Backward-compatible storage check for voiceMuted
    const legacy = parsePersistedState(JSON.stringify({ version: 1, bestScore: 500, settings: { crtEnabled: true, sfxMuted: false, bgmMuted: false } }));
    expect(legacy.settings.voiceMuted).toBe(false);

    const adapter = createMemoryStorageAdapter();
    const storage = createStorageService(adapter);
    storage.updateSettings({ voiceMuted: true });
    await storage.flush();
    const reloaded = createStorageService(adapter);
    await reloaded.load();
    expect(reloaded.getSettings().voiceMuted).toBe(true);

    // HUD & Stage Intro bilingual labels
    const ctrl = new RunController({ seed: 55 });
    const introVi = buildStageIntroModel(ctrl.getState(), undefined, 'vi');
    expect(introVi.stageIntensity).toBe('CHILL');
    expect(introVi.stageIntensityLabel).toBe(getStageIntensityLabel('CHILL', 'vi'));
    const hudVi = buildHudViewModel({
      state: ctrl.getState(), bestScore: 1250, bestBeforeRun: 1250,
      bombArmed: false, audioMuted: false, debugEnabled: false, language: 'vi',
    });
    expect(hudVi.bestLabel).toBe(formatBestLabel(1250, 'vi'));
  });
});
