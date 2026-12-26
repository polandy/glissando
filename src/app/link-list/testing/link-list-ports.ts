import type { ListedLinkCopy } from "../../../server-library/http-link-list-client";
import { FakeScheduler } from "../../../ui-kit/testing/fake-scheduler";
import { FakeReachability } from "../../server-library/testing/fake-reachability";
import { LinkListSession } from "../link-list-session";
import { FakeLinkListApi, NOW } from "./fake-link-list-api";

/** Sessions over a fake server; `mine` are the copies this browser remembers. */
export function linkListPorts(
  links: readonly ListedLinkCopy[],
  { mine = [] as string[], withClipboard = true, reachable = true } = {},
) {
  const api = new FakeLinkListApi(links);
  const reachability = new FakeReachability(reachable);
  const scheduler = new FakeScheduler();
  const remembered = new Set(mine);
  const copied: string[] = [];
  const clipboard = {
    failWith: null as Error | null,
    writeText(text: string) {
      if (clipboard.failWith !== null) return Promise.reject(clipboard.failWith);
      copied.push(text);
      return Promise.resolve();
    },
  };
  const errors: unknown[] = [];
  const logged: unknown[] = [];
  const newSession = () =>
    new LinkListSession({
      api,
      reachability,
      scheduler,
      origin: "https://photos.example.org",
      now: () => Date.parse(NOW),
      clipboard: withClipboard ? clipboard : null,
      isFromThisDevice: (copyId) => remembered.has(copyId),
      forget: (copyId) => remembered.delete(copyId),
      onError: (error) => errors.push(error),
      log: (error) => logged.push(error),
    });
  return {
    ...{ api, reachability, scheduler, newSession },
    ...{ remembered, copied, clipboard, errors, logged },
  };
}
