import { afterEach, expect, test, vi } from 'vitest';
import { archivedRules, archiveRules, currentGameUrl, finishRoomUrl, finishSaveUrl, resumeFromSearch } from './archive';

afterEach(() => { vi.unstubAllEnvs(); });

test('the current game knows which rules copies the site keeps', () => {
  vi.stubEnv('VITE_ARCHIVE', '');
  vi.stubEnv('VITE_ARCHIVED_RULES', '14,13,x');
  expect(archiveRules()).toBeNull();
  expect(archivedRules()).toEqual([14, 13]);
  vi.stubEnv('VITE_ARCHIVED_RULES', '');
  expect(archivedRules()).toEqual([]);
});

test('addresses into and out of a rules copy', () => {
  vi.stubEnv('BASE_URL', '/warbanners/');
  expect(finishSaveUrl(14, 'a b')).toBe('/warbanners/rules/14/?resume=a%20b');
  expect(finishRoomUrl(14, 'ABCD')).toBe('/warbanners/rules/14/?room=ABCD');
  vi.stubEnv('BASE_URL', '/warbanners/rules/14/');
  vi.stubEnv('VITE_ARCHIVE', '14');
  expect(archiveRules()).toBe(14);
  expect(currentGameUrl()).toBe('/warbanners/');
});

test('the saved match a rules copy is asked to open', () => {
  expect(resumeFromSearch('?resume=m1')).toBe('m1');
  expect(resumeFromSearch('?resume=')).toBeNull();
  expect(resumeFromSearch('')).toBeNull();
  expect(resumeFromSearch(`?resume=${'x'.repeat(101)}`)).toBeNull();
});

// A rules bump must keep a copy of the rules it replaces, or every match begun before it is lost on the next update.
test('archive/rules.json keeps the rules version just before this one', async () => {
  const { readFileSync } = await import('node:fs');
  const { RULES_VERSION } = await import('../engine');
  const list = JSON.parse(readFileSync('archive/rules.json', 'utf8')) as Record<string, string>;
  expect(Object.keys(list)).toContain(String(RULES_VERSION - 1));
  for (const [n, branch] of Object.entries(list)) {
    expect(Number(n)).toBeLessThan(RULES_VERSION);
    expect(branch).toBe(`rules-${n}`);
  }
});
