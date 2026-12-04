import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveCampaign, CAMPAIGN, campaignLink, type Campaign } from '../src/data/campaign.ts';

const running: Campaign = { active: true, message: 'Something on Kickstarter', url: 'https://example.com/p', endsAt: '2026-12-10T00:00:00Z' };

test('an inactive campaign renders nothing', () => {
  assert.equal(liveCampaign({ active: false }, new Date('2026-01-01')), null);
});

test('an active campaign before its end date is live', () => {
  assert.equal(liveCampaign(running, new Date('2026-12-09T23:59:59Z'))?.message, 'Something on Kickstarter');
});

test('an active campaign at or after its end date renders nothing', () => {
  assert.equal(liveCampaign(running, new Date('2026-12-10T00:00:00Z')), null);
  assert.equal(liveCampaign(running, new Date('2027-01-01')), null);
});

test('an end date that does not parse renders nothing (fail closed)', () => {
  assert.equal(liveCampaign({ ...running, endsAt: 'Oct 27-ish' }, new Date('2026-01-01')), null);
});

test('each placement gets its own ref, keeping existing query params', () => {
  assert.equal(campaignLink('https://example.com/p', 'bz-banner'), 'https://example.com/p?ref=bz-banner');
  assert.equal(campaignLink('https://example.com/p?x=1&ref=old', 'bz-home'), 'https://example.com/p?x=1&ref=bz-home');
});

test('the shipped config is off (Come On, Texas has ended)', () => {
  assert.equal(liveCampaign(CAMPAIGN, new Date()), null);
});
