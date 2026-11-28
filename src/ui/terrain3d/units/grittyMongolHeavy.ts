// The Mongols' own look for two shared foot units, the Swordsman and the Defender, in Gritty only (grittyMongols.ts
// picks them when the Mongols own the unit). Until each is built it is the shared figure.
import type { Kit } from './kit';
import { grittyDefender, grittySwordsman } from './grittyFoot';
import type { FootOpts, Shadow } from './grittyFoot';

export function mongolSwordsman(k: Kit, o: FootOpts): Shadow { return grittySwordsman(k, o); }
export function mongolDefender(k: Kit, o: FootOpts): Shadow { return grittyDefender(k, o); }
