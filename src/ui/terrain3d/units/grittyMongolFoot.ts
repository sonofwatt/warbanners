// The Mongols' own look for two shared foot units, the Warrior and the Spearman, in Gritty only (grittyMongols.ts
// picks them when the Mongols own the unit). Until each is built it is the shared figure.
import type { Kit } from './kit';
import { grittySpearman, grittyWarrior } from './grittyFoot';
import type { FootOpts, Shadow } from './grittyFoot';

export function mongolWarrior(k: Kit, o: FootOpts): Shadow { return grittyWarrior(k, o); }
export function mongolSpearman(k: Kit, o: FootOpts): Shadow { return grittySpearman(k, o); }
