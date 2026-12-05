// The type-assertion baseline (eslint-suppressions.json) only shrinks; the CLI compares it with the base branch.
export type Baseline = Record<string, Record<string, { count: number }>>;

export function findGrowth(base: Baseline, head: Baseline): string[] {
  const grown: string[] = [];
  for (const [file, rules] of Object.entries(head)) {
    for (const [rule, { count }] of Object.entries(rules)) {
      const before = base[file]?.[rule]?.count ?? 0;
      if (count > before) grown.push(`${file} ${rule}: ${before} -> ${count}`);
    }
  }
  return grown;
}
