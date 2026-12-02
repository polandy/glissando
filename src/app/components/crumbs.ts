import { ancestorAt, parentOf, type Route } from "../navigation/route";

/** A string links to a screen on the path; the object form is a label that is no screen. */
export type Crumb = string | { readonly label: string; readonly isScreen: false };

export function crumbLabel(crumb: Crumb): string {
  return typeof crumb === "string" ? crumb : crumb.label;
}

/** Whether the crumb at `index` links to its screen: a screen crumb before the current one. */
export function isCrumbLink(crumbs: readonly Crumb[], index: number): boolean {
  return index < crumbs.length - 1 && typeof crumbs[index] === "string";
}

/** Each crumb sits as many levels up as screen crumbs follow it, since a label is no level. */
export function crumbTarget(crumbs: readonly Crumb[], index: number, current: Route): Route {
  if (index === 0) {
    return ancestorAt(current, depthOf(current));
  }
  const levelsUp = crumbs.slice(index + 1).filter((crumb) => typeof crumb === "string").length;
  return ancestorAt(current, levelsUp);
}

function depthOf(route: Route): number {
  let depth = 0;
  for (let up = parentOf(route); up !== null; up = parentOf(up)) {
    depth += 1;
  }
  return depth;
}
