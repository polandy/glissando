<script lang="ts">
  import { onMount } from "svelte";
  import { initialOf } from "../components/initial-of";
  import { getTranslator } from "../i18n/context";
  import { TvRemoteConnection } from "../tv-remote/tv-remote-connection.svelte";
  import type { TvRemotes } from "../tv-remote/tv-remote-holder";
  import TvRemoteScreen from "../tv-remote/TvRemoteScreen.svelte";
  import { leaveWithToast } from "./slideshow-exits";
  import type { Toaster } from "../toast/toaster";

  /** The held TV's remote while its screen is open; without one, back to the slideshow. */
  let {
    slideshowId,
    title,
    coverUrl,
    hasMusic,
    tvRemotes,
    toaster,
    onBack,
    onError,
  }: {
    slideshowId: string;
    title: string;
    coverUrl: string;
    hasMusic: boolean;
    tvRemotes: TvRemotes;
    toaster: Pick<Toaster, "show">;
    onBack: () => void;
    onError: (error: unknown) => void;
  } = $props();

  const { t } = getTranslator();
  // The remote is fixed for the screen's lifetime.
  const held = initialOf(() => tvRemotes.holder.heldFor(slideshowId));
  let connection = $state.raw<TvRemoteConnection | null>(null);

  onMount(() => {
    if (held === null) {
      onBack();
      return;
    }
    const opened = new TvRemoteConnection(held, {
      remotes: tvRemotes,
      onDisconnected: () => {
        leaveWithToast({ navigator: { back: onBack }, toaster }, t("tvRemote.disconnected"));
      },
      onError,
    });
    connection = opened;
    return () => opened.close();
  });
</script>

{#if held !== null && connection !== null}
  <TvRemoteScreen
    screen={connection.screen}
    tvCode={held.tvCode}
    {title}
    {coverUrl}
    {hasMusic}
    onCommand={(command) => connection?.send(command)}
    onTryAgain={() => connection?.tryAgain()}
    {onBack}
  />
{/if}
