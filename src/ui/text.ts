// Every word the player reads. Names are ours; blurbs are one plain sentence each and follow docs/rules/stage1-rules.md.
import { CONFIG, FACTIONS, UNITS, buildingTech, factionUnits, harvestTech, roadTech, unitTech, wallsTech } from '../engine';
import type {
  AbilityId, BranchId, BuildingId, DeedId, FactionId, HeroTraitId, ItemId, Resource, RewardId, TechId, Terrain, Trait,
  TreasureOutcome, UnitTypeId,
} from '../engine';
import type { DigestLine } from '../app/digest';
import type { AiLevel } from '../ai/types';

type Entry = { name: string; blurb: string };

const H = CONFIG.heroes;
const heroTrait: Record<HeroTraitId, Entry> = {
  fierce: { name: 'Fierce', blurb: `+${H.fierceAtk} attack and +${H.fierceHp} health. Earned by fighting.` },
  tireless: { name: 'Tireless', blurb: `+${H.tirelessMove} movement. Earned by marching far.` },
  hardy: { name: 'Hardy', blurb: `+${H.hardyDef} defence. Earned by being hurt and healed.` },
  watchful: { name: 'Watchful', blurb: `Sees ${H.watchfulSight} tile farther and takes ${H.agilityCut} less damage when struck back, never below 1. Earned by resting.` },
};
const deed: Record<DeedId, string> = { fight: 'Fighting', march: 'Marching', survive: 'Surviving', rest: 'Resting' };
const item: Record<ItemId, Entry> = { draught: { name: 'Battle draught', blurb: 'Drink it once to make one more attack this turn.' } };
const treasure: Record<TreasureOutcome, string> = {
  gold: 'Gold', explore: 'A lookout', unit: 'A warrior joins', relic: 'A relic', draught: 'A battle draught',
  map: 'A treasure map', mercenary: 'A sellsword joins',
};

const unit: Record<UnitTypeId, Entry> = {
  warrior: { name: 'Warrior', blurb: 'A cheap foot soldier with no special talents.' },
  spearman: { name: 'Spearman', blurb: 'A foot soldier who strikes back harder when attacked.' },
  swordsman: { name: 'Swordsman', blurb: 'A sturdy fighter who can attack twice each turn.' },
  defender: { name: 'Defender', blurb: 'A shield-bearer with a very high defence and a weak attack.' },
  archer: { name: 'Archer', blurb: 'Shoots enemies up to two tiles away and sees two tiles around.' },
  horseman: { name: 'Horseman', blurb: 'A fast rider who keeps their remaining movement after attacking.' },
  knight: { name: 'Knight', blurb: 'A strong, fast rider who gets another attack after every kill.' },
  catapult: { name: 'Catapult', blurb: 'Throws rocks three tiles, hurting the target and the enemy units beside it, but cannot attack after moving.' },
  hoplite: { name: 'Hoplite', blurb: 'A Spartan spear fighter whose defence grows with each other Hoplite beside it, up to 2.' },
  kingsGuard: { name: "King's Guard", blurb: 'The Spartan champion, a mighty fighter whose attack does not weaken as it is hurt.' },
  piper: { name: 'Piper', blurb: 'A Spartan helper who heals friends, taunts enemies and keeps friends beside it from being lured.' },
  scout: { name: 'Krypteia Scout', blurb: 'A fast, fragile Spartan who sees two tiles away and is seen by enemies only from the next tile.' },
  horseArcher: { name: 'Horse Archer', blurb: 'A Mongol rider who shoots two tiles away and keeps moving after attacking.' },
  khansGuard: { name: "Khan's Guard", blurb: 'The Mongol champion, a fast rider who attacks again after every kill and strengthens riders beside it.' },
  skyCaller: { name: 'Sky Caller', blurb: 'A Mongol helper who heals friends, speeds up riders beside it and blinds enemies with a dust storm.' },
  camp: { name: 'Camp', blurb: 'A Mongol camp that cannot attack but can train one unit each turn onto a free tile beside it.' },
  skirmisher: { name: 'Skirmisher', blurb: 'A quick fighter who strikes hard up close and, once Archery is known, shoots or makes a Dash-strike from two tiles away.' },
  woodlandHunter: { name: 'Woodland Hunter', blurb: 'A patient archer who shoots three tiles from a forest when it has not moved and a friend spots the target.' },
  warChief: { name: 'War Chief', blurb: 'The Woodland Nations champion, a hard fighter with a gunstock war club who strikes twice each turn.' },
  smokeKeeper: { name: 'Smoke Keeper', blurb: 'A Woodland helper who heals friends, guides them past enemies and hides them in smoke.' },
  trapper: { name: 'Trapper', blurb: 'A woodsman who hides snares that hurt and stop the enemies who step on them.' },
  sellsword: { name: 'Sellsword', blurb: `A wandering fighter for hire who joins whoever finds it, already ${heroTrait[CONFIG.treasure.mercenaryTrait].name}.` },
};

const trait: Record<Trait, Entry> = {
  steadfast: { name: 'Steadfast', blurb: 'Strikes back harder than usual when attacked.' },
  doubleStrike: { name: 'Double strike', blurb: 'Can attack twice each turn.' },
  retreat: { name: 'Retreat', blurb: 'Keeps its remaining movement after attacking.' },
  chain: { name: 'Chain', blurb: 'Each turn starts with momentum. A kill costs momentum by the kind of unit killed and gives one more attack this turn. An attack it lacks the momentum for does 1 less damage per missing point and ends the chain, as does a kill that earns a hero trait.' },
  splash: { name: 'Splash', blurb: 'Enemy units beside the target take half the damage the target takes.' },
  siege: { name: 'Siege', blurb: 'Cannot attack after moving or move after attacking, and never strikes back.' },
  mounted: { name: 'Mounted', blurb: 'Counts as a rider for the rules that mention riders.' },
  phalanx: { name: 'Phalanx', blurb: 'Gains 1 defence for each friendly Hoplite beside it, up to 2.' },
  unbowed: { name: 'Unbowed', blurb: 'Its attack is not weakened by lost health.' },
  hidden: { name: 'Hidden', blurb: 'Enemies see it only from the tile next to it.' },
  noCityCapture: { name: 'No city capture', blurb: 'Cannot capture cities. It can still capture villages.' },
  steady: { name: 'Steady', blurb: 'Friendly units beside it cannot be lured away.' },
  inspire: { name: 'Inspire', blurb: 'Friendly riders beside it have 1 more attack.' },
  camp: { name: 'Camp', blurb: 'Cannot attack, but can train units.' },
  pathfinder: { name: 'Pathfinder', blurb: 'May end a move on one unexplored tile, but its turn ends there. Other units never step into unexplored land.' },
  heal: { name: 'Heal', blurb: 'Can heal a hurt friendly unit beside it.' },
  taunt: { name: 'Taunt', blurb: 'Can force an enemy within 2 tiles to attack only Hoplites, when any are in its reach.' },
  hasten: { name: 'Hasten', blurb: 'Can give a friendly rider beside it one extra tile of movement.' },
  dustStorm: { name: 'Dust storm', blurb: 'Can blind enemies near a tile within 2, so they give their owner no vision and attack only from next door.' },
  bow: { name: 'Bow', blurb: 'Once Archery is known, shoots from two tiles away for 70% of an Archer\'s damage.' },
  agile: { name: 'Agile', blurb: 'Takes 1 less damage from every counter-attack.' },
  ambush: { name: 'Ambush', blurb: 'When it attacks while hidden from its target, it has 1 more attack and is not struck back.' },
  dashStrike: { name: 'Dash-strike', blurb: 'Shoots an enemy two tiles away, charges in past its shields and returns to where it started.' },
  forestEye: { name: 'Forest eye', blurb: 'On a forest, if it has not moved or attacked, it shoots one tile farther at a target a friend can see.' },
  noMountainRange: { name: 'No mountain range', blurb: 'Gets no longer reach on a mountain.' },
  guide: { name: 'Guide', blurb: 'Can let a friendly unit beside it move past enemies without being stopped by them.' },
  smoke: { name: 'Smoke', blurb: 'Can hide friends on and around a tile within 2 in smoke.' },
  snare: { name: 'Snare', blurb: 'Can hide a snare beside it that hurts and stops the first enemy to step on it.' },
};

const ability: Record<AbilityId, Entry> = {
  heal: { name: 'Heal', blurb: `Restores ${CONFIG.abilityHeal} health to a hurt friendly unit beside it.` },
  taunt: { name: 'Taunt', blurb: 'Forces an enemy within 2 tiles to attack only Hoplites, when any are in its reach, until its owner next turn ends.' },
  hasten: { name: 'Hasten', blurb: 'Gives a friendly rider beside it one extra tile of movement this turn.' },
  dustStorm: { name: 'Dust storm', blurb: 'Blinds the enemies on and around a tile within 2, so they give no vision and attack only from next door, until their owner next turn ends.' },
  guide: { name: 'Guide', blurb: 'A friendly unit beside it ignores enemy engagement for the rest of this turn.' },
  smoke: { name: 'Smoke', blurb: 'Veils the friends on and around a tile within 2 until the end of their owner\'s next turn.' },
  snare: { name: 'Snare', blurb: 'Hides a snare on a free tile beside it. An enemy that steps on it takes damage and stops.' },
};

const reward: Record<RewardId, Entry> = {
  gold: { name: 'Gold', blurb: `Take ${CONFIG.rewardGold} gold now.` },
  scout: { name: 'Scouting', blurb: `Explore every tile within ${CONFIG.rewardScoutRadius} of this city.` },
  borders: { name: 'Wider borders', blurb: `This city's territory grows to ${CONFIG.rewardBorderRadius} tiles around it.` },
  barracks: { name: 'Barracks', blurb: `This city can support ${CONFIG.rewardCapacity} more units.` },
  income: { name: 'Income', blurb: `This city earns ${CONFIG.rewardIncome} more gold every turn.` },
  growth: { name: 'Growth', blurb: `This city gains ${CONFIG.rewardGrowth} growth points now.` },
  champion: { name: 'Champion', blurb: "Your faction's champion unit appears in this city." },
  support: { name: 'Support', blurb: "Your faction's support unit appears in this city." },
};

const pct = (x: number): number => Math.round(100 * x);

// Both trees' techs (the rules 7 names stay for the provenance replays).
const tech: Record<TechId, string> = {
  foraging: 'Foraging', farming: 'Farming', markets: 'Markets', riding: 'Riding', roads: 'Roads', chivalry: 'Chivalry',
  hunting: 'Hunting', forestry: 'Forestry', engineering: 'Engineering', bronze: 'Bronze', shieldwork: 'Shieldwork', smithing: 'Smithing',
  defence: 'Defence', walls: 'Walls', orchards: 'Orchards', plantations: 'Plantations',
  trapping: 'Trapping', archery: 'Archery', siege: 'Siege', logging: 'Logging', milling: 'Milling',
  prospecting: 'Prospecting', spears: 'Spears', mining: 'Mining', foundry: 'Foundry',
  gathering: 'Gathering', granary: 'Granary', fishing: 'Fishing', boats: 'Boats',
};
// rules 8: a faction's own name for a tech. The Spartans build no walls; for them the walls tech is Deep stores.
// rules 11: the Woodland Nations' walls are a Palisade.
const techFor: Partial<Record<FactionId, Partial<Record<TechId, string>>>> = { spartans: { walls: 'Deep stores' }, woodland: { walls: 'Palisade' } };
const branch: Record<BranchId, string> = { orchards: 'Orchards', hunting: 'Hunting', mountains: 'Mountains', plains: 'Plains', waters: 'Waters' };
const building: Record<BuildingId, string> = {
  farm: 'Farm', lumberCamp: 'Lumber camp', mine: 'Mine', market: 'Market',
  orchard: 'Orchard', plantation: 'Plantation', lumberMill: 'Lumber mill', foundry: 'Foundry', granary: 'Granary',
  fishery: 'Fishing boat',   // rules 12
};
const resource: Record<Resource, string> = { orchard: 'Fruit', cropland: 'Wild grain', game: 'Game', ore: 'Ore', jewels: 'Jewels', fish: 'Fish' };
// The harvest command for each resource (ore has none: it is mined).
const harvestVerb: Record<Resource, string> = {
  orchard: 'Harvest fruit', cropland: 'Harvest wild grain', game: 'Trap game', ore: 'Harvest ore', jewels: 'Gather jewels', fish: 'Catch fish',
};
const terrain: Record<Terrain, string> = { field: 'Field', forest: 'Forest', mountain: 'Mountain', water: 'Water' };
const faction: Record<FactionId, string> = { spartans: 'Spartans', mongols: 'Mongols', woodland: 'Woodland Nations' };

const reason: Record<string, string> = {
  'not enough gold': 'Not enough gold',
  'missing tech': 'You have not researched what this needs',
  'city is at capacity': 'This city cannot support another unit',
  'city tile is occupied': 'A unit is standing on the city',
  'cannot train that': 'Your people cannot train that',
  'not your territory': 'Not in your territory',
  'nothing to harvest': 'Nothing here to harvest',
  'already built': 'Something is already built here',
  'wrong tile': 'This does not fit on this tile',
  'city already has a market': 'This city already has a market',
  'already a road': 'There is already a road here',
  'cannot build a road there': 'A road cannot go there',
  'already walled': 'This city already has walls',
  'your faction cannot build walls': 'Your people do not build walls',
  'your faction cannot build roads': 'Your people do not build roads',   // rules 8
  'no city has room': 'No city has room for another unit',
  'not your city': 'This is not your city',
  'no reward pending': 'No reward is waiting',
  'tile is not free': 'That tile is not free',
  'tile is not next to the camp': 'That tile is not next to the camp',
  'camp was trained this turn': 'The camp is too new to train',
  'camp already used this turn': 'The camp has already acted this turn',
  'already hunkered': 'This unit is already hunkered',
  'not hunkered': 'This unit is not hunkered',
  'unhunkered this turn': 'This unit came out of its hunker this turn',
  'siege engines cannot hunker': 'Siege engines cannot hunker',
  'unit already acted this turn': 'This unit has already acted this turn',
};

// rules 8: the unit types that gain reach on a mountain, named from the unit data, as "A, B and C": range 2 or more,
// and rules 11: a bow unit once Archery is known (named so), never a noMountainRange unit. A tile count in words; the
// long shot's share of the damage as a percentage. Built from UNITS and CONFIG so the text cannot drift.
function mountainRangedTypes(): UnitTypeId[] {
  return (Object.keys(UNITS) as UnitTypeId[]).filter((t) => {
    const traits: readonly string[] = UNITS[t].traits;
    return !traits.includes('noMountainRange') && (UNITS[t].range >= 2 || traits.includes('bow'));
  });
}
function rangedNames(): string {
  const n = mountainRangedTypes().map((t) => (UNITS[t].range < 2 ? `${unit[t].name} with ${tech.archery}` : unit[t].name));
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)!}`;
}
const tilesWord = (n: number): string => (n === 1 ? '1 tile' : `${n} tiles`);
// rules 8: the sentence that says which tech lets units climb, from CONFIG (empty when no tech is needed).
function climbLine(): string {
  const t = CONFIG.mountain.tech;
  return t === null ? '' : `Units climb a mountain only once ${tech[t]} is known; stepping off needs nothing. `;
}
const longShotPercent = (): number => Math.round(CONFIG.mountain.longShotScale * 100);

const ui = {
  appName: 'Warbanners', rulesWord: 'rules', versionWord: 'Version', builtWord: 'built',
  walls: 'Walls', road: 'Road', harvest: 'Harvest', build: 'Build', train: 'Train', capture: 'Capture', claimTreasure: 'Claim treasure',
  attack: 'Attack', attackLure: 'Attack and lure', shoot: 'Shoot', attackDash: 'Dash-strike', cancel: 'Cancel', needs: 'Needs',
  turn: 'Turn', endTurn: 'End turn', nextUnit: 'Next unit', techs: 'Tech', menu: 'Menu', gold: 'Gold', incomeWord: 'Income',
  unitsCanAct: '{n} units to act', oneUnitCanAct: '1 unit to act', noUnitsCanAct: 'No units to act',
  health: 'Health', attackStat: 'Attack', defence: 'Defence', movement: 'Movement', range: 'Range', traits: 'Traits',
  cityTitle: 'City', capitalTitle: 'Capital', techTitle: 'Technologies',
  level: 'Level', growth: 'Growth', unitsHeld: 'Units', walled: 'Walled', notWalled: 'No walls', yes: 'Yes', no: 'No',
  terrain: 'Terrain', resourceWord: 'Resource', buildingWord: 'Building', roadWord: 'Road', none: 'None',
  village: 'Village', treasureChest: 'Treasure chest', chest: 'Chest',
  statusOwned: 'Known', statusReady: 'Ready', statusCostly: 'Too costly now', statusLocked: 'Locked',
  research: 'Research', unlocks: 'Opens', close: 'Close', later: 'Later', chooseReward: 'Choose a reward',
  soundOn: 'Sound on', soundOff: 'Sound off', terrain3dOn: '3D terrain on', terrain3dOff: '3D terrain off', terrain3dFailed: (why: string) => `3D could not start on this device (${why}), so the board stays flat.`, resign: 'Resign', resignAsk: 'Resign this match?', resignAskAi: 'Resign this match? The AI will play your cities from now on.', resignYes: 'Yes, resign', resignNo: 'Keep playing',
  home: 'Back to home', andMore: 'and {n} more',
  digestLost: 'Your {unit} was lost.', digestLostBy: 'Your {unit} was lost to {by}.',
  digestHurt: 'Your {unit} took {n} damage.', digestHurtBy: 'Your {unit} took {n} damage from {by}.',
  digestCity: 'You lost a city.',
  digestSnared: 'An enemy {unit} stepped on your snare and took {n} damage.', digestSnaredDied: 'An enemy {unit} died on your snare.',
  digestTileTaken: 'The {by} moved into its place.', digestTreasure: 'The enemy claimed a treasure.',
  offlineReady: 'Ready to play offline.',
  updateReady: 'A new version is ready.', updateButton: 'Update',
  installButton: 'Install', installIphone: 'Tap Share, then Add to Home Screen.',
  saveFailed: 'This match could not be saved. Deleting old matches on the home screen makes room.',
  saveRepaired: 'A damaged save was repaired from the last good copy.',
  saveDropped: 'Your oldest unfinished match was removed to make room for a new one.',
  saveUnreadable: 'A saved match could not be read.',
  saveOldVersion: 'A saved match was made with older rules and cannot be continued.',
  oldVersion: 'This match was made with older rules. You can look at it but not continue it.',
  newMatch: 'New match', savedMatches: 'Saved matches', noSaves: 'No saved matches yet.',
  versusLine: '{a} ({fa}) against {b} ({fb})', turnLine: 'Turn {n}, {name} to move',
  continueButton: 'Continue', seeResult: 'See result', fromOlder: 'From an older version',
  finishOld: 'Finish on rules {n}',
  archiveNote: 'This is the rules {n} copy of the game, kept so that matches begun before the rules changed can be finished. New matches are played in the current game.',
  backToCurrent: 'Back to the current game',
  deleteButton: 'Delete', deleteAsk: 'Delete this match?', deleteYes: 'Yes, delete', deleteNo: 'Keep it',
  dismiss: 'Dismiss', gotIt: 'Got it',
  playerOne: 'Player 1', playerTwo: 'Player 2', playerThree: 'Player 3', playerN: 'Player {n}', nameLabel: 'Name for player {n}', setupTitle: 'New match',
  factionsLine: '{a} leads the {fa}. {b} leads the {fb}.', factionOf: 'People for player {n}',
  setupLine: '{first} moves first and {second} starts with {n} more gold.', firstMoves: '{first} moves first.', start: 'Start',
  turnOf: "{name}'s turn", passTo: 'Pass the phone to {name}', imName: "I'm {name}",
  wins: '{name} wins', teamWins: '{a} and {b} win', bothOf: '{a} and {b}', sideOf: '{name} ({faction})', against: ' against ',
  aiPlaying: '{name} is playing.', asAi: '{name} (AI)', endedOn: 'The match ended on turn {n}.',
  byResignation: 'The other player resigned.', byResignationOf: 'The last of the other side resigned.', byLastCity: 'The last city was taken.', homeButton: 'Home',
  tagline: 'Face a friend or the AI, here or online.',
  installHint: 'Keep {name} on your home screen.',
  movesFirst: 'Moves first',
  digestTitle: 'While you were away', backToReport: 'Back to report',
  screenFailed: 'Something went wrong on this screen. Your saved matches are safe.',
  blockedUnseen: 'Something unseen blocks the way.',
  found: 'Found!',
  aiPassed: 'The AI could not decide and passed its turn.',
  needsConnection: 'Online play needs a connection. Solo and pass-the-phone games work without one.',
  notSetUp: 'Online play is not set up in this build.',
  serverOutOfDate: 'Online play needs a server update before new matches can start. Try again later.',
  roomGone: 'That match is no longer on the server.',
  updateDuringOnline: 'Your match with {name} is still going. If this update changes the rules, that match cannot continue. Update now?',
  onlineListDropped: 'Your oldest unfinished online match was taken off this list to make room. It is still on the server.',
  onlineListFailed: 'This phone could not keep a note of this online match. The match itself is safe on the server.',
  resignLost: 'Your resignation did not reach the other phone in time, so the match goes on.',
  // Three seats: every person here is out while AI seats play on.
  isOut: '{name} is out', outBy: '{who} has been eliminated by {by}', outUnseen: 'Unseen team has been eliminated', outUnseenBy: 'Unseen team has been eliminated by {by}', outByUnseen: 'an unseen team', outResigned2: '{who} has resigned', areOut: '{a} and {b} are out', outResigned: '{name} resigned.', outResignedMany: 'The last player here resigned.',
  playOnline: 'Play online', joinWithCode: 'Join with a code', onlineMatches: 'Online matches',
  onlineTitle: 'Play online', yourName: 'Your name', yourFaction: 'Your side', guestFaction: 'Their side',
  clockLabel: 'Turn clock', clockOff: 'Off', clockMinutes: '{n} min',
  createRoom: 'Open a lobby', roomCode: 'Room code', shareInvite: 'Send the invite', inviteText: 'Join my Warbanners match',
  copied: 'Link copied', waitingForGuest: 'Waiting for the second player to join', waitingForHost: 'Waiting for {name} to start',
  startOnline: 'Start the match', codeLabel: 'Room code', joinButton: 'Join',
  noSuchRoom: 'There is no match with that code. Check it and try again.',
  roomFull: 'That match already has two players.',
  areYou: 'This match is being played by {a} and {b}. Are you one of them?',
  newerVersion: 'This match uses rules {theirs}, and this phone has rules {mine}. Update the game to join it.',
  newerBuild: 'This match was made by a newer version of the game. Update the game to join it.',
  goUpdate: 'Update the game',
  olderVersion: 'This match uses rules {theirs}, and this phone has rules {mine}. It cannot be continued on this version.',
  theirTurn: "{name}'s turn", yourTurn: 'Your turn', yourTurnWaits: 'Your turn, once online', yourTurnWaitsShort: 'Offline', connecting: 'Connecting',
  reconnecting: 'No connection. Your match is safe and will carry on when you are back online.',
  dropped: '{name} has lost their connection. The clock is paused.',
  droppedWaiting: '{name} has lost their connection.',
  droppedNoClock: '{name} has lost their connection. The match will wait for them.',
  clockPaused: 'Paused', timeUp: 'Time ran out, so the turn ended.',
  checking: 'Checking the match against the server. One moment.',
  desyncWaits: 'Nobody can move or resign until both phones agree.',
  sending: 'Sending... Keep the game open until this line goes.',
  desync: 'Your phones disagree about the match, so it is paused. Make sure both phones have the latest version, then reopen the match.',
  onlineWith: 'Online with {name}', homeWaits: 'The match will wait for you.',
  updateDuringLobby: 'You have an online lobby open. If this update changes the rules, its match cannot be played. Update now?',
  copyFailed: 'The link could not be sent from here. Read the room code out to the other player instead.',
  // Ours, beyond the plan's list: every refusal the session can report gets a sentence, and Home's online rows a few words.
  roomStarted: 'That match has already started.',
  joinRefused: 'The server did not let this phone in. Try again in a moment.',
  rulesDiffer: 'This match uses different rules from this phone. Update the game, then try again.',
  openFailed: 'This match could not be opened. Go back and try again in a moment.',
  recordUnreadable: 'This match is too long or too damaged for this version of the game to read. Its moves are kept on the server; an update may open it.',
  onlineLobby: 'Online, waiting for a second player',
  forgetButton: 'Remove', forgetAsk: 'Take this match off this phone?', forgetYes: 'Yes, remove',
  clockShort: 'Turn clock: {clock}', seatOpen: 'Open seat', youTag: 'You',
  person: 'Person',
  playersLabel: 'Players', playersN: '{n} players', teamsLabel: 'Quick teams', teamsEach: 'Each alone', teamsOneVsAll: '{name} against all', teamsHalves: 'Two sides', setupLineN: '{first} moves first. Each later player starts with a little more gold, the last {n} more.', seatKindOf: 'Who plays as player {n}',
  peopleLabel: 'People', teamLabel: 'Team', teamN: 'Team {n}', done: 'Done', changeSeat: 'Change people and team',
  pickTitle: 'People and team for {name}',
  oneTeam: 'Everyone is on one team. Put someone on another team to start.',
  setupLine3: '{first} moves first. {second} starts with {n} more gold and {third} with {m} more.',
  advanced: 'Advanced', chestsLabel: 'Chests', weatherLabel: 'Weather', timeLabel: 'Time of day',
  advancedNote: 'Weather and time of day change only how the board looks.',
  chests: { few: 'Few', normal: 'Normal', many: 'Many' },
  weather: { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow', random: 'Random' },
  timeOfDay: { day: 'Day', dawn: 'Dawn', dusk: 'Dusk', night: 'Night', random: 'Random' },
  hero: 'Hero', heroTraits: 'Earned', deeds: 'Deeds', carrying: 'Carrying', drink: 'Drink draught',
  mythTouch: 'Myth touch', mythTouchBlurb: `Beside another Spartan hero: +${H.mythAtk} attack and +${H.mythDef} defence.`,
  digestTrait: 'Your {unit} earned {trait}.', digestHero: 'Your {unit} is now a hero.',
  whatsNewLabel: 'What is new',
  trainUnits: 'Units to train',
  shopHint: 'Tap a unit to see it and train it.',
  sheetMore: 'Show more', sheetLess: 'Show less', sheetBack: 'Show the card',
  turnActions: 'Your turn',
  connectedToCapital: 'Connected to the capital', levelOf: 'Level {n}',
  // rules 8 (0.6.0) in two sentences, its numbers and names from CONFIG and the tables
  // rules 10 (0.8.0) in three sentences
  whatsNew: `New in rules 18: sell a unit for a third of its price, at least 1 gold, while it stands in friendly territory and has not moved or acted. Units can climb any mountain within their movement, ending their turn there, and after stepping off one they can still attack.`,
  relayRiding: 'Rides Mongol land',
  relayRidingBlurb: 'In Mongol territory the first tile it enters each turn costs the usual, and every later one only what a road costs, whether the move starts inside it or rides in. Outside it, a normal move.',
  chainEnded: 'Chain ends',
  momentum: 'Momentum',
  momentumLeft: (left: number, start: number) => `Momentum ${left} of ${start}`,
  momentumSpent: (spent: number) => `-${spent} momentum`,
  momentumBlurb: 'Spent on kills: a kill gives one more attack while there is momentum to pay for it. It comes back each turn.',
  rangeOnMountain: (n: number) => `${n} (mountain)`,
  rangeForestEye: (n: number) => `${n} (forest eye)`,   // rules 11
  rangeWithArchery: (n: number) => `${n}, ${n + 1} with Archery`,   // rules 11: a rival's bow unit, its techs unknown
  climbMountains: 'Climbing mountains',
  harvestedTag: 'harvested',   // rules 8
  rowTop: 'Army', rowBottom: 'Land', branchLater: 'More comes later.',
  unlocksNone: 'Nothing for your people',   // a tech that opens nothing for the viewer's faction (none in rules 8)
  blockaded: 'Blockaded',                   // rules 8
  blockadeCut: (n: number) => `-${n} gold`,
  blockadeHint: (n: number) => `Blockade: ${n} gold less income`,
  // rules 8: what the walls tech does against a blockade, for those who build walls and for the Spartans' Deep stores
  wallsBlockade: `Walls: a blockade takes ${pct(CONFIG.blockade.cutWalls)}% of a walled city's income, not ${pct(CONFIG.blockade.cut)}%`,
  storesBlockade: `Every city: a blockade takes ${pct(CONFIG.blockade.cutSpartanTech)}% of its income, not ${pct(CONFIG.blockade.cut)}%`,
  harvestedBlurb: 'Already harvested, so it gives no more growth by itself, but it can still be built on.',
  mountainBlurb: `${climbLine()}Climbing a mountain ends a unit's turn. Stepping off one, a unit moves a single tile, then may still attack or act. From up here ranged units (${rangedNames()}) shoot ${tilesWord(CONFIG.mountain.rangeBonus)} farther, for ${longShotPercent()}% of the damage at the farthest tile, every unit sees ${tilesWord(CONFIG.mountainSightBonus)} farther, and attacks on it do less damage.`,
  hunker: 'Hunker', unhunker: 'Unhunker', hunkered: 'Hunkered', braced: 'Braced',
  veiledWord: 'Veiled', veiled: 'Veiled', veiledBlurb: (turns: string) => `Hidden in smoke ${turns}, even off a forest. It ends when this unit attacks.`,
  veiledThisTurn: 'until the end of this turn', veiledNextTurn: 'until the end of your next turn',
  bracedBlurb: `Locked shields with ${CONFIG.brace.mates} or more Hoplites beside it: +${CONFIG.brace.def} defence against a Knight or Khan's Guard, and a rider pays ${CONFIG.momentum.bracedPrice} momentum to kill it.`,
  // rules 8: the heal comes at the end of the hunkered unit's turn and a drink keeps the hunker; each switch off reads as rules 7
  hunkeredBlurb: `Dug in: +${CONFIG.hunker.def} defence when attacked, and it heals ${CONFIG.hunker.healAtTurnEnd ? 'at the end of each of its turns' : 'at the start of its next turn'}, ${CONFIG.hunker.restBonus} more than a rest (a little even with an enemy beside it), and ${CONFIG.hunker.abilityHealBonus} more from a Heal. It ends when the unit moves or acts${CONFIG.hunker.drinkKeepsHunker ? '; drinking a draught does not end it' : ' or drinks a draught'}.`,
  // rules 9
  unhunkerHint: 'Hunkered now. Tap to come out of the hunker: it gives back no movement this turn, and the unit cannot hunker again until next turn.',
  // rules 18
  sell: (gold: number) => `Sell for ${gold} gold`,
  sellConfirm: (gold: number) => `Yes, sell for ${gold} gold`,
  sellHint: 'Sell this unit for a third of its price, at least 1 gold. Only in your land or an ally\'s, before it moves or acts this turn.',
  hunkerHeal: 'Hunker until healed',
  hunkerHealHint: 'Dig in until the unit is back to full health. Next unit passes it by while it heals; once healed it stays hunkered and is back in the round.',
  healingTag: 'Until healed',
  healingBlurb: 'Resting until it is back to full health: Next unit passes it by until then.',
  hunkerHint: `Dig in for the turn: +${CONFIG.hunker.def} defence when attacked, and it heals ${CONFIG.hunker.healAtTurnEnd ? 'at the end of this turn' : 'at the start of your next turn'}.`,
} as const;

const ai = {
  name: { easy: 'Easy AI', normal: 'Normal AI', hard: 'Hard AI', adaptive: 'Adaptive AI' } as Record<AiLevel, string>,
  thinking: 'Thinking...',
  settled: (n: number): string => `The AI finished at level ${n} of 10.`,
};

const stats = {
  open: 'Stats', title: 'Stats', empty: 'No finished matches yet. Stats appear here after your first match ends.',
  player: 'Player', kind: 'Match', faction: 'Faction', ai: 'Computer',
  kinds: { all: 'All', computer: 'Computer', pass: 'Pass the phone', online: 'Online' },
  allFactions: 'All', anyAi: 'Any',
  played: 'Played', wins: 'Won', winRate: 'Win rate', streak: 'Win run now', bestStreak: 'Best win run',
  avgDealt: 'Damage a match', avgTaken: 'Damage taken a match', kills: 'Kills', deaths: 'Units lost',
  cities: 'Cities taken', heroes: 'Heroes', treasures: 'Treasures', avgRounds: 'Turns a match', favourite: 'Favourite',
  none: '-', noMatches: 'No matches with these filters.',
  recent: 'Recent matches',
  won: 'Won against {name}', lost: 'Lost against {name}',
  recentLine: '{faction}, {kind}, {turns}, {date}',
  turns: (n: number): string => (n === 1 ? '1 turn' : `${n} turns`),
  sideLine: '{name}: {dealt} damage, {kills} kills, {deaths} units lost',
  forget: 'Forget {name}', forgetAsk: 'Forget {name} and all their stats on this phone?', forgetYes: 'Yes, forget', forgetNo: 'Keep',
  usedName: 'Use the name {name}', recentNames: 'Names used before',
  tallyTitle: 'This match', tallyDealt: 'Damage dealt', tallyKills: 'Kills', tallyDeaths: 'Units lost',
  tallyCities: 'Cities taken', tallyHeroes: 'Heroes', tallyTreasures: 'Treasures',
};

export const T = { unit, trait, heroTrait, deed, item, treasure, ability, reward, tech, branch, building, resource, harvestVerb, terrain, faction, reason, ui, ai, stats } as {
  unit: Record<UnitTypeId, Entry>; trait: Record<Trait, Entry>; heroTrait: Record<HeroTraitId, Entry>;
  deed: Record<DeedId, string>; item: Record<ItemId, Entry>; treasure: Record<TreasureOutcome, string>; ability: Record<AbilityId, Entry>;
  reward: Record<RewardId, Entry>; tech: Record<TechId, string>; branch: Record<BranchId, string>; building: Record<BuildingId, string>;
  resource: Record<Resource, string>; harvestVerb: Record<Resource, string>; terrain: Record<Terrain, string>; faction: Record<FactionId, string>;
  reason: Record<string, string>; ui: typeof ui; ai: typeof ai; stats: typeof stats;
};

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => String(values[k] ?? m));
}

export function reasonText(why: string): string {
  return T.reason[why] ?? (why.charAt(0).toUpperCase() + why.slice(1));
}

// Names of what a tech opens, read from the tech tree in play. Given a faction, only what that faction gets:
// its own and the shared units, walls and roads only where it builds them (rules 8: Mongols build no roads).
// A tech's name as the given faction sees it (rules 8: the Spartans' Deep stores).
export function techName(id: TechId, faction?: FactionId): string {
  return (faction === undefined ? undefined : techFor[faction]?.[id]) ?? T.tech[id];
}

export function unlocks(id: TechId, faction?: FactionId): string[] {
  const out: string[] = [];
  // Given a faction, only the units it trains (rules 11: the Woodland Nations train no Warrior or Archer).
  const types = faction === undefined ? Object.keys(UNITS) as UnitTypeId[] : factionUnits(faction);
  for (const type of types) if (unitTech(type) === id) out.push(T.unit[type].name);
  for (const b of Object.keys(CONFIG.buildings) as BuildingId[]) if (buildingTech(b) === id) out.push(T.building[b]);
  for (const res of Object.keys(T.resource) as Resource[]) if (harvestTech(res) === id) out.push(T.harvestVerb[res]);
  if (wallsTech() === id && (faction === undefined || FACTIONS[faction].canBuildWalls)) {
    out.push(CONFIG.blockade.on ? T.ui.wallsBlockade : T.ui.walls);
  }
  if (wallsTech() === id && CONFIG.blockade.on && (faction === undefined || FACTIONS[faction].blockadeStores)) out.push(T.ui.storesBlockade);
  if (roadTech() === id && (faction === undefined || FACTIONS[faction].canBuildRoads)) out.push(T.ui.road);
  if (CONFIG.mountain.tech === id) out.push(T.ui.climbMountains);   // rules 8
  return out;
}

/** A unit name with its indefinite article: "an Archer", "a Horseman". */
export const withArticle = (name: string): string => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

export function digestText(line: DigestLine): string {
  if (line.kind === 'cityLost') return T.ui.digestCity;
  if (line.kind === 'treasureTaken') return T.ui.digestTreasure;
  if (line.kind === 'traitEarned') return fill(T.ui.digestTrait, { unit: T.unit[line.unitType].name, trait: T.heroTrait[line.trait].name });
  if (line.kind === 'heroMade') return fill(T.ui.digestHero, { unit: T.unit[line.unitType].name });
  if (line.kind === 'tileTaken') return fill(T.ui.digestTileTaken, { by: T.unit[line.by].name });
  if (line.kind === 'snareSprung') return fill(line.died ? T.ui.digestSnaredDied : T.ui.digestSnared, { unit: T.unit[line.unitType].name, n: line.damage });
  const name = T.unit[line.unitType].name;
  const by = line.by === null ? null : withArticle(T.unit[line.by].name);
  if (line.kind === 'unitLost') return by === null ? fill(T.ui.digestLost, { unit: name }) : fill(T.ui.digestLostBy, { unit: name, by });
  return by === null ? fill(T.ui.digestHurt, { unit: name, n: line.damage }) : fill(T.ui.digestHurtBy, { unit: name, n: line.damage, by });
}

/**
 * A match's players as one line, side against side: "Ann (Spartans) against Ben (Mongols)" with two seats (the
 * versusLine), "Ann (Spartans) and Ben (Mongols) against Cat (Woodland Nations)" with teams of two and one.
 */
export function sidesLine(names: readonly string[], factions: readonly FactionId[], teams?: readonly number[]): string {
  if (names.length === 2 && factions.length === 2) {
    return fill(T.ui.versusLine, { a: names[0]!, fa: T.faction[factions[0]!], b: names[1]!, fb: T.faction[factions[1]!] });
  }
  const order: number[] = [];
  const sides = new Map<number, string[]>();
  names.forEach((name, i) => {
    const team = teams?.[i] ?? i;
    if (!sides.has(team)) { sides.set(team, []); order.push(team); }
    sides.get(team)!.push(fill(T.ui.sideOf, { name, faction: factions[i] === undefined ? '' : T.faction[factions[i]!] }));
  });
  return order.map((t) => joinAnd(sides.get(t)!)).join(T.ui.against);
}

/** "A", "A and B", "A, B and C". */
export function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return fill(T.ui.bothOf, { a: items.slice(0, -1).join(', '), b: items[items.length - 1]! });
}
