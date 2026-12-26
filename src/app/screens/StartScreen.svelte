<script lang="ts">
  import type { Snippet } from "svelte";
  import type { SlideshowSearch } from "../../library/focus-pass";
  import Header from "../components/Header.svelte";
  import Icon from "../components/Icon.svelte";
  import { keepToastsClear } from "../components/toast-clearance";
  import DropLayer from "../glissando-file/DropLayer.svelte";
  import { fileDrop } from "../glissando-file/file-drop";
  import FrameCard from "../frame/FrameCard.svelte";
  import GlissandoFilePicker from "../glissando-file/GlissandoFilePicker.svelte";
  import type { OpenNotice as OpenNoticeModel } from "../glissando-file/open-flow";
  import OpenNotice from "../glissando-file/OpenNotice.svelte";
  import RenameDialog from "./RenameDialog.svelte";
  import { getTranslator } from "../i18n/context";
  import NewSlideshowCard from "./NewSlideshowCard.svelte";
  import ServerShelfSection from "./ServerShelfSection.svelte";
  import SlideshowCard from "./SlideshowCard.svelte";
  import StartHeaderActions from "./StartHeaderActions.svelte";
  import type {
    CardActions,
    NewSlideshowView,
    ServerShelf,
    SlideshowSummary,
    StartCardActions,
  } from "./view-models";
  import NewSlideshowNotice from "../start/NewSlideshowNotice.svelte";
  import type { DemoSlideshowState } from "../start/demo-slideshow-flow";
  import StartHero from "../start/StartHero.svelte";
  import WhatsNewOnStart from "../whatsnew/WhatsNewOnStart.svelte";
  import type { WhatsNew } from "../whatsnew/whats-new.svelte";

  let {
    slideshows,
    server = null,
    focusSearches,
    serverFocusSearches,
    onCreate,
    createBlocked: importing = false,
    newSlideshow = { bringingIn: false, problem: null, onDismissProblem: () => {} },
    today,
    onOpen,
    updateWaiting,
    onSettings,
    onOpenFile,
    onDrop,
    onDropError,
    notice,
    onDismissNotice,
    onReload,
    logo,
    statusBar,
    serverOn = false,
    onSetUpFrame,
    onHideFrameCard,
    frameCardShown = true,
    cardActions,
    whatsNew = null,
    demo = { visible: false, state: { kind: "idle", online: true }, onLoad: () => {} },
  }: {
    /** Newest first. */
    slideshows: readonly SlideshowSummary[];
    /** The server's slideshows; null while the server library is off. */
    server?: ServerShelf | null;
    /** The device slideshows the background pass is still searching subjects in, by id. */
    focusSearches: ReadonlyMap<string, SlideshowSearch>;
    /** The same, for the server's own slideshows (ADR-0041). */
    serverFocusSearches: ReadonlyMap<string, SlideshowSearch>;
    onCreate: () => void;
    /** The pictures of another slideshow still come in: "New slideshow" waits. */
    createBlocked?: boolean;
    newSlideshow?: NewSlideshowView | undefined;
    /** ISO 8601 date-time of now, for the cards' Created lines. */
    today: string;
    onOpen: (slideshowId: string) => void;
    /** A new version waits to take over: the gear carries a dot. */
    updateWaiting: boolean;
    onSettings: () => void;
    /** A .glissando file was chosen, or a single file that is no picture was dropped. */
    onOpenFile: (file: File) => void;
    /** Everything dropped onto the library. */
    onDrop: (files: File[]) => void;
    /** Reading what was dropped failed. */
    onDropError: (error: unknown) => void;
    /** Why the last file opened from here was refused. */
    notice: OpenNoticeModel | null;
    onDismissNotice: () => void;
    onReload: () => void;
    logo?: Snippet | undefined;
    /** The status line at the bottom (docs/dev/app/INSTALLING_AND_OFFLINE.md). */
    statusBar: Snippet;
    /** The picture frame card shows only while the server library is on (`docs/dev/app/FRAME.md`). */
    serverOn?: boolean;
    onSetUpFrame: () => void;
    onHideFrameCard: () => void;
    /** The owner can hide the picture frame card; Settings brings it back. */
    frameCardShown?: boolean;
    /** What the device cards' ⋯ menu does; without it the cards have no menu. */
    cardActions?: StartCardActions | undefined;
    /** What an update brought; null while something covers this screen. */
    whatsNew?: WhatsNew | null | undefined;
    /** The "Load demo slideshow" button (docs/dev/app/INSTALLING_AND_OFFLINE.md). */
    demo?: { visible: boolean; state: DemoSlideshowState; onLoad: () => void };
  } = $props();

  const { t } = getTranslator();
  let picker: GlissandoFilePicker;
  let dragging = $state(false);
  let heading = $state<HTMLElement>();
  let renaming = $state.raw<SlideshowSummary | null>(null);
  const { bringingIn, problem, onDismissProblem } = $derived(newSlideshow);
  const createBlocked = $derived(importing || bringingIn);
  const cardMenu = $derived<CardActions | undefined>(
    cardActions && {
      ...cardActions,
      onRename: (id) => (renaming = slideshows.find((show) => show.id === id) ?? null),
    },
  );
</script>

{#snippet newCard()}
  <NewSlideshowCard {onCreate} createBlocked={importing} {bringingIn} />
{/snippet}

<GlissandoFilePicker bind:this={picker} onFile={onOpenFile} />

<div class="screen">
  <Header crumbs={[]} {actions} />
  {#snippet actions()}<StartHeaderActions
      {updateWaiting}
      showNew={slideshows.length > 0 || server !== null}
      {onSettings}
      {onCreate}
      {createBlocked}
    />{/snippet}
  <main
    class="content"
    use:fileDrop={{
      onDragging: (next) => (dragging = next),
      onFiles: onDrop,
      onError: onDropError,
    }}
  >
    {#if notice !== null}
      <OpenNotice
        {notice}
        onPick={() => picker.pick()}
        {onCreate}
        {createBlocked}
        {onReload}
        onDismiss={onDismissNotice}
      />
    {/if}
    {#if problem !== null}
      <NewSlideshowNotice {problem} onDismiss={onDismissProblem} />
    {/if}
    {#if logo}
      <div class="logo">{@render logo()}</div>
    {/if}
    {#if serverOn && frameCardShown}
      <FrameCard onSetUp={onSetUpFrame} onHide={onHideFrameCard} />
    {/if}
    {#if slideshows.length === 0 && server === null}
      <StartHero
        {demo}
        {onCreate}
        createBlocked={importing}
        {bringingIn}
        onPickFile={() => picker.pick()}
      />
    {:else}
      {#if whatsNew !== null}
        <WhatsNewOnStart {whatsNew} {today} returnFocusTo={() => heading} />
      {/if}
      <div class="head">
        <div>
          <div class="eyebrow">{t("start.library")}</div>
          <h1 class="title" class:section={server !== null} tabindex="-1" bind:this={heading}>
            {#if server === null}
              {t("start.yourSlideshows")}
            {:else}
              <Icon name="device" />{t("server.sectionDevice")}
            {/if}
          </h1>
        </div>
        <button class="btn" type="button" onclick={() => picker.pick()}>
          <Icon name="open" />{t("glissandoFile.openFile")}
        </button>
      </div>
      {#if slideshows.length === 0}
        <p class="empty">{t("server.sectionDeviceEmpty")}</p>
      {:else}
        <ul class="grid">
          {#each slideshows as slideshow (slideshow.id)}
            <li>
              <SlideshowCard
                {slideshow}
                {today}
                search={focusSearches.get(slideshow.id)}
                menu={cardMenu}
                {onOpen}
              />
            </li>
          {/each}
          {#if server === null}
            <li>
              {@render newCard()}
            </li>
          {/if}
        </ul>
      {/if}
      {#if server !== null}
        <ServerShelfSection {server} {today} searches={serverFocusSearches} {onOpen} {newCard} />
      {/if}
    {/if}
    {#if dragging}
      <DropLayer />
    {/if}
    {#if renaming !== null && cardActions}
      {@const shown = renaming}
      <RenameDialog
        title={shown.title}
        onRename={(typed) => {
          cardActions.onRename(shown.id, typed);
          renaming = null;
        }}
        onCancel={() => (renaming = null)}
      />
    {/if}
  </main>
  <div use:keepToastsClear>{@render statusBar()}</div>
</div>

<style>
  main {
    position: relative;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 12px;
  }
  .logo {
    display: flex;
    justify-content: center;
    padding-top: 8px;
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
  .section {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .empty {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  @container (max-width: 720px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--gl-space-12);
    }
  }
</style>
