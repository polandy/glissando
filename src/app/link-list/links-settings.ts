import type { Reachability } from "../server-library/server-reachability";
import type { LinkListSession } from "./link-list-session";
import type { LinkToasts } from "./link-toasts";

/** The settings' Links group and the step behind it (docs/dev/share_link/LINK_LIST.md). */
export interface LinksSettings {
  /** Without a Glissando server there is no such group. */
  readonly shown: boolean;
  /** The step takes the settings' place, as a history entry of its own. */
  readonly open: boolean;
  readonly reachability: Reachability;
  readonly newSession: () => LinkListSession;
  readonly toasts: LinkToasts;
  readonly onOpen: () => void;
  readonly onBack: () => void;
}
