<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { ImmichPhoto } from "../../immich/immich-client";
  import { initialOf } from "../components/initial-of";
  import Notice from "../components/Notice.svelte";
  import { inBackground } from "../errors/background";
  import { getTranslator } from "../i18n/context";
  import ImmichRoute from "../immich/ImmichRoute.svelte";
  import type { ImmichSlideshowFlow } from "./immich-slideshow-flow";

  type BrowseProps = Omit<
    ComponentProps<typeof ImmichRoute>,
    "parentCrumbs" | "alreadyIn" | "onAdd" | "keepSelection" | "busy" | "notice"
  >;

  /** The Immich browser for a new slideshow: Add makes it (NEW_SLIDESHOW_HOME.md). */
  let { flow, ...browse }: { flow: ImmichSlideshowFlow } & BrowseProps = $props();

  const { t } = getTranslator();
  let flowState = $state.raw(initialOf(() => flow.state));
  $effect(() => flow.subscribe((next) => (flowState = next)));
  $effect(() =>
    browse.browser.selection.subscribe((photos) => {
      if (photos.length === 0) flow.dismissServerDown();
    }),
  );

  function create(photos: readonly ImmichPhoto[]): void {
    inBackground(flow.take(photos));
  }
</script>

{#snippet serverDown()}
  <Notice tone="error">
    {t("server.createFailed")}
    {#snippet actions()}
      <button class="btn" type="button" onclick={() => create(browse.browser.selection.photos())}>
        {t("server.tryAgain")}
      </button>
    {/snippet}
  </Notice>
{/snippet}

<ImmichRoute
  {...browse}
  parentCrumbs={[t("start.library"), { label: t("import.crumb"), isScreen: false }]}
  keepSelection
  busy={flowState.creating}
  notice={flowState.serverDown ? serverDown : undefined}
  onAdd={create}
/>
