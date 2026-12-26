import type {
  BuffId,
  BuffSnapshot,
  BuffStack,
  CellCoord,
  MysteryOutcomeKind,
  ObjectiveModifiers,
  PactId,
  RewardOffer,
  RewardResolutionSummary,
  SpawnerModifiers,
  StageBoostId,
  StageModifierEffects,
} from '../shared/types';
import type { Board } from './board';
import { gildRandomBoardCells } from './boardBuffs';
import {
  ALL_BUFF_IDS,
  COMBO_AMPLIFIER_STEP,
  LINE_SHARPER_STEP,
  MAX_BUFF_LEVEL,
  MAX_BUFF_SLOTS,
  MIDAS_MOVE_INTERVAL,
  TIME_WARP_EXTRA_MOVES,
  TIME_WARP_EXTRA_SECONDS,
} from './rewardCatalog';
import { computeStageModifierEffects, rollRewardOffers } from './rewardEngine';
import type { Rng } from './rng';
import type { ScoringModifiers } from './scoring';

export * from './boardBuffs';
export * from './rewardCatalog';

export interface GrantBuffOptions {
  readonly bypassSlotCap?: boolean;
  readonly grantImmediateCharge?: boolean;
}

export interface GrantBuffResult {
  readonly granted: boolean;
  readonly level: number;
}

export class BuffManager {
  private readonly levels = new Map<BuffId, number>();
  private readonly order: BuffId[] = [];
  private rerollCharges = 0;
  private bombCharges = 0;
  private shieldCharges = 0;
  private midasMoveCounter = 0;
  private pendingChoices: BuffId[] = [];
  private pendingOffers: RewardOffer[] = [];
  private queuedStageBoosts: StageBoostId[] = [];
  private activeStageBoosts: StageBoostId[] = [];
  private queuedPacts: PactId[] = [];
  private activePacts: PactId[] = [];
  private queuedMysteryOutcome: MysteryOutcomeKind | null = null;
  private activeMysteryOutcome: MysteryOutcomeKind | null = null;
  private lastRewardSummary: RewardResolutionSummary | null = null;

  reset(): void {
    this.levels.clear(); this.order.length = 0;
    this.rerollCharges = 0; this.bombCharges = 0; this.shieldCharges = 0; this.midasMoveCounter = 0;
    this.pendingChoices = []; this.pendingOffers = [];
    this.queuedStageBoosts = []; this.activeStageBoosts = [];
    this.queuedPacts = []; this.activePacts = [];
    this.queuedMysteryOutcome = null; this.activeMysteryOutcome = null; this.lastRewardSummary = null;
  }

  getLevel(id: BuffId): number { return this.levels.get(id) ?? 0; }
  getOwnedCount(): number { return this.order.length; }
  getRerollCharges(): number { return this.rerollCharges; }
  getBombCharges(): number { return this.bombCharges; }
  getShieldCharges(): number { return this.shieldCharges; }
  getMidasMoveCounter(): number { return this.midasMoveCounter; }
  getPendingChoices(): readonly BuffId[] { return this.pendingChoices; }
  getPendingOffers(): readonly RewardOffer[] { return this.pendingOffers; }
  getActiveStageBoosts(): readonly StageBoostId[] { return this.activeStageBoosts; }
  getActivePacts(): readonly PactId[] { return this.activePacts; }
  getLastRewardSummary(): RewardResolutionSummary | null { return this.lastRewardSummary; }
  hasRescueCharge(): boolean { return this.rerollCharges > 0 || this.bombCharges > 0 || this.shieldCharges > 0; }
  getStacks(): BuffStack[] { return this.order.map((id) => ({ id, level: this.levels.get(id) ?? 1 })); }

  getEligibleRelicIds(): BuffId[] {
    const pool = this.order.length < MAX_BUFF_SLOTS ? ALL_BUFF_IDS : this.order;
    return pool.filter((id) => this.getLevel(id) < MAX_BUFF_LEVEL);
  }

  grantBuff(id: BuffId, options: GrantBuffOptions = {}): GrantBuffResult {
    const current = this.levels.get(id) ?? 0;
    if (current >= MAX_BUFF_LEVEL) return { granted: false, level: current };
    if (current === 0 && !options.bypassSlotCap && this.order.length >= MAX_BUFF_SLOTS) return { granted: false, level: 0 };
    const nextLevel = current + 1;
    if (current === 0) this.order.push(id);
    this.levels.set(id, nextLevel);
    if (options.grantImmediateCharge) {
      if (id === 'REROLL_TRAY') this.rerollCharges += 1;
      else if (id === 'SAFETY_BOMB') this.bombCharges += 1;
      else if (id === 'AEGIS_SHIELD') this.shieldCharges += 1;
    }
    return { granted: true, level: nextLevel };
  }

  grantRandomEligibleRelic(levelsToAdd: number, rng: Rng): { readonly buffId: BuffId; readonly level: number } | null {
    const eligible = this.getEligibleRelicIds();
    if (eligible.length === 0) return null;
    const picked = rng.pick(eligible);
    let level = this.getLevel(picked);
    for (let i = 0; i < levelsToAdd; i += 1) {
      const res = this.grantBuff(picked);
      if (res.granted) level = res.level;
    }
    return level > 0 ? { buffId: picked, level } : null;
  }

  queueStageBoost(id: StageBoostId, applyImmediately = false): void {
    if (applyImmediately) {
      if (!this.activeStageBoosts.includes(id)) this.activeStageBoosts.push(id);
      if (id === 'BOOST_TACTICAL_KIT') { this.rerollCharges += 2; this.bombCharges += 1; }
      else if (id === 'BOOST_CLEAR_PATH') { this.rerollCharges += 1; }
      return;
    }
    this.queuedStageBoosts.push(id);
  }

  queuePact(id: PactId, applyImmediately = false): void {
    if (applyImmediately) {
      if (!this.activePacts.includes(id)) this.activePacts.push(id);
      if (id === 'PACT_TITAN_FORGE') this.bombCharges += 2;
      return;
    }
    this.queuedPacts.push(id);
  }

  queueMysteryOutcome(outcome: MysteryOutcomeKind | null): void { this.queuedMysteryOutcome = outcome; }
  setLastRewardSummary(summary: RewardResolutionSummary | null): void { this.lastRewardSummary = summary; }

  getStageModifierEffects(): StageModifierEffects {
    return computeStageModifierEffects(this.activeStageBoosts, this.activePacts, this.activeMysteryOutcome, this.getLevel('POCKET_MAGNET'));
  }

  getScoringModifiers(base?: ScoringModifiers): ScoringModifiers {
    const fx = this.getStageModifierEffects();
    const scoreMultiplier = (base?.scoreMultiplier ?? 1) * fx.scoreMultiplier;
    const goldTileBonusExtra = (base?.goldTileBonusExtra ?? 0) + fx.goldTileBonusExtra;
    const comboGraceOverride = fx.comboGraceOverride ?? base?.comboGraceOverride;
    const out: {
      comboMultiplierBonus: number;
      multiLineBonusRate: number;
      scoreMultiplier?: number;
      goldTileBonusExtra?: number;
      comboGraceOverride?: number;
    } = {
      comboMultiplierBonus: (base?.comboMultiplierBonus ?? 0) + this.getLevel('COMBO_AMPLIFIER') * COMBO_AMPLIFIER_STEP + fx.comboMultiplierBonus,
      multiLineBonusRate: (base?.multiLineBonusRate ?? 0) + this.getLevel('LINE_SHARPER') * LINE_SHARPER_STEP + fx.multiLineBonusRate,
    };
    if (scoreMultiplier !== 1) out.scoreMultiplier = Number(scoreMultiplier.toFixed(3));
    if (goldTileBonusExtra !== 0) out.goldTileBonusExtra = goldTileBonusExtra;
    if (comboGraceOverride !== undefined) out.comboGraceOverride = comboGraceOverride;
    return out;
  }

  getObjectiveModifiers(base?: ObjectiveModifiers): ObjectiveModifiers {
    const fx = this.getStageModifierEffects();
    const warpLevel = this.getLevel('TIME_WARP');
    const targetScale = Number(((base?.targetScaleMultiplier ?? 1) * fx.targetScaleMultiplier).toFixed(3));
    const out: { extraTimeSeconds: number; extraMoves: number; targetScaleMultiplier?: number } = {
      extraTimeSeconds: (base?.extraTimeSeconds ?? 0) + warpLevel * TIME_WARP_EXTRA_SECONDS + fx.extraTimeSeconds,
      extraMoves: (base?.extraMoves ?? 0) + warpLevel * TIME_WARP_EXTRA_MOVES + fx.extraMoves,
    };
    if (targetScale !== 1) out.targetScaleMultiplier = targetScale;
    return out;
  }

  getSpawnerModifiers(): SpawnerModifiers { return this.getStageModifierEffects().spawnerModifiers; }
  getStageBonusMultiplier(): number { return this.getStageModifierEffects().stageBonusMultiplier; }

  resetStageCharges(): void {
    this.activeStageBoosts = [...this.queuedStageBoosts];
    this.queuedStageBoosts = [];
    this.activePacts = [...this.queuedPacts];
    this.queuedPacts = [];
    this.activeMysteryOutcome = this.queuedMysteryOutcome;
    this.queuedMysteryOutcome = null;
    const fx = this.getStageModifierEffects();
    this.rerollCharges = this.getLevel('REROLL_TRAY') + fx.extraRerollCharges;
    this.bombCharges = this.getLevel('SAFETY_BOMB') + fx.extraBombCharges;
    this.shieldCharges = this.getLevel('AEGIS_SHIELD') + fx.extraShieldCharges;
    this.pendingChoices = [];
    this.pendingOffers = [];
  }

  consumeReroll(): boolean { if (this.rerollCharges <= 0) return false; this.rerollCharges -= 1; return true; }
  consumeBomb(): boolean { if (this.bombCharges <= 0) return false; this.bombCharges -= 1; return true; }
  consumeShield(): boolean { if (this.shieldCharges <= 0) return false; this.shieldCharges -= 1; return true; }

  rollChoices(rng: Rng, count = 3): BuffId[] {
    const eligible = this.getEligibleRelicIds();
    this.pendingChoices = rng.shuffle(eligible).slice(0, Math.min(count, eligible.length));
    return [...this.pendingChoices];
  }

  rollOffers(rng: Rng): RewardOffer[] {
    this.pendingOffers = rollRewardOffers(rng, this.getEligibleRelicIds());
    this.pendingChoices = this.pendingOffers.filter((o) => o.category === 'RELIC').map((o) => o.cardId as BuffId);
    return [...this.pendingOffers];
  }

  clearPendingChoices(): void { this.pendingChoices = []; this.pendingOffers = []; }

  tickMidasAfterPlacement(board: Board, rng: Rng): CellCoord[] {
    const level = this.getLevel('GOLDEN_TOUCH');
    if (level <= 0) return [];
    this.midasMoveCounter += 1;
    if (this.midasMoveCounter < MIDAS_MOVE_INTERVAL) return [];
    this.midasMoveCounter = 0;
    return gildRandomBoardCells(board, level, rng);
  }

  exportSnapshot(): BuffSnapshot {
    return {
      stacks: this.getStacks(),
      rerollCharges: this.rerollCharges,
      bombCharges: this.bombCharges,
      shieldCharges: this.shieldCharges,
      midasMoveCounter: this.midasMoveCounter,
      pendingChoices: [...this.pendingChoices],
      pendingOffers: this.pendingOffers.map((o) => ({ ...o })),
      queuedStageBoosts: [...this.queuedStageBoosts],
      activeStageBoosts: [...this.activeStageBoosts],
      queuedPacts: [...this.queuedPacts],
      activePacts: [...this.activePacts],
      queuedMysteryOutcome: this.queuedMysteryOutcome,
      activeMysteryOutcome: this.activeMysteryOutcome,
      lastRewardSummary: this.lastRewardSummary ? { ...this.lastRewardSummary } : null,
    };
  }

  importSnapshot(snapshot: BuffSnapshot): void {
    this.reset();
    for (let i = 0; i < snapshot.stacks.length; i += 1) {
      const entry = snapshot.stacks[i]!;
      this.order.push(entry.id);
      this.levels.set(entry.id, entry.level);
    }
    this.rerollCharges = snapshot.rerollCharges;
    this.bombCharges = snapshot.bombCharges;
    this.shieldCharges = snapshot.shieldCharges;
    this.midasMoveCounter = snapshot.midasMoveCounter;
    this.pendingChoices = [...snapshot.pendingChoices];
    this.pendingOffers = snapshot.pendingOffers.map((o) => ({ ...o }));
    this.queuedStageBoosts = [...snapshot.queuedStageBoosts];
    this.activeStageBoosts = [...snapshot.activeStageBoosts];
    this.queuedPacts = [...snapshot.queuedPacts];
    this.activePacts = [...snapshot.activePacts];
    this.queuedMysteryOutcome = snapshot.queuedMysteryOutcome;
    this.activeMysteryOutcome = snapshot.activeMysteryOutcome;
    this.lastRewardSummary = snapshot.lastRewardSummary ? { ...snapshot.lastRewardSummary } : null;
  }
}
