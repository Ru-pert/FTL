// Bedienoberfläche der Sternenkarte: Statusleiste, Infotext zum Knoten, Ereignis- und Händlerfenster.
import type { Effects } from '../data/events';
import { EVENTS } from '../data/events';
import { SHIPS } from '../data/ships';
import { nodePos, NODE_NAMES } from '../render/starmap';
import type { MapNode } from '../sim/map';
import { canAfford, JUMPS_TO_BOSS, payout, type RunState, SHOP_ITEMS, type ShopItemId } from '../sim/run';
import { type Dialog, dialogHtml } from './hud';

const NAMES: Record<keyof Effects, string> = {
  hull: 'Hülle',
  crystals: 'Kristalle',
  fuel: 'Treibstoff',
  torpedoes: 'Torpedos',
};

/** Änderungen als farbige Liste, z. B. „+3 Treibstoff · −8 Kristalle“. */
export function formatChanges(changes: Effects): string {
  const parts = (Object.keys(NAMES) as (keyof Effects)[])
    .filter((k) => changes[k])
    .map((k) => {
      const v = changes[k]!;
      return `<span class="${v > 0 ? 'ok' : 'warn'}">${v > 0 ? '+' : '−'}${Math.abs(v)} ${NAMES[k]}</span>`;
    });
  return parts.join(' · ');
}

function costText(cost: Effects | undefined): string {
  if (!cost) return '';
  return (Object.keys(NAMES) as (keyof Effects)[])
    .filter((k) => cost[k])
    .map((k) => `${cost[k]} ${NAMES[k]}`)
    .join(', ');
}

function statusBar(run: RunState): string {
  const max = run.loadout.maxHull ?? run.hull;
  const pct = Math.round((run.hull / max) * 100);
  const cls = pct <= 30 ? 'low' : pct <= 60 ? 'mid' : '';
  const fuelCls = run.fuel === 0 ? 'warn' : run.fuel <= 2 ? 'hot' : '';
  return `<div class="mapstatus">
    <div class="name">${SHIPS.eisvogel.name}</div>
    <div class="row"><span class="lbl">Hülle</span><div class="bar ${cls}"><i style="width:${pct}%"></i></div><span class="num">${run.hull}/${max}</span></div>
    <div class="row"><span class="lbl">Treibst.</span><span class="${fuelCls}">${run.fuel}</span><span class="lbl">Torpedos</span><span>${run.torpedoes}</span></div>
    <div class="row"><span class="lbl">Kristalle</span><span class="crystal">${run.crystals}</span></div>
  </div>`;
}

function eventDialog(run: RunState): Dialog | null {
  const def = EVENTS.find((e) => e.id === run.event?.id);
  if (!def || !run.event) return null;
  const result = run.event.result;
  if (!result) {
    return {
      title: def.title.toUpperCase(),
      cls: 'hot',
      wide: true,
      lines: [def.text],
      buttons: def.choices.map((c, i) => {
        const cost = costText(c.cost);
        const ok = canAfford(run, c.cost);
        return {
          label: `${c.label}${cost && !c.label.includes('Kristalle') ? `<br><span class="dim">kostet ${cost}</span>` : ''}${ok ? '' : '<br><span class="warn">nicht genug</span>'}`,
          act: 'event',
          id: String(i),
          disabled: !ok,
        };
      }),
    };
  }
  const changes = formatChanges(result.changes);
  return {
    title: def.title.toUpperCase(),
    cls: 'hot',
    wide: true,
    lines: [result.text, ...(changes ? [changes] : result.fight ? [] : ['<span class="dim">Keine Veränderung.</span>'])],
    buttons: [{ label: result.fight ? 'Zum Kampf' : 'Weiter', act: 'eventdone' }],
  };
}

function shopDialog(run: RunState): Dialog {
  const max = run.loadout.maxHull ?? run.hull;
  return {
    title: 'HÄNDLER',
    cls: 'ok',
    wide: true,
    lines: [
      'Ein Handelsposten am Rand des Sprungpunkts. Bezahlt wird in Kristallen, die du sonst mit nach Hause nimmst.',
      `Du hast <span class="crystal">${run.crystals} Kristalle</span>.`,
    ],
    buttons: [
      ...(Object.keys(SHOP_ITEMS) as ShopItemId[]).map((id) => {
        const item = SHOP_ITEMS[id];
        const full = id === 'repair' && run.hull >= max;
        return {
          label: `${item.name} · ${item.price}<br><span class="dim">${full ? 'Hülle ist heil' : item.text}</span>`,
          act: 'shopbuy',
          id,
          disabled: run.crystals < item.price || full,
        };
      }),
      { label: 'Weiterfliegen', act: 'shopleave' },
    ],
  };
}

function endDialog(run: RunState): Dialog | null {
  if (run.status !== 'lost') return null;
  return {
    title: 'NIEDERLAGE',
    cls: 'warn',
    lines: ['Dein Schiff hat es nicht geschafft.', `Du behältst ${payout(run)} von ${run.crystals} Kristallen.`],
    buttons: [{ label: 'Zur Heimatbasis', act: 'home' }],
  };
}

export function renderMapHud(run: RunState, hover: MapNode | null, message: string | null): string {
  let html = statusBar(run);
  html += `<div class="maptitle"><div class="hot">SEKTOR 1 · ${run.map.name.toUpperCase()}</div><div class="dim">Sprung ${run.jumps} von ${JUMPS_TO_BOSS} · Ziel ganz rechts</div></div>`;
  html += `<div class="maphint dim">Klicke ein <span class="hot">gelb markiertes</span> Ziel, um zu springen. Jeder Sprung kostet 1 Treibstoff.</div>`;
  html += `<div class="legend">
    <span><i class="lg fight"></i>Kampf</span><span><i class="lg event"></i>Ereignis</span>
    <span><i class="lg shop"></i>Händler</span><span><i class="lg boss"></i>Endgegner</span></div>`;

  if (hover && run.status === 'map') {
    const p = nodePos(hover, run.map.columns);
    const enemy = hover.kind === 'boss' && hover.enemy ? `<br><span class="warn">${SHIPS[hover.enemy].name}</span>` : '';
    const visited = run.visited.includes(hover.id) ? '<br><span class="dim">besucht</span>' : '';
    html += `<div class="tooltip" style="left:${Math.round(p.x / 1.5)}px; top:${Math.round(p.y / 1.5) + 14}px">${NODE_NAMES[hover.kind]}${enemy}${visited}</div>`;
  }
  const note = message ?? run.notice;
  if (note) html += `<div class="message mapmsg">${note}</div>`;

  const dialog =
    run.status === 'event' ? eventDialog(run) : run.status === 'shop' ? shopDialog(run) : endDialog(run);
  if (dialog) html += dialogHtml(dialog);
  return html;
}
