// Old rules copies. A phone applies a waiting update whenever the game is closed and opened again (iPhones close it
// in the background often), and a match is replayed under the rules it began with. So the site keeps a copy of the
// game for each recent older rules version, built under rules/<n>/, where a match begun before a rules change can be
// finished. The versions kept are listed in archive/rules.json, and the deploy builds each from its own branch.
// Everything here reads the build's settings when called, never when the module loads.

const env = (): Record<string, unknown> => import.meta.env as unknown as Record<string, unknown>;

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
};

// The rules version this build keeps for finishing old matches, or null in the current game.
export function archiveRules(): number | null {
  return num(env().VITE_ARCHIVE);
}

// In the current game: the older rules versions the site still has a copy of.
export function archivedRules(): number[] {
  const raw = env().VITE_ARCHIVED_RULES;
  if (typeof raw !== 'string') return [];
  return raw.split(',').map(num).filter((n): n is number => n !== null);
}

const base = (): string => {
  const b = env().BASE_URL;
  return typeof b === 'string' && b !== '' ? b : '/';
};

// Where a saved match from older rules is finished: that rules copy, told which match to open.
export function finishSaveUrl(rules: number, id: string): string {
  return `${base()}rules/${rules}/?resume=${encodeURIComponent(id)}`;
}

// Where an online match from older rules is finished.
export function finishRoomUrl(rules: number, code: string): string {
  return `${base()}rules/${rules}/?room=${encodeURIComponent(code)}`;
}

// From a rules copy, the address of the current game.
export function currentGameUrl(): string {
  return base().replace(/rules\/\d+\/$/, '');
}

// The saved match a rules copy was asked to open (?resume=<id>), or null.
export function resumeFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get('resume');
  return id === null || id.trim() === '' || id.length > 100 ? null : id;
}
