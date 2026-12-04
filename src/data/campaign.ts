// The one place that decides whether a campaign is promoted on the site.
// The top banner, the article sticky bar, the in-article block and the home card all read this.
// Off: nothing renders anywhere (no empty bars, no layout gap).
// On: set active, message (the whole link text), url and endsAt (ISO date). After endsAt it stops
// rendering on its own, at build time and in the browser.

export type Campaign =
  | { active: false }
  | { active: true; message: string; url: string; endsAt: string };

export type LiveCampaign = Extract<Campaign, { active: true }>;

// Come On, Texas ended (Max, 2026-12-04). Off until there is a new campaign to promote.
export const CAMPAIGN: Campaign = { active: false };

export function liveCampaign(c: Campaign, now: Date): LiveCampaign | null {
  if (!c.active) return null;
  const ends = Date.parse(c.endsAt);
  if (Number.isNaN(ends) || now.getTime() >= ends) return null;
  return c;
}

/** The campaign URL tagged with where on the site the click came from. */
export function campaignLink(url: string, ref: string): string {
  const u = new URL(url);
  u.searchParams.set('ref', ref);
  return u.toString();
}
