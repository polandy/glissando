/** A modal sheet makes everything outside it inert, so it takes the app's toast into itself. */
interface Toasts {
  readonly hosts: HTMLElement[];
  /** Each mounted toast, with the marker of where it belongs. */
  readonly homes: Map<HTMLElement, Comment>;
}

const toastsOf = new WeakMap<Document, Toasts>();

function toasts(document: Document): Toasts {
  const known = toastsOf.get(document) ?? { hosts: [], homes: new Map() };
  toastsOf.set(document, known);
  return known;
}

function place({ hosts }: Toasts, toast: HTMLElement, home: Comment): void {
  const host = hosts.at(-1);
  if (host === undefined) {
    home.after(toast);
  } else {
    host.append(toast);
  }
}

/** Toasts show inside `host` while it is mounted. */
export function hostToasts(host: HTMLElement): { destroy(): void } {
  const all = toasts(host.ownerDocument);
  all.hosts.push(host);
  all.homes.forEach((home, toast) => place(all, toast, home));
  return {
    destroy() {
      all.hosts.splice(all.hosts.indexOf(host), 1);
      all.homes.forEach((home, toast) => place(all, toast, home));
    },
  };
}

/** Marks a toast as one a host may take. */
export function hostedToast(toast: HTMLElement): { destroy(): void } {
  const all = toasts(toast.ownerDocument);
  const home = toast.ownerDocument.createComment("toast");
  toast.before(home);
  all.homes.set(toast, home);
  place(all, toast, home);
  return {
    destroy() {
      all.homes.delete(toast);
      home.remove();
    },
  };
}
