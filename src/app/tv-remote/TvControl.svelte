<script lang="ts">
  import { onMount, tick } from "svelte";
  import TvSheet from "./TvSheet.svelte";
  import type { TvSession } from "./tv-session";
  import type { TvSessionState } from "./tv-session-state";
  import { inBackground } from "../errors/background";

  /** "Show on TV" (tv_remote/IN_THE_APP.md): the sheet while open; the session's creator ends it. */
  let {
    session,
    title,
    onClosed,
  }: {
    session: TvSession;
    /** The title of the slideshow whose screen this is. */
    title?: string;
    onClosed?: () => void;
  } = $props();

  const slideshow = $derived(
    title === undefined || session.openedFrom === null
      ? undefined
      : { id: session.openedFrom, title },
  );

  // svelte-ignore state_referenced_locally
  let view = $state.raw<TvSessionState>(session.state);

  onMount(() =>
    session.subscribe((next) => {
      const closed = view.step !== "closed" && next.step === "closed";
      view = next;
      // After the tick the modal dialog is gone and the page behind it takes focus again.
      if (closed && onClosed !== undefined) inBackground(tick().then(onClosed));
    }),
  );
</script>

{#if view.step !== "closed"}
  <TvSheet {session} {slideshow} />
{/if}
