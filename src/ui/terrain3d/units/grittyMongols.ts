// The shared units' Mongol looks in Gritty: when the Mongols own a unit that either side can build, figures.ts builds
// it from here instead of GRITTY_TOON_BUILDERS. Bright never reads the faction. The Knight picks its own Mongol figure
// in grittyRiders.ts (grittyKnight); the Catapult and the Sellsword keep one look for both sides.
import type { Kit } from './kit';
import type { Look, Wear } from './parts';
import { mongolSpearman, mongolWarrior } from './grittyMongolFoot';
import { mongolDefender, mongolSwordsman } from './grittyMongolHeavy';
import { mongolArcher, mongolHorseman } from './grittyMongolRanged';

type Build = (k: Kit, o: { look: Look; wear: Wear }) => { rx: number; rz: number; x: number };

/** The shared unit types with a Mongol look of their own in Gritty. */
export const MONGOL_GRITTY_BUILDERS: Readonly<Record<'warrior' | 'spearman' | 'swordsman' | 'defender' | 'archer' | 'horseman', Build>> = {
  warrior: mongolWarrior, spearman: mongolSpearman, swordsman: mongolSwordsman, defender: mongolDefender,
  archer: mongolArcher, horseman: mongolHorseman,
};
