import {expect, it} from 'vitest';
import {claudeQuota, codexQuota} from './quota.ts';

it('reads the selected Claude profile only, preserving zero and missing windows', () => {
  const cachedUsageUtilization = {
    fetchedAtMs: 123,
    accountUuid: 'one',
    utilization: {
      five_hour: {utilization_precise: 0, resets_at: '2026-12-13T15:30:00.799002+00:00'},
      seven_day: null,
    },
  };
  expect(claudeQuota({oauthAccount: {accountUuid: 'two'}, cachedUsageUtilization})).toBeNull();
  expect(claudeQuota({oauthAccount: {accountUuid: 'one'}, cachedUsageUtilization})).toEqual({
    fiveHour: {used: 0, resetsAt: 1797175800},
    week: null,
    fetchedAt: 123,
  });
});
it('uses Codex window duration, not order or whichever is closest to running out', () => {
  const snapshot = {
    primary: {windowDurationMins: 10080, usedPercent: 99, resetsAt: 500},
    secondary: {windowDurationMins: 300, usedPercent: 3, resetsAt: 200},
  };
  expect(codexQuota({rateLimitsByLimitId: {codex: snapshot}})).toMatchObject({
    fiveHour: {used: 3, resetsAt: 200},
    week: {used: 99, resetsAt: 500},
  });
  expect(codexQuota({rateLimits: {primary: {windowDurationMins: 60, usedPercent: 99}}})).toBeNull();
});
