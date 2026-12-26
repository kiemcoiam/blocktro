import { getRewardCardMeta } from '../core/buffs';
import { RUN_SNAPSHOT_KIND, parseRunSnapshotJson, type RunController } from '../core/runController';
import type { ObjectiveType, RewardCardId, ThemeId } from '../shared/types';
import { getThemeDefinition } from '../themes/themeRegistry';
import { createDebugOverlay, type DebugOverlayController } from './debugOverlay';
import { ReplayRecorder, parseReplayJson, type ReplayCommand } from './replayRecorder';

const GOLD_COLOR = 0xffc857;

export interface DebugBridgeContext {
  readonly runController: RunController;
  readonly cancelInteractions: () => void;
  readonly syncAll: (animateTray: boolean, hintOverride?: string, hintColor?: number) => void;
  readonly resetSession: (seed: number | string) => void;
  readonly getThemeId: () => ThemeId;
  readonly setThemeId: (themeId: ThemeId) => void;
  readonly cycleTheme: () => ThemeId;
  readonly getActiveFxCount?: () => number;
  readonly getCrtEnabled?: () => boolean;
  readonly setCrtEnabled?: (enabled: boolean) => void;
}

export interface DebugBridgeHandle {
  readonly overlay: DebugOverlayController;
  readonly recordPlacement: (slotIndex: number, row: number, col: number) => void;
  readonly onReset: (seed: number) => void;
  readonly markSnapshotMode: () => void;
  readonly destroy: () => void;
}

/**
 * Dev-only bridge wiring ReplayRecorder + DebugOverlay to RunController.
 * Dynamically imported ONLY when DEBUG_ENABLED is true so Production builds strip 100% of debug code.
 */
export function createDebugBridge(ctx: DebugBridgeContext): DebugBridgeHandle {
  const {
    runController, cancelInteractions, syncAll, resetSession,
    getThemeId, setThemeId, cycleTheme, getActiveFxCount, getCrtEnabled, setCrtEnabled,
  } = ctx;
  const replayRecorder = new ReplayRecorder(runController.getState().seed);
  let useSnapshotExport = false;

  const runBoardCheat = (command: ReplayCommand, hint: string, action: () => boolean): void => {
    cancelInteractions();
    if (!action()) return;
    replayRecorder.recordCommand(command);
    syncAll(command.type === 'REDEAL_TRAY', hint, GOLD_COLOR);
  };

  const overlay = createDebugOverlay({
    getSnapshot: () => {
      const st = runController.getState();
      return {
        seed: st.seed,
        moveCount: st.moveCount,
        occupiedCells: st.occupiedCells,
        coreCount: st.coreCount,
        stageScore: st.stageScore,
        comboCount: st.comboCount,
        activeParticles: getActiveFxCount ? getActiveFxCount() : null,
        stageNumber: st.stageNumber,
        objectiveType: st.objective.config.type,
        themeId: getThemeId(),
        phase: st.phase,
        buffCount: st.buffs.stacks.length,
        activeModsCount: st.buffs.activeStageBoosts.length + st.buffs.activePacts.length,
      };
    },
    exportReplayJson: () =>
      useSnapshotExport || runController.getState().stageNumber > 1 || runController.getState().buffs.stacks.length > 0
        ? runController.exportSnapshotJson(true)
        : replayRecorder.exportJson(true),
    loadReplayJson: (rawJson) => {
      const backup = runController.exportSnapshot();
      try {
        if (rawJson.includes(RUN_SNAPSHOT_KIND)) {
          const snap = parseRunSnapshotJson(rawJson);
          cancelInteractions();
          runController.importSnapshot(snap);
          useSnapshotExport = true;
          syncAll(false, `SNAPSHOT LOADED (STG ${snap.stageNumber})`, GOLD_COLOR);
          return { ok: true, message: `Loaded snapshot Stg ${snap.stageNumber} (${snap.objective.config.type})` };
        }
        const replay = parseReplayJson(rawJson);
        cancelInteractions();
        runController.startRun(replay.seed);
        for (let i = 0; i < replay.moves.length; i += 1) {
          const cmd = replay.moves[i]!;
          const ok =
            cmd.type === 'PLACE_PIECE'
              ? runController.placePiece(cmd.slotIndex, cmd.row, cmd.col).ok
              : cmd.type === 'REDEAL_TRAY'
                ? runController.debugRedealTray()
                : cmd.type === 'CLEAR_BOARD'
                  ? runController.debugClearBoard()
                  : runController.debugSpawnCoreTiles(cmd.count);
          if (!ok) {
            runController.importSnapshot(backup);
            return { ok: false, message: `Illegal move at step #${i + 1}` };
          }
        }
        useSnapshotExport = false;
        replayRecorder.loadReplayData(replay);
        syncAll(false, `REPLAY LOADED (${replay.moves.length} MOVES)`, GOLD_COLOR);
        return { ok: true, message: `Loaded seed ${replay.seed} (${replay.moves.length} moves)` };
      } catch (err) {
        runController.importSnapshot(backup);
        return { ok: false, message: err instanceof Error ? err.message : 'Invalid Replay / Snapshot JSON' };
      }
    },
    resetToSeed: (seed) => resetSession(seed),
    redealTray: () => runBoardCheat({ type: 'REDEAL_TRAY' }, 'CHEAT: TRAY REDEALT', () => runController.debugRedealTray()),
    clearBoard: () => runBoardCheat({ type: 'CLEAR_BOARD' }, 'CHEAT: BOARD CLEARED', () => runController.debugClearBoard()),
    spawnCoreTiles: (count) => runBoardCheat({ type: 'SPAWN_CORE', count }, `CHEAT: SPAWNED ${count} CORE`, () => runController.debugSpawnCoreTiles(count)),
    onNextStage: () => {
      useSnapshotExport = true;
      cancelInteractions();
      runController.advanceToNextStage({ allowFromAnyPhase: true });
      syncAll(true, 'CHEAT: JUMPED NEXT STAGE', GOLD_COLOR);
    },
    onWinStage: () => {
      useSnapshotExport = true;
      cancelInteractions();
      if (runController.debugWinStage()) syncAll(false);
    },
    onTriggerFail: () => {
      useSnapshotExport = true;
      cancelInteractions();
      if (runController.debugTriggerFail()) syncAll(false);
    },
    onSelectObjective: (objective: ObjectiveType) => {
      useSnapshotExport = true;
      cancelInteractions();
      runController.debugSelectObjective(objective);
      syncAll(true, `CHEAT: ${objective}`, GOLD_COLOR);
    },
    onSelectTheme: (themeId: ThemeId) => {
      setThemeId(themeId);
      const def = getThemeDefinition(themeId);
      syncAll(false, `THEME: ${def.name}`, def.ui.accentPrimary);
    },
    onCycleTheme: () => {
      const next = cycleTheme();
      const def = getThemeDefinition(next);
      syncAll(false, `THEME: ${def.name}`, def.ui.accentPrimary);
      return next;
    },
    onGrantBuff: (cardId: RewardCardId) => {
      useSnapshotExport = true;
      cancelInteractions();
      if (runController.debugGrantReward(cardId)) {
        const meta = getRewardCardMeta(cardId);
        const suffix = meta.category === 'RELIC' ? ` LV.${runController.getBuffLevel(cardId as never)}` : ` [${meta.category}]`;
        syncAll(false, `CHEAT: +${meta.name}${suffix}`, meta.accentColor);
      }
    },
    getCrtEnabled,
    onToggleCrt: setCrtEnabled
      ? (enabled: boolean) => {
        setCrtEnabled(enabled);
        syncAll(false, `CRT: ${enabled ? 'ON' : 'OFF'}`, GOLD_COLOR);
      }
      : undefined,
  });

  return {
    overlay,
    recordPlacement: (slotIndex, row, col) => replayRecorder.recordPlacement(slotIndex, row, col),
    onReset: (seed) => { useSnapshotExport = false; replayRecorder.reset(seed); },
    markSnapshotMode: () => { useSnapshotExport = true; },
    destroy: () => overlay.destroy(),
  };
}
