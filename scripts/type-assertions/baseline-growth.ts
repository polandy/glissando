// The type-assertion baseline (eslint-suppressions.json) only shrinks; the CLI compares it with the base branch.
// Only these rules may take a first baseline; any other rule absent from the base file is growth.
// See docs/dev/LINT_RULES.md, Baseline.
export const FIRST_BASELINE_RULES: ReadonlySet<string> = new Set([
  "glissando-strings/no-magic-string",
]);
export type Baseline = Record<string, Record<string, { count: number }>>;

export function findGrowth(base: Baseline, head: Baseline): string[] {
  const baselinedRules = new Set(Object.values(base).flatMap((rules) => Object.keys(rules)));
  const grown: string[] = [];
  for (const [file, rules] of Object.entries(head)) {
    for (const [rule, { count }] of Object.entries(rules)) {
      if (!baselinedRules.has(rule) && FIRST_BASELINE_RULES.has(rule)) continue;
      const before = base[file]?.[rule]?.count ?? 0;
      if (count > before) grown.push(`${file} ${rule}: ${before} -> ${count}`);
    }
  }
  return grown;
}
