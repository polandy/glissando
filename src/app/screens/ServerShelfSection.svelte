<script lang="ts">
  import type { Snippet } from "svelte";
  import type { SlideshowSearch } from "../../library/focus-pass";
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";
  import SlideshowCard from "./SlideshowCard.svelte";
  import type { ServerShelf } from "./view-models";

  /** The library's section of the slideshows on the Glissando server. */
  let {
    server,
    today,
    searches,
    onOpen,
    newCard,
  }: {
    server: ServerShelf;
    /** ISO 8601 date-time of now, for the cards' Created lines. */
    today: string;
    /** The server slideshows still searched for subjects, by id (ADR-0041). */
    searches: ReadonlyMap<string, SlideshowSearch>;
    onOpen: (slideshowId: string) => void;
    /** Ends the grid. */
    newCard: Snippet;
  } = $props();

  const { t } = getTranslator();
</script>

<section class="shelf" aria-labelledby="server-shelf">
  <h2 class="title section" id="server-shelf">
    <Icon name="server" />{t("server.sectionServer")}
  </h2>
  <p class="lead">
    {#if server.offline}
      <Icon name="cloudOff" />{t("server.sectionOffline")}
    {:else}
      {t("server.sectionLead")}
    {/if}
  </p>
  <ul class="grid">
    {#each server.slideshows as slideshow (slideshow.id)}
      <li>
        <SlideshowCard
          {slideshow}
          {today}
          search={searches.get(slideshow.id)}
          onServer
          offline={server.offline}
          {onOpen}
        />
      </li>
    {/each}
    <li>{@render newCard()}</li>
  </ul>
</section>

<style>
  .shelf {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }
  .title,
  .lead {
    margin: 0;
  }
  .lead {
    display: flex;
    gap: 8px;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
    --gl-icon-size: var(--gl-size-icon-small);
  }
  .section {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 18px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .grid li {
    display: grid;
  }
  @container (max-width: 720px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--gl-space-12);
    }
  }
</style>
