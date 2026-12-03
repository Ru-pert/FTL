// Ein Durchlauf: Reise über die Sternenkarte eines Sektors bis zum Endgegner.
// Hülle, Torpedos, Treibstoff und Kristalle bleiben über den ganzen Durchlauf erhalten.
import { type Effects, EVENTS, type Outcome } from '../data/events';
import { COLUMNS, enemyForColumn, generateMap, type SectorMap } from './map';
import { nextRandom } from './rng';
import type { BattleState, Loadout } from './types';

/** Kristalle für einen Sieg, je nach Gegner. */
export const ENEMY_REWARD: Record<string, number> = {
  rostwespe: 8,
  schrotthai: 11,
  giftwespe: 15,
  rudelfuehrer: 19,
  eisenrochen: 45,
};
/** Anteil der Kristalle, den man bei einer Niederlage behält. */
export const DEFEAT_SHARE = 0.5;
export const START_FUEL = 5;
/** Ein Sprung ohne Treibstoff ist möglich, kostet aber Hülle. */
export const EMERGENCY_JUMP_DAMAGE = 3;

export type RewardId = 'repair' | 'torpedoes' | 'crystals';
export const REWARDS: Record<RewardId, { name: string; text: string }> = {
  repair: { name: 'Hülle flicken', text: '+10 Hülle' },
  torpedoes: { name: 'Torpedos bergen', text: '+3 Torpedos' },
  crystals: { name: 'Wrack ausschlachten', text: '+10 Kristalle' },
};

export type ShopItemId = 'repair' | 'torpedoes' | 'fuel';
export const SHOP_ITEMS: Record<ShopItemId, { name: string; text: string; price: number; effects: Effects }> = {
  repair: { name: 'Hüllenreparatur', text: '+8 Hülle', price: 10, effects: { hull: 8 } },
  torpedoes: { name: 'Torpedos', text: '+3 Torpedos', price: 9, effects: { torpedoes: 3 } },
  fuel: { name: 'Treibstoff', text: '+2 Treibstoff', price: 6, effects: { fuel: 2 } },
};

export interface EventResult {
  text: string;
  /** Tatsächlich angewendete Änderungen (für die Anzeige). */
  changes: Effects;
  fight?: string;
}

export interface RunState {
  seed: number;
  /** Zufallszustand für Ereignisse und Beute. */
  rng: number;
  map: SectorMap;
  /** Knoten, an dem das Schiff gerade ist. */
  node: number;
  visited: number[];
  usedEvents: string[];
  jumps: number;
  hull: number;
  torpedoes: number;
  fuel: number;
  crystals: number;
  loadout: Loadout;
  healAfterWin: number;
  /**
   * map = Sprungziel wählen, fighting = im Kampf, event = Ereignis offen, shop = beim Händler,
   * reward = Belohnung nach einem Sieg wählen, won/lost = Durchlauf beendet.
   */
  status: 'map' | 'fighting' | 'event' | 'shop' | 'reward' | 'won' | 'lost';
  enemy: string | null;
  event: { id: string; result: EventResult | null } | null;
  /** Beute aus dem letzten Kampf (für die Anzeige). */
  lastReward: number;
  lastLoot: Effects;
  /** Kurze Meldung zum letzten Sprung, z. B. ein Notsprung. */
  notice: string | null;
}

export function startRun(seed: number, loadout: Loadout, healAfterWin: number): RunState {
  const map = generateMap(seed);
  return {
    seed,
    rng: (seed * 7 + 13) | 0,
    map,
    node: 0,
    visited: [0],
    usedEvents: [],
    jumps: 0,
    hull: loadout.maxHull ?? 0,
    torpedoes: loadout.torpedoes ?? 0,
    fuel: START_FUEL,
    crystals: 0,
    loadout,
    healAfterWin,
    status: 'map',
    enemy: null,
    event: null,
    lastReward: 0,
    lastLoot: {},
    notice: null,
  };
}

const maxHull = (run: RunState) => run.loadout.maxHull ?? run.hull;

/** Wendet Änderungen an und gibt zurück, was tatsächlich geändert wurde. */
export function applyEffects(run: RunState, effects: Effects): Effects {
  const done: Effects = {};
  if (effects.hull) {
    const before = run.hull;
    run.hull = Math.max(0, Math.min(maxHull(run), run.hull + effects.hull));
    if (run.hull !== before) done.hull = run.hull - before;
  }
  for (const key of ['crystals', 'fuel', 'torpedoes'] as const) {
    const value = effects[key];
    if (!value) continue;
    const before = run[key];
    run[key] = Math.max(0, run[key] + value);
    if (run[key] !== before) done[key] = run[key] - before;
  }
  if (run.hull <= 0) run.status = 'lost';
  return done;
}

/** Hat das Schiff genug, um diese Kosten zu bezahlen? */
export function canAfford(run: RunState, cost: Effects | undefined): boolean {
  if (!cost) return true;
  return (
    run.crystals >= (cost.crystals ?? 0) &&
    run.fuel >= (cost.fuel ?? 0) &&
    run.torpedoes >= (cost.torpedoes ?? 0) &&
    run.hull > (cost.hull ?? 0)
  );
}

function negate(effects: Effects): Effects {
  return {
    hull: -(effects.hull ?? 0),
    crystals: -(effects.crystals ?? 0),
    fuel: -(effects.fuel ?? 0),
    torpedoes: -(effects.torpedoes ?? 0),
  };
}

/** Knoten, die vom aktuellen Standort aus erreichbar sind. */
export function reachable(run: RunState): number[] {
  return run.status === 'map' ? run.map.nodes[run.node].links : [];
}

/** Springt zu einem verbundenen Knoten und löst aus, was dort wartet. */
export function jumpTo(run: RunState, target: number): boolean {
  if (!reachable(run).includes(target)) return false;
  run.notice = null;
  if (run.fuel > 0) {
    run.fuel--;
  } else {
    run.hull = Math.max(0, run.hull - EMERGENCY_JUMP_DAMAGE);
    run.notice = `Kein Treibstoff: Notsprung kostet ${EMERGENCY_JUMP_DAMAGE} Hülle`;
    if (run.hull <= 0) {
      run.status = 'lost';
      return true;
    }
  }
  run.node = target;
  run.visited.push(target);
  run.jumps++;
  const node = run.map.nodes[target];
  if (node.kind === 'fight' || node.kind === 'boss') {
    run.enemy = node.enemy ?? enemyForColumn(node.col, () => nextRandom(run));
    run.status = 'fighting';
  } else if (node.kind === 'shop') {
    run.status = 'shop';
  } else if (node.kind === 'event') {
    const fresh = EVENTS.filter((e) => !run.usedEvents.includes(e.id));
    const pool = fresh.length ? fresh : EVENTS;
    const event = pool[Math.floor(nextRandom(run) * pool.length)];
    run.usedEvents.push(event.id);
    run.event = { id: event.id, result: null };
    run.status = 'event';
  }
  return true;
}

/** Wählt eine Antwort im offenen Ereignis. */
export function chooseEventOption(run: RunState, index: number): boolean {
  if (run.status !== 'event' || !run.event || run.event.result) return false;
  const def = EVENTS.find((e) => e.id === run.event!.id);
  const choice = def?.choices[index];
  if (!choice || !canAfford(run, choice.cost)) return false;
  const changes = choice.cost ? applyEffects(run, negate(choice.cost)) : {};
  // Folge nach Gewicht auslosen
  const total = choice.outcomes.reduce((sum, o) => sum + (o.weight ?? 1), 0);
  let roll = nextRandom(run) * total;
  let outcome: Outcome = choice.outcomes[choice.outcomes.length - 1];
  for (const o of choice.outcomes) {
    roll -= o.weight ?? 1;
    if (roll < 0) {
      outcome = o;
      break;
    }
  }
  const gained = outcome.effects ? applyEffects(run, outcome.effects) : {};
  for (const key of Object.keys(gained) as (keyof Effects)[]) changes[key] = (changes[key] ?? 0) + (gained[key] ?? 0);
  const fight =
    outcome.fight === 'nearby' ? enemyForColumn(run.map.nodes[run.node].col, () => nextRandom(run)) : outcome.fight;
  run.event.result = { text: outcome.text, changes, fight };
  return true;
}

/** Schließt das Ereignis: weiter zur Karte oder in den Kampf. */
export function finishEvent(run: RunState): void {
  if (run.status !== 'event' || !run.event?.result) return;
  const fight = run.event.result.fight;
  run.event = null;
  if (fight) {
    run.enemy = fight;
    run.status = 'fighting';
  } else {
    run.status = 'map';
  }
}

export function buyItem(run: RunState, id: ShopItemId): boolean {
  const item = SHOP_ITEMS[id];
  if (run.status !== 'shop' || run.crystals < item.price) return false;
  if (id === 'repair' && run.hull >= maxHull(run)) return false;
  run.crystals -= item.price;
  applyEffects(run, item.effects);
  return true;
}

export function leaveShop(run: RunState): void {
  if (run.status === 'shop') run.status = 'map';
}

/** Ausstattung für den nächsten Kampf: Grundausstattung plus aktueller Zustand. */
export function battleLoadout(run: RunState): Loadout {
  return { ...run.loadout, hull: run.hull, torpedoes: run.torpedoes };
}

export function battleSeed(run: RunState): number {
  return (run.seed + run.jumps * 7919 + run.node * 104729) | 0;
}

/** Übernimmt das Ergebnis eines beendeten Kampfs in den Durchlauf. */
export function resolveBattle(run: RunState, battle: BattleState): void {
  if (run.status !== 'fighting' || battle.outcome === 'ongoing') return;
  if (battle.outcome === 'defeat') {
    run.hull = 0;
    run.status = 'lost';
    return;
  }
  run.lastReward = ENEMY_REWARD[run.enemy ?? ''] ?? 10;
  run.crystals += run.lastReward;
  run.hull = Math.min(battle.player.maxHull, battle.player.hull + run.healAfterWin);
  run.torpedoes = battle.player.torpedoes;
  // Beute: oft etwas Treibstoff aus dem Wrack
  run.lastLoot = {};
  if (nextRandom(run) < 0.6) run.lastLoot.fuel = 1 + (nextRandom(run) < 0.3 ? 1 : 0);
  if (run.lastLoot.fuel) run.fuel += run.lastLoot.fuel;
  const boss = run.map.nodes[run.node].kind === 'boss' && run.enemy === run.map.nodes[run.node].enemy;
  run.enemy = null;
  run.status = boss ? 'won' : 'reward';
}

/** Belohnung nach einem Sieg wählen; danach geht es zurück auf die Karte. */
export function chooseReward(run: RunState, reward: RewardId): void {
  if (run.status !== 'reward') return;
  if (reward === 'repair') run.hull = Math.min(maxHull(run), run.hull + 10);
  else if (reward === 'torpedoes') run.torpedoes += 3;
  else run.crystals += 10;
  run.status = 'map';
}

/** Kristalle, die am Ende des Durchlaufs ins Profil wandern. */
export function payout(run: RunState): number {
  return run.status === 'lost' ? Math.ceil(run.crystals * DEFEAT_SHARE) : run.crystals;
}

/** Wie viele Sprünge bis zum Endgegner nötig sind. */
export const JUMPS_TO_BOSS = COLUMNS - 1;
