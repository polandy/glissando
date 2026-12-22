// The type-assertion baseline (eslint-suppressions.json) only shrinks; the CLI compares it with the base branch.
// A rule with no entry in the base file gets its first baseline (see docs/dev/LINT_RULES.md).
export type Baseline = Record<string, Record<string, { count: number }>>;

export function findGrowth(base: Baseline, head: Baseline): string[] {
  const baselinedRules = new Set(Object.values(base).flatMap((rules) => Object.keys(rules)));
  const grown: string[] = [];
  for (const [file, rules] of Object.entries(head)) {
    for (const [rule, { count }] of Object.entries(rules)) {
      if (!baselinedRules.has(rule)) continue;
      const before = base[file]?.[rule]?.count ?? 0;
      if (count > before) grown.push(`${file} ${rule}: ${before} -> ${count}`);
    }
  }
  return grown;
}
