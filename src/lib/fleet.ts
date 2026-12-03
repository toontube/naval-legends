// Fleet builder logic for /tin-cans-and-titans/fleet/. Pure functions: the catalog is passed in, so tests run under plain node.
// Prototype numbers: the points cap is ours, not in Drachinifel's rules yet.
export const FLEET_CAP = 30;
// Set 01 prints one card per ship, so a fleet holds at most one copy of each ship.
export const SHIP_COPIES = 1;

export const NATIONS = ['USA', 'UK', 'Germany', 'Japan'] as const;
export type Nation = (typeof NATIONS)[number];
export type Side = 'Allied' | 'Axis';
export type Pick = Side | Nation;
export const PICKS: Pick[] = ['Allied', 'Axis', ...NATIONS];
export const SIDE_OF: Record<Nation, Side> = { USA: 'Allied', UK: 'Allied', Germany: 'Axis', Japan: 'Axis' };
export const FLAG_NATION: Record<string, Nation> = { us: 'USA', uk: 'UK', de: 'Germany', jp: 'Japan' };

export type Entry = { id: string; kind: 'ship' | 'special'; name: string; nation: Nation | 'Universal'; cost: number | null; max: number; text: string };
export type Fleet = { pick: Pick; counts: Record<string, number> };

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const specialId = (nation: string, name: string) => `${slug(nation)}-${slug(name)}`;

export const isAvailable = (e: Entry, pick: Pick) =>
  e.nation === 'Universal' || e.nation === pick || SIDE_OF[e.nation] === pick;

export const available = (catalog: Entry[], pick: Pick) => catalog.filter((e) => isAvailable(e, pick));

export function add(catalog: Entry[], f: Fleet, id: string, by = 1): Fleet {
  const e = catalog.find((x) => x.id === id);
  if (!e || !isAvailable(e, f.pick)) return f;
  const n = Math.max(0, Math.min(e.max, (f.counts[id] ?? 0) + by));
  const counts = { ...f.counts };
  if (n) counts[id] = n; else delete counts[id];
  return { ...f, counts };
}

// Changing side drops cards the new side can't use.
export const setPick = (catalog: Entry[], f: Fleet, pick: Pick): Fleet =>
  parse(catalog, encode({ pick, counts: f.counts }));

export const cost = (catalog: Entry[], f: Fleet) =>
  Object.entries(f.counts).reduce((t, [id, n]) => t + (catalog.find((e) => e.id === id)?.cost ?? 0) * n, 0);

export const count = (catalog: Entry[], f: Fleet, kind: Entry['kind']) =>
  Object.entries(f.counts).reduce((t, [id, n]) => t + (catalog.find((e) => e.id === id)?.kind === kind ? n : 0), 0);

// URL params: ?side=Allied&c=uss-iowa.1,usa-cxam-radar.2
export function encode(f: Fleet): string {
  const c = Object.entries(f.counts).map(([id, n]) => `${id}.${n}`).join(',');
  return new URLSearchParams(c ? { side: f.pick, c } : { side: f.pick }).toString();
}

// Boundary: anything from a shared link is checked here, unknown ids dropped and counts clamped.
export function parse(catalog: Entry[], query: string): Fleet {
  const p = new URLSearchParams(query);
  const pick = (PICKS as string[]).includes(p.get('side') ?? '') ? (p.get('side') as Pick) : 'Allied';
  let f: Fleet = { pick, counts: {} };
  for (const part of (p.get('c') ?? '').split(',')) {
    const m = part.match(/^([a-z0-9-]+)\.(\d{1,2})$/);
    if (m) f = add(catalog, f, m[1], +m[2]);
  }
  return f;
}

export function toText(catalog: Entry[], f: Fleet, url: string): string {
  const line = (e: Entry) => `${f.counts[e.id]}x ${e.name}${e.kind === 'ship' ? ` (cost ${e.cost})` : ` [${e.nation}]`}`;
  const inFleet = catalog.filter((e) => f.counts[e.id]);
  const ships = inFleet.filter((e) => e.kind === 'ship'), specials = inFleet.filter((e) => e.kind === 'special');
  return [
    `TIN CANS & TITANS fleet (prototype) · ${f.pick}`,
    `Ship cost ${cost(catalog, f)} of ${FLEET_CAP} (prototype cap)`,
    '',
    `Ships (${count(catalog, f, 'ship')})`,
    ...ships.map(line),
    '',
    `Special cards (${count(catalog, f, 'special')})`,
    ...specials.map(line),
    '',
    url,
  ].join('\n');
}
