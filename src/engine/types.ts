export type ColorFamily =
  | "braise"
  | "givre"
  | "seve"
  | "eclat"
  | "venin"
  | "echo"
  | "faille";

export type CoreColorFamily = Exclude<ColorFamily, "faille">;

export type PixelKind = "mat" | "brillant" | "master" | "faille";

export type WeaponSilhouetteId =
  | "dagger"
  | "orb"
  | "tome"
  | "staff"
  | "axe"
  | "sword"
  | "hammer"
  | "scythe"
  | "chakram";

export type PositionSlot = "front" | "mid" | "back";

export type CatalystSlot = "armor" | "boots" | "relic1" | "relic2";

export interface BaseStats {
  hp: number;
  power: number;
  speed: number;
  resist: number;
  interceptionBonus: number; // additive percentage points on Frontline Guard
  percee: number; // percentage of enemy Frontline Guard ignored (0..100)
}

export interface PixelCell {
  id: string;
  x: number;
  y: number;
  kind: PixelKind;
  color: ColorFamily;
  revealed: boolean;
  isHeart?: boolean;
  achievementId?: string;
  achievementLabel?: string;
  masterGroupId?: string;
  masterAnchor?: boolean;
  traitId?: string;
  mutatedCount: number;
}

export interface MasterNodeDef {
  id: string;
  name: string;
  color: CoreColorFamily;
  allowedWeapons: WeaponSilhouetteId[];
  isSignature?: boolean;
  shortDesc: string;
  ultimateDesc: string;
  fxKey: string;
  corruptedName: string;
  corruptedDesc: string;
}

export interface BrightTraitDef {
  id: string;
  name: string;
  color: CoreColorFamily;
  allowedWeapons: WeaponSilhouetteId[];
  isSignature?: boolean;
  shortDesc: string;
  fxKey: string;
}

export interface FlawDef {
  id: string;
  name: string;
  shortDesc: string;
  compensationDesc: string;
}

export interface SynergyDef {
  id: string;
  name: string;
  colors: [CoreColorFamily, CoreColorFamily];
  desc: string;
}

export interface CatalystItem {
  id: string;
  name: string;
  slot: CatalystSlot;
  colorAffinity: ColorFamily;
  rarity: "Commun" | "Rare" | "Épique";
  desc: string;
  stats: Partial<BaseStats>;
  specialTag?:
    | "start_poisoned"
    | "ignore_coverage_50"
    | "overheal_shield"
    | "slow_tank"
    | "ally_hit_atb"
    | "flaw_empower"
    | "thorns_counter"
    | "crit_surge"
    | "start_shield";
  dismantleValue: number;
}

export interface MasterNodeInstance {
  groupId: string;
  defId: string;
  color: CoreColorFamily;
  anchorX: number;
  anchorY: number;
  cellIds: string[];
  revealed: boolean;
  fedSameColor: number;
  fedCrossColors: CoreColorFamily[];
  corruptedByFaille: boolean;
  powerMultiplier: number;
}

export interface BrightTraitInstance {
  cellId: string;
  defId: string;
  color: CoreColorFamily;
  x: number;
  y: number;
  revealed: boolean;
  fedSameColor: number;
  powerMultiplier: number;
}

export interface FlawInstance {
  cellId: string;
  defId: string;
  x: number;
  y: number;
  revealed: boolean;
  adjacentMasterIds: string[];
}

export interface WeaponDna {
  seed: number;
  name: string;
  silhouetteId: WeaponSilhouetteId;
  silhouetteLabel: string;
  width: number;
  height: number;
  pixels: PixelCell[];
  dominantColor: CoreColorFamily;
  secondaryColor: CoreColorFamily;
  accentColor: CoreColorFamily;
  densityMultiplier: number;
  masterNodes: MasterNodeInstance[];
  brightTraits: BrightTraitInstance[];
  flaws: FlawInstance[];
  activeSynergies: SynergyDef[];
}

export interface HeroBuild {
  id: string;
  name: string;
  guildId?: string;
  level: number;
  weapon: WeaponDna;
  equipment: Partial<Record<CatalystSlot, CatalystItem>>;
  position: PositionSlot;
  focus: PositionSlot;
}

export interface EvaluatedHero {
  hero: HeroBuild;
  stats: BaseStats;
  revealedCount: number;
  totalPixels: number;
  activeMasters: MasterNodeInstance[];
  activeBrights: BrightTraitInstance[];
  activeFlaws: FlawInstance[];
  activeSynergies: SynergyDef[];
  dominantColor: CoreColorFamily;
}

export interface FighterSnapshot {
  id: string;
  name: string;
  team: "A" | "B";
  position: PositionSlot;
  focus: PositionSlot;
  hp: number;
  maxHp: number;
  shield: number;
  atb: number;
  poison: number;
  burn: number;
  powerStacks: number;
  alive: boolean;
  weapon: WeaponDna;
}

export type BattleEventKind =
  | "start"
  | "attack"
  | "intercept"
  | "ultimate"
  | "trigger"
  | "heal"
  | "shield"
  | "status"
  | "atb"
  | "sudden_death"
  | "ko"
  | "victory";

export interface BattleEvent {
  tick: number;
  kind: BattleEventKind;
  actorId?: string;
  targetId?: string;
  interceptorId?: string;
  amount?: number;
  interceptedAmount?: number;
  fxKey?: string;
  color?: ColorFamily;
  text: string;
  isUltimate?: boolean;
  snapshots: FighterSnapshot[];
}

export interface BattleResult {
  seed: number;
  winner: "A" | "B";
  totalTicks: number;
  events: BattleEvent[];
  initialSnapshots: FighterSnapshot[];
  finalSnapshots: FighterSnapshot[];
  teamANames: string[];
  teamBNames: string[];
}

// --- World Map & Guild War Types ---

export interface Guild {
  id: string;
  name: string;
  tag: string;
  color: string;
  darkColor: string;
  isPlayerGuild: boolean;
  alliedGuildIds: string[];
  score: number;
  members: HeroBuild[];
}

export interface DailyOrder {
  heroId: string;
  guildId: string;
  type: "attack" | "defend";
  tileX: number;
  tileY: number;
  position: PositionSlot;
  focus: PositionSlot;
}

export interface OfficerMarker {
  tileX: number;
  tileY: number;
  kind: "attack" | "defend" | "feint";
  label: string;
}

export interface MapTile {
  x: number;
  y: number;
  ownerGuildId: string | null;
  strategicType: "normal" | "shrine" | "bastion" | "core";
  dailyPoints: number;
  closingBonus: number;
  lastCapturedDay: number;
}

export interface TileBattleReport {
  tileX: number;
  tileY: number;
  previousOwnerId: string | null;
  newOwnerId: string | null;
  isMiniTournament: boolean;
  rounds: Array<{
    stage: string;
    guildAId: string | null;
    guildBId: string | null;
    result: BattleResult;
  }>;
  summary: string;
}

export interface TickReport {
  day: number;
  battles: TileBattleReport[];
  scoreDeltas: Record<string, number>;
  isSeasonEnd: boolean;
  closingBonuses?: Record<string, number>;
}
