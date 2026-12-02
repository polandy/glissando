/** Extra CSS px `separator` takes over a plain " · ", measured in place so both wrap alike. */
export function separatorRoom(separator: HTMLElement): number {
  const styled = separator.getBoundingClientRect().width;
  const classes = separator.className;
  separator.className = "";
  const bare = separator.getBoundingClientRect().width;
  separator.className = classes;
  return styled - bare;
}
