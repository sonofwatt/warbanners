// The Mongols' own look for the shared Archer and Horseman, in Gritty only (grittyMongols.ts picks them when the
// Mongols own the unit). Until each is built it is the shared figure.
import type { Kit } from './kit';
import { grittyArcher } from './grittySpecials';
import type { SpecialOpts } from './grittySpecials';
import { grittyHorseman } from './grittyRiders';
import type { RiderOpts } from './grittyRiders';

type Shadow = { rx: number; rz: number; x: number };
export function mongolArcher(k: Kit, o: SpecialOpts): Shadow { return grittyArcher(k, o); }
export function mongolHorseman(k: Kit, o: RiderOpts): Shadow { return grittyHorseman(k, o); }
