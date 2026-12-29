import { Application, Container, type Ticker } from 'pixi.js';
import { BgmController } from '../audio/bgm'; import { SfxController } from '../audio/sfx'; import { SynthEngine } from '../audio/synthEngine'; import { VoiceAnnouncer } from '../audio/voiceAnnouncer';
import { getRewardCardMeta } from '../core/buffs'; import { getDailyChallengeInfo } from '../core/gameModes'; import { getPieceById } from '../core/pieces'; import { RunController } from '../core/runController';
import type { DebugBridgeHandle } from '../debug/debugBridge';
import { createHapticsController } from '../platform/haptics'; import { createNativeShell } from '../platform/nativeBootstrap'; import { createStorageService, type AppSettings } from '../platform/storage';
import { createDomainEventBus } from '../shared/eventBus'; import { formatBombBlastHint, formatHazardDropHint, formatRewardAcquiredHint, getUiStrings, type Language } from '../shared/i18n';
import { resolveLeaderboardBoard } from '../shared/leaderboardTypes'; import { TRAY_SIZE, type DifficultyMode, type GameMode, type ThemeId, type ThemePreference } from '../shared/types';
import { DEFAULT_THEME_ID, getNextThemeId, getThemeDefinition, resolveThemeForStage, syncDomThemeMode, toCssHex, type ThemeDefinition, type ThemeMode } from '../themes/themeRegistry';
import { createTileAtlasCache } from '../themes/tileTextures'; import { createBuffPickerOverlay } from '../ui/buffPickerOverlay';
import { buildHudViewModel, buildStageIntroModel, canInteractWithBoard, formatMoveHint, resolveRunSeed, shouldTickStageTimer, type HudTone, type UiScreen } from '../ui/hudModel';
import { HudView, hudToneToColor } from '../ui/hudView'; import { createIapSession } from '../ui/iapSessionHelper'; import { boardToModeDifficulty, createLeaderboardSession } from '../ui/leaderboardSessionHelper'; import { createLeaderboardView } from '../ui/leaderboardView';
import { buildTitlePayload, finalizeRunOver, getActiveModeBaseline, recordStageClearIfApplicable } from '../ui/modeSessionHelper'; import { createGameOverlays } from '../ui/overlays';
import { buildRelicTooltipModel } from '../ui/relicTooltipModel'; import { RelicTooltipView } from '../ui/relicTooltipView';
import { BackgroundView } from './backgroundView'; import { BoardView } from './boardView'; import { BombController } from './bombController';
import { HitStopController } from './brickPhysics'; import { createCrtFilterController } from './crtFilter'; import { DragController, type DragHost } from './dragController';
import { FxPool } from './fxPool'; import { clampResolution, computePortraitLayout, type PortraitLayout, type SafeAreaInsets, type SkillBarMode } from './layout';
import { SkillBarView } from './skillBarView'; import { StageClearSequence } from './stageClearSequence'; import { TrayView } from './trayView';

const INITIAL_SEED = 20261225;
const DEBUG_ENABLED = import.meta.env.VITE_ENABLE_DEBUG !== 'false' && import.meta.env.VITE_ENABLE_DEBUG !== '0' && (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEBUG === 'true' || import.meta.env.VITE_ENABLE_DEBUG === '1');
const createSafeAreaProbe = (): HTMLDivElement => { const p = document.createElement('div'); p.setAttribute('aria-hidden', 'true'); p.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);'; document.body.appendChild(p); return p; };
const readSafeAreaInsets = (p: HTMLDivElement): SafeAreaInsets => { const s = window.getComputedStyle(p); return { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 }; };
const isEditableTarget = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const timerBucket = (s: number): number => (s < 10 ? Math.floor(s * 10) : Math.ceil(s));

export async function mountApp(container: HTMLElement): Promise<() => void> {
  const cappedResolution = clampResolution(window.devicePixelRatio || 1);
  const storage = createStorageService(); await storage.load(); const initCfg = storage.getSettings();
  let activeThemePref: ThemePreference = initCfg.themePreference; let activeThemeId: ThemeId = activeThemePref === 'AUTO' ? DEFAULT_THEME_ID : activeThemePref;
  let activeThemeMode: ThemeMode = initCfg.themeMode; let activeTheme: ThemeDefinition = getThemeDefinition(activeThemeId, activeThemeMode);
  const app = new Application(); await app.init({ antialias: true, backgroundColor: activeTheme.ui.appBg, resolution: cappedResolution, autoDensity: true, resizeTo: container, powerPreference: 'high-performance' });
  const debugBridgeMod = DEBUG_ENABLED ? await import('../debug/debugBridge') : null; container.replaceChildren(app.canvas);

  const safeProbe = createSafeAreaProbe(); const atlasCache = createTileAtlasCache(app.renderer, { resolution: cappedResolution });
  const initialAtlas = atlasCache.getAtlas(activeThemeId, activeThemeMode); const backgroundView = new BackgroundView(app.renderer, activeTheme, cappedResolution);
  const eventBus = createDomainEventBus(); const runController = new RunController({ seed: INITIAL_SEED, eventBus });
  const boardView = new BoardView(initialAtlas, eventBus); const trayView = new TrayView(initialAtlas);
  const hitStop = new HitStopController(); const unbindHitStop = hitStop.bindEvents(eventBus);
  const synthEngine = new SynthEngine({ sfxMuted: initCfg.sfxMuted, bgmMuted: initCfg.bgmMuted });
  const sfx = new SfxController(synthEngine, activeThemeId); const unbindSfx = sfx.bindEvents(eventBus, true); const bgm = new BgmController(synthEngine, activeThemeId);
  const voiceAnnouncer = new VoiceAnnouncer({ engine: synthEngine, language: initCfg.language, muted: initCfg.voiceMuted, deferStageClearVoice: true }); const unbindVoice = voiceAnnouncer.bindEvents(eventBus);
  const haptics = createHapticsController(); const unbindHaptics = haptics.bindEvents(eventBus); const stageClearSeq = new StageClearSequence();
  const nativeShell = createNativeShell({ onBackground: () => { synthEngine.setDucked(true); if (screen === 'PLAYING' && !stageIntroActive && runController.getPhase() === 'PLAYING') openPauseModal(false); }, onForeground: () => synthEngine.setDucked(screen !== 'PLAYING') });
  const lbSession = createLeaderboardSession(storage, nativeShell.gameCenter);
  const iapSession = createIapSession(storage, { onEntitlementChanged: (u) => overlays.setFullUnlocked(u), onSettingsRestoreStatus: (t, ok) => overlays.setSettingsIapStatus(t, ok) });

  let debugBridge: DebugBridgeHandle | null = null; let screen: UiScreen = 'TITLE'; let pauseFromTitle = false; let stageIntroActive = false;
  let activeLang: Language = initCfg.language; let activeGameMode: GameMode = lbSession.initialChallenge?.gameMode ?? initCfg.gameMode;
  let activeDifficulty: DifficultyMode = lbSession.initialChallenge?.difficulty ?? initCfg.difficulty; let pendingTitleSeed: string | undefined = lbSession.initialChallenge?.seed;
  const initBase = getActiveModeBaseline(storage, activeGameMode, activeDifficulty); let bestBeforeRun = initBase.bestScore; let bestStageBeforeRun = initBase.bestStage; let autoSeedCounter = 0;
  let lastStageBoardStats = { obstacleCount: 0, goldCount: 0 }; let lastStageThemeKey = `${runController.getState().seed}:${runController.getState().stageNumber}`; let activeSkillBarMode: SkillBarMode = 'none';
  const nextAutoSeed = (): number => (((Date.now() & 0x7fffffff) ^ Math.imul(++autoSeedCounter, 2654435761)) >>> 0) || 1;
  const colorToTone = (c?: number): HudTone | undefined =>
    c === undefined ? undefined : c === activeTheme.ui.accentGold ? 'gold' : c === activeTheme.ui.accentSecondary ? 'magenta' : c === activeTheme.ui.textMuted ? 'muted' : 'cyan';

  const root = new Container({ label: 'RootStage' }); const crtController = createCrtFilterController(root, initCfg.crtEnabled, undefined, activeThemeMode);
  const fxPool = new FxPool({
    renderer: app.renderer, eventBus, theme: activeTheme, language: activeLang, shakeTarget: root, resolution: cappedResolution,
    getCellValue: (row, col) => boardView.getRenderedCell(row, col), onChromaticFlash: (amp) => crtController.triggerFlash(amp),
    onScoreOrbLand: (pts, tier) => { hudView.absorbScorePulse(pts, tier); sfx.playScoreTick(tier); }, deferStageClearFx: true,
  });
  const relicTooltip = new RelicTooltipView({ onDismiss: () => skillBarView.setSelectedBuffId(null) });
  const cancelInteractions = (): void => { dragController.cancelActiveDrag(); bombController.setArmed(false); relicTooltip.hide(); };
  const canDragPlay = (): boolean => runController.getPhase() === 'PLAYING' && canInteractWithBoard(screen, stageIntroActive, bombController.isArmed());
  const showStageIntro = (): void => {
    const st = runController.getState(); const dailyRec = st.dailyDateKey ? storage.getDailyRecord(st.dailyDateKey) : null; stageIntroActive = true;
    overlays.showStageIntro(buildStageIntroModel(st, activeTheme, activeLang, { ...lastStageBoardStats, dailyOfficialDone: dailyRec?.officialScore !== null && dailyRec !== null }));
  };
  const closeTransient = (): void => { stageClearSeq.reset(); cancelInteractions(); overlays.dismissStageIntro(); stageIntroActive = false; };
  const applyTheme = (themeId: ThemeId, animateTransition = true): void => {
    activeThemeId = themeId; activeTheme = getThemeDefinition(themeId, activeThemeMode);
    app.renderer.background.color = activeTheme.ui.appBg; const bgHex = toCssHex(activeTheme.ui.appBg); syncDomThemeMode(activeThemeMode, bgHex); nativeShell.syncThemeMode(activeThemeMode, bgHex);
    const atlas = atlasCache.getAtlas(themeId, activeThemeMode);
    backgroundView.setTheme(activeTheme, animateTransition); boardView.setTextures(atlas); fxPool.setTheme(activeTheme); trayView.setTextures(atlas); dragController.setTextures(atlas);
    hudView.setTheme(activeTheme); skillBarView.setTheme(activeTheme.ui, activeThemeMode); relicTooltip.setTheme(activeTheme.ui, activeThemeMode); sfx.setTheme(themeId); bgm.setTheme(themeId);
  };
  const applyThemeMode = (mode: ThemeMode): void => { activeThemeMode = mode; crtController.setThemeMode(mode); applyTheme(activeThemeId, false); syncHud(); };
  const applyThemePreference = (pref: ThemePreference): void => { activeThemePref = pref; const st = runController.getState(); lastStageThemeKey = `${st.seed}:${st.stageNumber}`; applyTheme(resolveThemeForStage(activeThemePref, st.stageNumber, st.seed, null), true); syncHud(); };
  const syncThemeForCurrentStage = (animateTransition = true): void => {
    const st = runController.getState(); const key = `${st.seed}:${st.stageNumber}`; if (key === lastStageThemeKey) return;
    lastStageThemeKey = key; applyTheme(resolveThemeForStage(activeThemePref, st.stageNumber, st.seed, st.stageNumber > 1 ? activeThemeId : null), animateTransition);
  };
  const syncPlayability = (): void => {
    const board = runController.getBoard(); const playable = screen === 'PLAYING' && runController.getPhase() === 'PLAYING';
    for (let i = 0; i < TRAY_SIZE; i += 1) { const p = runController.getTraySlot(i); if (p) trayView.setSlotPlayable(i, playable && board.canFitPiece(getPieceById(p.defId))); }
  };
  const syncHud = (hintOverride?: string, hintColor?: number, deferScoreRoll = false): void => {
    const state = runController.getState(); const settings = storage.getSettings(); synthEngine.setDucked(screen !== 'PLAYING');
    const baseline = getActiveModeBaseline(storage, state.gameMode, state.difficulty, state.dailyDateKey);
    const model = buildHudViewModel({
      state, bestScore: baseline.bestScore, bestBeforeRun, bombArmed: bombController.isArmed(),
      audioMuted: settings.sfxMuted && settings.bgmMuted, debugEnabled: DEBUG_ENABLED, language: activeLang, hintOverride, hintToneOverride: colorToTone(hintColor),
    });
    skillBarView.sync(state.buffs, state.phase, bombController.isArmed(), model.needsRescue);
    const nextBarMode: SkillBarMode = skillBarView.hasAnySkillButton() ? 'buttons' : (skillBarView.hasAnyBadge() || model.needsRescue) ? 'hint' : 'none';
    if (nextBarMode !== activeSkillBarMode) { activeSkillBarMode = nextBarMode; handleResize(); }
    hudView.sync(model, skillBarView.hasAnyBadge(), deferScoreRoll);
    const showHint = bombController.isArmed() || model.needsRescue || (skillBarView.hasAnyBadge() && (Boolean(hintOverride) || !skillBarView.hasAnySkillButton()));
    skillBarView.syncHint(model.hintText, hintColor ?? hudToneToColor(model.hintTone, activeTheme.ui), showHint);
  };
  const applySettings = (patch: Partial<AppSettings>, refreshHud = true): AppSettings => {
    const u = storage.updateSettings(patch); crtController.setEnabled(u.crtEnabled); synthEngine.setSfxMuted(u.sfxMuted); synthEngine.setBgmMuted(u.bgmMuted); voiceAnnouncer.setMuted(u.voiceMuted);
    overlays.updatePauseSettings(u); if (refreshHud) syncHud(); debugBridge?.overlay.refreshNow(); return u;
  };
  const applyLanguage = (lang: Language): void => {
    activeLang = lang; document.documentElement.lang = lang; relicTooltip.hide(); iapSession.setLanguage(lang);
    overlays.setLanguage(lang); leaderboardView.setLanguage(lang); buffPicker.setLanguage(lang); skillBarView.setLanguage(lang); fxPool.setLanguage(lang); voiceAnnouncer.setLanguage(lang); syncHud();
  };
  const openTitleScreen = (): void => {
    closeTransient(); buffPicker.hide(); leaderboardView.hide(); screen = 'TITLE'; pauseFromTitle = false;
    const payload = buildTitlePayload(storage, activeGameMode, activeDifficulty);
    overlays.showTitle(pendingTitleSeed ? { ...payload, seedValue: pendingTitleSeed } : payload); pendingTitleSeed = undefined; syncPlayability(); syncHud();
  };
  const openPauseModal = (fromTitle: boolean): void => {
    closeTransient(); pauseFromTitle = fromTitle; screen = 'PAUSED'; synthEngine.setDucked(true); const st = runController.getState();
    overlays.showPause({ stageNumber: st.stageNumber, runScore: st.runScore, seed: st.seed, gameMode: st.gameMode, difficulty: st.difficulty, settings: storage.getSettings(), fromTitle, ownedStacks: st.buffs.stacks, fullUnlocked: iapSession.isFullUnlocked() }); syncPlayability();
  };
  const resumeFromPause = (): void => { if (pauseFromTitle) openTitleScreen(); else { overlays.hideModal(); screen = 'PLAYING'; syncPlayability(); syncHud(); } };
  const enterRunOver = (): void => {
    closeTransient(); buffPicker.hide(); const st = runController.getState(); screen = 'RUN_OVER';
    overlays.showRunOver(finalizeRunOver(storage, st, bestBeforeRun, bestStageBeforeRun, activeLang));
    lbSession.submitFinishedRun(st, activeLang, (text, ok) => overlays.setRunOverSubmitStatus(text, ok));
    syncPlayability(); syncHud(); debugBridge?.overlay.refreshNow();
  };
  const openBuffPickerNow = (): void => {
    const st = runController.getState(); if (st.phase !== 'STAGE_CLEARED') return;
    overlays.dismissStageIntro(); stageIntroActive = false; overlays.hideModal(); screen = 'BUFF_PICKER';
    if (st.buffs.pendingOffers.length > 0 && !buffPicker.isVisible()) buffPicker.show({ stageNumber: st.stageNumber, stageBonus: st.lastStageBonus, offers: st.buffs.pendingOffers, ownedStacks: st.buffs.stacks, language: activeLang });
  };
  const syncPhaseOverlays = (hasMoveCombo = false): void => {
    const st = runController.getState();
    if (st.phase === 'STAGE_CLEARED') { recordStageClearIfApplicable(storage, st); if (!buffPicker.isVisible() && !stageClearSeq.isActive()) stageClearSeq.begin(hasMoveCombo); return; }
    stageClearSeq.reset(); if (buffPicker.isVisible()) buffPicker.hide();
    if (st.phase === 'RUN_OVER') { if (screen !== 'RUN_OVER') enterRunOver(); return; }
    if (screen === 'BUFF_PICKER' || screen === 'RUN_OVER') { overlays.hideModal(); screen = 'PLAYING'; }
  };
  const syncAll = (animateTray: boolean, hintOverride?: string, hintColor?: number): void => {
    syncThemeForCurrentStage(true); boardView.clearPreview(); boardView.syncBoard(runController.getBoard());
    trayView.setTray(runController.getState().tray, animateTray);
    syncPhaseOverlays(); syncPlayability(); syncHud(hintOverride, hintColor); debugBridge?.overlay.refreshNow();
  };
  const startNewRunCore = (seedInput?: number | string, skipIntro = false): void => {
    closeTransient(); overlays.hideModal(); buffPicker.hide(); fxPool.reset(); crtController.resetFlash(); boardView.resetPhysics(); hitStop.reset();
    const dailyInfo = activeGameMode === 'DAILY' ? getDailyChallengeInfo() : null;
    const base = getActiveModeBaseline(storage, activeGameMode, activeDifficulty, dailyInfo?.dateKey);
    bestBeforeRun = base.bestScore; bestStageBeforeRun = base.bestStage;
    const resolvedSeed = dailyInfo ? dailyInfo.seed : (typeof seedInput === 'string' ? resolveRunSeed(seedInput, nextAutoSeed) : (seedInput ?? nextAutoSeed()));
    runController.startRun(resolvedSeed, undefined, activeDifficulty, activeGameMode, dailyInfo?.dateKey ?? null);
    lbSession.beginRun(runController.getState()); iapSession.beginRun(); hudView.snapScore(runController.getState().runScore);
    lastStageThemeKey = ''; debugBridge?.onReset(runController.getState().seed);
    screen = 'PLAYING'; syncAll(true); if (!skipIntro && activeGameMode !== 'CLASSIC') showStageIntro();
  };
  const startNewRun = (seedInput?: number | string, skipIntro = false): void => iapSession.guardStartRun(() => startNewRunCore(seedInput, skipIntro));

  let trayRefilledThisMove = false; let goldSpawnedThisMove = false; let hazardDroppedThisMove = 0; let shieldSavedThisMove = false;
  eventBus.on('STAGE_STARTED', (e) => { lastStageBoardStats = { obstacleCount: e.obstacleCount ?? 0, goldCount: e.goldCount ?? 0 }; });
  eventBus.on('STAGE_CLEARED', (e) => stageClearSeq.captureStageCleared(e)); eventBus.on('SCORE_GAINED', (e) => stageClearSeq.captureStageBonus(e));
  eventBus.on('TRAY_REFILLED', () => { trayRefilledThisMove = true; }); eventBus.on('GOLD_TILES_SPAWNED', () => { goldSpawnedThisMove = true; });
  eventBus.on('HAZARD_TILES_SPAWNED', ({ cells }) => { hazardDroppedThisMove = cells.length; }); eventBus.on('SHIELD_TRIGGERED', () => { shieldSavedThisMove = true; });

  const hudView = new HudView({
    onPauseTap: () => { if (screen === 'PLAYING') openPauseModal(false); else if (screen === 'TITLE') openPauseModal(true); },
    onStageTap: DEBUG_ENABLED ? () => debugBridge?.overlay.recordStageTap() : undefined,
  });
  const leaderboardView = createLeaderboardView(storage, lbSession.client, {
    onClose: () => {},
    onOpenGameCenter: nativeShell.gameCenter.isAvailable() ? (board) => void nativeShell.gameCenter.openNativeLeaderboard(board) : undefined,
    onPlaySeed: (seed, board) => {
      const target = boardToModeDifficulty(board); activeGameMode = target.gameMode; activeDifficulty = target.difficulty;
      storage.updateSettings({ gameMode: activeGameMode, difficulty: activeDifficulty }); synthEngine.unlock(); voiceAnnouncer.preloadLanguage(activeLang); startNewRun(seed, false);
    },
  });
  const overlays = createGameOverlays({
    onPlay: (rawSeed) => { synthEngine.unlock(); voiceAnnouncer.preloadLanguage(activeLang); startNewRun(rawSeed, false); }, onOpenSettingsFromTitle: () => openPauseModal(true),
    onOpenLeaderboard: () => leaderboardView.open(resolveLeaderboardBoard(activeGameMode, activeDifficulty)), onShareSeed: () => lbSession.shareRunSeed(runController.getState(), activeLang),
    onOpenUnlock: () => iapSession.openSettingsPaywall(), onRestorePurchases: () => void iapSession.restoreFromSettings(),
    onSelectGameMode: (mode) => { activeGameMode = mode; storage.updateSettings({ gameMode: mode }); overlays.showTitle(buildTitlePayload(storage, activeGameMode, activeDifficulty)); },
    onSelectDifficulty: (diff) => { activeDifficulty = diff; storage.updateSettings({ difficulty: diff }); overlays.showTitle(buildTitlePayload(storage, activeGameMode, activeDifficulty)); },
    onResume: resumeFromPause, onRestartRun: () => startNewRun(undefined, false), onReturnTitle: openTitleScreen, onNewRun: () => startNewRun(undefined, false),
    onToggleSetting: (key, nextValue) => { synthEngine.unlock(); applySettings({ [key]: nextValue }); if (key === 'sfxMuted' && !nextValue) sfx.playPickup(1); },
    onChangeLanguage: (nextLang) => { const u = storage.updateSettings({ language: nextLang }); overlays.updatePauseSettings(u); applyLanguage(u.language); },
    onChangeThemeMode: (nextMode) => { const u = storage.updateSettings({ themeMode: nextMode }); overlays.updatePauseSettings(u); applyThemeMode(u.themeMode); },
    onChangeThemePreference: (pref) => { const u = storage.updateSettings({ themePreference: pref }); overlays.updatePauseSettings(u); applyThemePreference(u.themePreference); },
    onStageIntroDone: () => { stageIntroActive = false; },
  });
  const buffPicker = createBuffPickerOverlay({
    onPickReward: (cardId) => {
      cancelInteractions(); if (!runController.pickReward(cardId)) return; lbSession.recordPickReward(cardId);
      const summary = runController.getState().buffs.lastRewardSummary; const hint = summary ? formatRewardAcquiredHint(summary, activeLang) : undefined;
      screen = 'PLAYING'; syncAll(true, hint, getRewardCardMeta(cardId).accentColor); showStageIntro();
    },
    onSkip: () => { cancelInteractions(); if (runController.advanceToNextStage()) { lbSession.recordSkipReward(); screen = 'PLAYING'; syncAll(true); showStageIntro(); } },
  });
  const bombController = new BombController({
    canvas: app.canvas, boardView,
    host: {
      onDetonate: (row, col) => {
        const res = runController.useBomb(row, col);
        if (!res.ok || !res.bombResult) { sfx.playInvalid(); haptics.invalid(); syncHud(getUiStrings(activeLang).hintEmptyBombZone, activeTheme.ui.accentSecondary); return false; }
        lbSession.recordBomb(row, col); debugBridge?.markSnapshotMode(); const b = res.bombResult;
        syncAll(false, formatBombBlastHint(b.destroyedCells.length, b.bonusPoints, activeLang), activeTheme.ui.accentGold); return true;
      }, onArmChange: () => syncHud(),
    },
  });
  const skillBarView = new SkillBarView({
    onRerollTap: () => {
      if (screen !== 'PLAYING' || stageIntroActive || runController.getPhase() !== 'PLAYING') return;
      cancelInteractions(); if (runController.useReroll()) { lbSession.recordReroll(); debugBridge?.markSnapshotMode(); syncAll(true, getUiStrings(activeLang).hintTrayRerolled, activeTheme.ui.accentPrimary); }
    },
    onBombTap: () => {
      if (screen !== 'PLAYING' || stageIntroActive || runController.getPhase() !== 'PLAYING') return;
      relicTooltip.hide(); if (bombController.isArmed()) { bombController.setArmed(false); return; }
      if (runController.getState().buffs.bombCharges > 0) { dragController.cancelActiveDrag(); bombController.setArmed(true); }
    },
    onBadgeTap: (stack, anchorX) => {
      if (screen !== 'PLAYING' || stageIntroActive) return; if (relicTooltip.getActiveBuffId() === stack.id) { relicTooltip.hide(); return; }
      relicTooltip.show(buildRelicTooltipModel(stack, runController.getState().buffs, activeLang), anchorX); skillBarView.setSelectedBuffId(stack.id);
    },
  });
  const dragHost: DragHost = {
    getPiece: (slotIndex) => (canDragPlay() ? runController.getTraySlot(slotIndex) : null),
    canPlacePiece: (def, row, col) => canDragPlay() && runController.getBoard().canPlacePiece(def, row, col),
    previewPlacement: (def, row, col) => runController.getBoard().previewPlacement(def, row, col),
    onCommitPlacement: (slotIndex, originRow, originCol) => {
      trayRefilledThisMove = false; goldSpawnedThisMove = false; hazardDroppedThisMove = 0; shieldSavedThisMove = false;
      const outcome = runController.placePiece(slotIndex, originRow, originCol);
      if (!outcome.ok || !outcome.placeResult || !outcome.scoreBreakdown) return false;
      iapSession.onPiecePlaced(); lbSession.recordPlace(slotIndex, originRow, originCol); debugBridge?.recordPlacement(slotIndex, originRow, originCol); boardView.syncBoard(runController.getBoard());
      if (trayRefilledThisMove) trayView.setTray(runController.getState().tray, true); else trayView.clearSlot(slotIndex);
      syncPhaseOverlays(true); syncPlayability(); if (hazardDroppedThisMove > 0) { sfx.playInvalid(); haptics.invalid(); }
      const rawHint = runController.getPhase() !== 'PLAYING' ? null : shieldSavedThisMove ? { text: getUiStrings(activeLang).hintShieldSaved, tone: 'gold' as HudTone }
        : hazardDroppedThisMove > 0 ? { text: formatHazardDropHint(hazardDroppedThisMove, activeLang), tone: 'magenta' as HudTone }
          : formatMoveHint(outcome.placeResult, outcome.scoreBreakdown, goldSpawnedThisMove, activeLang);
      const hint = rawHint && rawHint.tone !== 'muted' ? rawHint : null;
      syncHud(hint?.text, hint ? hudToneToColor(hint.tone, activeTheme.ui) : undefined, true); debugBridge?.overlay.refreshNow(); return true;
    },
    onPickup: (cells) => { relicTooltip.hide(); synthEngine.unlock(); voiceAnnouncer.preloadLanguage(activeLang); sfx.playPickup(cells); haptics.pickup(); },
    onInvalidDrop: () => { sfx.playInvalid(); haptics.invalid(); },
  };
  const dragController = new DragController({ canvas: app.canvas, atlas: initialAtlas, boardView, trayView, host: dragHost });
  root.addChild(backgroundView.container, hudView.container, boardView.container, trayView.container, skillBarView.container, dragController.container, relicTooltip.container, fxPool.container);
  app.stage.eventMode = 'static'; app.stage.on('pointertap', () => relicTooltip.hide()); app.stage.addChild(root);

  if (debugBridgeMod) {
    debugBridge = debugBridgeMod.createDebugBridge({
      runController, cancelInteractions, resetSession: (seed) => startNewRunCore(seed, true),
      getThemeId: () => activeThemeId, setThemeId: (themeId) => applyTheme(themeId, true),
      cycleTheme: () => { const next = getNextThemeId(activeThemeId); applyTheme(next, true); return next; },
      getActiveFxCount: () => fxPool.getActiveCount(), getCrtEnabled: () => storage.getSettings().crtEnabled,
      setCrtEnabled: (enabled) => { applySettings({ crtEnabled: enabled }, false); },
      syncAll: (a, h, c) => { lbSession.markTainted(); if (screen === 'TITLE' || screen === 'PAUSED') { overlays.hideModal(); screen = 'PLAYING'; } syncAll(a, h, c); },
    });
  }
  const handleResize = (): void => {
    const vp = window.visualViewport;
    const layout: PortraitLayout = computePortraitLayout({ width: container.clientWidth || Math.round(vp?.width ?? window.innerWidth), height: container.clientHeight || Math.round(vp?.height ?? window.innerHeight) }, readSafeAreaInsets(safeProbe), { skillBarMode: activeSkillBarMode });
    app.stage.hitArea = app.screen; backgroundView.applyLayout(layout); hudView.applyLayout(layout); boardView.applyLayout(layout); trayView.applyLayout(layout); dragController.applyLayout(layout); skillBarView.applyLayout(layout); relicTooltip.applyLayout(layout); bombController.applyLayout(layout); fxPool.applyLayout(layout);
    const pt = hudView.getTotalScoreAnchor(); fxPool.setScoreTarget(pt.x, pt.y); crtController.applyLayout(layout);
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (isEditableTarget(e.target) || stageIntroActive) return;
    if (e.code === 'Escape') {
      if (iapSession.isPaywallVisible()) { e.preventDefault(); iapSession.hidePaywall(); return; }
      if (leaderboardView.isVisible()) { e.preventDefault(); leaderboardView.hide(); return; }
      if (bombController.isArmed()) { e.preventDefault(); bombController.setArmed(false); return; }
      if (screen === 'PLAYING') { e.preventDefault(); openPauseModal(false); return; }
      if (screen === 'PAUSED') { e.preventDefault(); resumeFromPause(); return; }
    }
    if ((e.code === 'Space' || e.code === 'Enter') && screen === 'RUN_OVER' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); startNewRun(undefined, false); }
    else if (e.code === 'KeyR' && screen === 'PLAYING') { e.preventDefault(); startNewRun(undefined, false); }
  };
  const onTick = (ticker: Ticker): void => {
    const dt = Math.min(0.05, ticker.deltaMS * 0.001); const worldDt = hitStop.consume(dt);
    stageClearSeq.update(dt, {
      onCelebrate: (clearEv, bonusEv) => { fxPool.triggerStageClearCelebration(clearEv, bonusEv); sfx.playStageClear(clearEv.stageNumber); voiceAnnouncer.announceStageClear(); syncHud(undefined, undefined, true); },
      onOpenPicker: openBuffPickerNow,
    });
    backgroundView.update(worldDt); hudView.update(dt); boardView.update(worldDt); trayView.update(worldDt); dragController.update(dt); skillBarView.update(dt); relicTooltip.update(dt); fxPool.update(worldDt); crtController.update(worldDt); bgm.update();
    const prevRem = runController.getRemainingTimeSeconds();
    if (prevRem !== null && worldDt > 0 && shouldTickStageTimer(screen, stageIntroActive, runController.getPhase())) {
      const timedOut = runController.tickTimer(worldDt); lbSession.recordTimerTick(worldDt, timedOut);
      if (timedOut) enterRunOver(); else if (timerBucket(prevRem) !== timerBucket(runController.getRemainingTimeSeconds() ?? 0)) syncHud();
    }
    debugBridge?.overlay.tick(ticker.deltaMS);
  };
  window.addEventListener('keydown', onKeyDown); window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize); window.visualViewport?.addEventListener('resize', handleResize);
  app.ticker.add(onTick); handleResize(); applyThemeMode(activeThemeMode); applyLanguage(activeLang);
  boardView.syncBoard(runController.getBoard()); trayView.setTray(runController.getState().tray, false); openTitleScreen(); nativeShell.markReady();
  return () => {
    nativeShell.destroy(); app.ticker.remove(onTick); window.removeEventListener('keydown', onKeyDown); window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize); window.visualViewport?.removeEventListener('resize', handleResize);
    overlays.destroy(); iapSession.destroy(); leaderboardView.destroy(); buffPicker.destroy(); bombController.destroy(); skillBarView.destroy(); relicTooltip.destroy(); unbindHitStop(); unbindSfx(); unbindVoice(); unbindHaptics();
    voiceAnnouncer.destroy(); bgm.destroy(); synthEngine.destroy(); haptics.destroy(); hudView.destroy(); debugBridge?.destroy(); safeProbe.remove();
    crtController.destroy(); fxPool.destroy(); dragController.destroy(); boardView.destroy(); trayView.destroy(); backgroundView.destroy(); atlasCache.destroy();
    app.destroy({ removeView: true }, { children: true });
  };
}
