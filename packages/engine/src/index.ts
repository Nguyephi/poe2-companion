/**
 * @poe2/engine — pure, deterministic calculation functions.
 * No network, no randomness, no AI. Same inputs always give the same outputs,
 * so it runs identically in the browser, on the server and in offline jobs.
 */

export type StatMap = Record<string, number>;

/** Apply the standard PoE modifier order: (base + flat) * (1 + sum(increased)) * product(more). */
export function applyModifiers(
  base: number,
  flat: number,
  increasedPercent: number[],
  moreMultipliers: number[],
): number {
  const increased = 1 + increasedPercent.reduce((a, b) => a + b, 0) / 100;
  const more = moreMultipliers.reduce((a, m) => a * (1 + m / 100), 1);
  return (base + flat) * increased * more;
}

export {
  weaponStats,
  type DamageRange,
  type DamageType,
  type WeaponBase,
  type WeaponItem,
  type WeaponLine,
  type WeaponStats,
} from "./weapon-stats";

export {
  compareTallies,
  groupOf,
  parseStatLine,
  tally,
  type ParsedStat,
  type StatChange,
  type StatGroup,
  type StatKind,
  type StatRow,
} from "./stat-tally";

export {
  optimizeTree,
  presetObjective,
  scoreAllocation,
  type ObjectivePreset,
  type Objective,
  type OptimizeInput,
  type OptimizeResult,
  type OptimizerNode,
} from "./tree-optimizer";
