import { describe, expect, it } from 'vitest';
import { EVENTS } from '../data/events';
import { SHIPS } from '../data/ships';
import { buyModule, loadoutFromProfile, newProfile, parseProfile } from '../meta/profile';
import { createBattle, step, TICK_RATE } from './battle';
import { COLUMNS, ENEMY_POOLS, generateMap } from './map';
import {
  battleLoadout,
  battleSeed,
  buyItem,
  chooseEventOption,
  chooseReward,
  EMERGENCY_JUMP_DAMAGE,
  finishEvent,
  jumpTo,
  leaveShop,
  payout,
  reachable,
  resolveBattle,
  type RunState,
  START_FUEL,
  startRun,
} from './run';

function begin(seed = 5, profile = newProfile()): RunState {
  const { loadout, healAfterWin } = loadoutFromProfile(profile);
  return startRun(seed, loadout, healAfterWin);
}

/** Beendet den laufenden Kampf sofort mit dem gewünschten Ausgang. */
function finishFight(run: RunState, outcome: 'victory' | 'defeat'): void {
  const battle = createBattle(battleSeed(run), battleLoadout(run), run.enemy!);
  battle.outcome = outcome;
  resolveBattle(run, battle);
}

describe('Sternenkarte', () => {
  it('ist bei gleichem Startwert gleich und sonst verschieden', () => {
    expect(JSON.stringify(generateMap(7))).toBe(JSON.stringify(generateMap(7)));
    expect(JSON.stringify(generateMap(7))).not.toBe(JSON.stringify(generateMap(8)));
  });

  for (const seed of [1, 2, 3, 42, 99, 1234]) {
    it(`Startwert ${seed}: jeder Knoten ist erreichbar und führt zum Endgegner`, () => {
      const map = generateMap(seed);
      const start = map.nodes.find((n) => n.kind === 'start')!;
      const boss = map.nodes.find((n) => n.kind === 'boss')!;
      expect(start.col).toBe(0);
      expect(boss.col).toBe(COLUMNS - 1);
      // vorwärts vom Start
      const seen = new Set([start.id]);
      const queue = [start.id];
      while (queue.length) for (const l of map.nodes[queue.shift()!].links) if (!seen.has(l)) (seen.add(l), queue.push(l));
      expect(seen.size).toBe(map.nodes.length);
      // jeder Knoten außer dem Endgegner hat einen Weg nach vorn
      for (const n of map.nodes) {
        if (n.kind !== 'boss') expect(n.links.length).toBeGreaterThan(0);
        for (const l of n.links) expect(map.nodes[l].col).toBe(n.col + 1);
      }
      expect(map.nodes.some((n) => n.kind === 'shop' && n.col >= 3 && n.col <= 5)).toBe(true);
      for (const n of map.nodes.filter((n) => n.kind === 'fight')) {
        expect(ENEMY_POOLS[n.col]).toContain(n.enemy);
      }
    });
  }
});

describe('Sprünge', () => {
  it('nur zu verbundenen Knoten, jeder Sprung kostet Treibstoff', () => {
    const run = begin();
    expect(run.fuel).toBe(START_FUEL);
    const far = run.map.nodes.find((n) => n.col === 3)!;
    expect(jumpTo(run, far.id)).toBe(false);
    const target = reachable(run)[0];
    expect(jumpTo(run, target)).toBe(true);
    expect(run.fuel).toBe(START_FUEL - 1);
    expect(run.node).toBe(target);
  });

  it('ohne Treibstoff gibt es einen Notsprung, der Hülle kostet', () => {
    const run = begin();
    run.fuel = 0;
    const hull = run.hull;
    jumpTo(run, reachable(run)[0]);
    expect(run.hull).toBe(hull - EMERGENCY_JUMP_DAMAGE);
    expect(run.notice).toContain('Notsprung');
  });

  it('ein Kampfknoten startet einen Kampf gegen den eingetragenen Gegner', () => {
    const run = begin();
    const fightNode = reachable(run).map((id) => run.map.nodes[id]).find((n) => n.kind === 'fight');
    if (!fightNode) return;
    jumpTo(run, fightNode.id);
    expect(run.status).toBe('fighting');
    expect(run.enemy).toBe(fightNode.enemy);
  });
});

describe('Ereignisse', () => {
  it('jedes Ereignis hat gültige Wahlmöglichkeiten und Gegner', () => {
    for (const e of EVENTS) {
      expect(e.choices.length).toBeGreaterThan(1);
      for (const c of e.choices) {
        expect(c.outcomes.length).toBeGreaterThan(0);
        for (const o of c.outcomes) if (o.fight && o.fight !== 'nearby') expect(SHIPS[o.fight]).toBeDefined();
      }
    }
  });

  it('eine Wahl wendet Kosten und Folgen an; zu teure Wahlen sind gesperrt', () => {
    const run = begin();
    run.status = 'event';
    run.event = { id: 'tankhaendler', result: null };
    run.crystals = 5;
    expect(chooseEventOption(run, 0)).toBe(false);
    run.crystals = 20;
    expect(chooseEventOption(run, 0)).toBe(true);
    expect(run.crystals).toBe(12);
    expect(run.fuel).toBe(START_FUEL + 3);
    expect(run.event.result?.changes).toEqual({ crystals: -8, fuel: 3 });
    finishEvent(run);
    expect(run.status).toBe('map');
  });

  it('eine Folge mit Kampf führt in den Kampf', () => {
    const run = begin();
    run.status = 'event';
    run.event = { id: 'maut', result: null };
    chooseEventOption(run, 1);
    expect(run.event?.result?.fight).toBeTruthy();
    finishEvent(run);
    expect(run.status).toBe('fighting');
    expect(SHIPS[run.enemy!]).toBeDefined();
  });

  it('Schaden aus einem Ereignis kann das Schiff zerstören', () => {
    const run = begin();
    run.hull = 2;
    run.status = 'event';
    run.event = { id: 'sonnensturm', result: null };
    chooseEventOption(run, 1);
    expect(run.status).toBe('lost');
  });
});

describe('Händler', () => {
  it('verkauft gegen Kristalle und lässt sich verlassen', () => {
    const run = begin();
    run.status = 'shop';
    run.crystals = 20;
    expect(buyItem(run, 'fuel')).toBe(true);
    expect(run.fuel).toBe(START_FUEL + 2);
    expect(buyItem(run, 'torpedoes')).toBe(true);
    expect(buyItem(run, 'fuel')).toBe(false);
    expect(run.crystals).toBe(5);
    expect(buyItem(run, 'repair')).toBe(false); // Hülle ist voll
    leaveShop(run);
    expect(run.status).toBe('map');
  });
});

describe('Durchlauf', () => {
  it('nach einem Sieg gibt es Kristalle und eine Belohnung, dann geht es zurück auf die Karte', () => {
    const run = begin();
    run.status = 'fighting';
    run.enemy = 'schrotthai';
    finishFight(run, 'victory');
    expect(run.crystals).toBe(11);
    expect(run.status).toBe('reward');
    chooseReward(run, 'crystals');
    expect(run.crystals).toBe(21);
    expect(run.status).toBe('map');
  });

  it('bei einer Niederlage bleibt die Hälfte der Kristalle', () => {
    const run = begin();
    run.crystals = 31;
    run.status = 'fighting';
    run.enemy = 'rostwespe';
    finishFight(run, 'defeat');
    expect(run.status).toBe('lost');
    expect(payout(run)).toBe(16);
  });

  it('lässt sich bis zum Endgegner durchspielen', () => {
    for (const seed of [3, 11, 27]) {
      const run = begin(seed);
      run.loadout.maxHull = 999;
      run.hull = 999;
      let guard = 0;
      while (run.status !== 'won' && run.status !== 'lost' && guard++ < 50) {
        if (run.status === 'map') jumpTo(run, reachable(run)[0]);
        else if (run.status === 'fighting') finishFight(run, 'victory');
        else if (run.status === 'reward') chooseReward(run, 'torpedoes');
        else if (run.status === 'shop') leaveShop(run);
        else if (run.status === 'event') {
          if (!run.event!.result) {
            const def = EVENTS.find((e) => e.id === run.event!.id)!;
            const index = def.choices.findIndex((c) => !c.cost);
            chooseEventOption(run, index);
          } else finishEvent(run);
        }
      }
      expect(run.status).toBe('won');
      expect(run.jumps).toBe(COLUMNS - 1);
    }
  });

  it('alle Gegner lassen sich aufstellen und kämpfen ohne Fehler', () => {
    for (const enemy of ['rostwespe', 'schrotthai', 'giftwespe', 'rudelfuehrer', 'eisenrochen']) {
      const battle = createBattle(3, 'eisvogel', enemy);
      for (let i = 0; i < 20 * TICK_RATE; i++) step(battle);
      expect(battle.tick).toBeGreaterThan(0);
    }
  });
});

describe('Homebase', () => {
  it('Ausbau kostet Kristalle und verbessert die Startausrüstung', () => {
    const profile = newProfile();
    expect(buyModule(profile, 'werft')).toBe(false);
    profile.crystals = 200;
    expect(buyModule(profile, 'werft')).toBe(true);
    expect(buyModule(profile, 'waffen')).toBe(true);
    expect(buyModule(profile, 'waffen')).toBe(true);
    expect(profile.crystals).toBe(200 - 20 - 25 - 60);
    const { loadout } = loadoutFromProfile(profile);
    expect(loadout.maxHull).toBe(35);
    expect(loadout.torpedoes).toBe(9);
    expect(loadout.weapons?.[0]).toBe('drillingslaser');
  });

  it('ein Modul lässt sich nicht über die höchste Stufe ausbauen', () => {
    const profile = newProfile();
    profile.crystals = 1000;
    expect(buyModule(profile, 'reaktor')).toBe(true);
    expect(buyModule(profile, 'reaktor')).toBe(true);
    expect(buyModule(profile, 'reaktor')).toBe(false);
  });

  it('die zweite Schildschicht kommt im Kampf an', () => {
    const profile = newProfile();
    profile.modules.schild = 2;
    profile.modules.reaktor = 2;
    const battle = createBattle(1, loadoutFromProfile(profile).loadout, 'rostwespe');
    expect(battle.player.systems.shields.level).toBe(4);
    expect(battle.player.shieldLayers).toBe(2);
  });

  it('beschädigte oder fremde Spielstände werden abgewiesen oder bereinigt', () => {
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile({ version: 2 })).toBeNull();
    const fixed = parseProfile({ version: 1, crystals: -5, modules: { werft: 99 } });
    expect(fixed?.crystals).toBe(0);
    expect(fixed?.modules.werft).toBe(3);
  });
});
