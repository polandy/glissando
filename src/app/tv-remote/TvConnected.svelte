<script lang="ts">
  import type { Snippet } from "svelte";
  import type { BackgroundAction } from "../components/background-action.svelte";
  import Icon from "../components/Icon.svelte";
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";
  import TvSlideshowCards from "./TvSlideshowCards.svelte";
  import type { TvSession } from "./tv-session";
  import type { TvSessionState } from "./tv-session-state";

  /** The connected step: one button for the slideshow it was opened from, else the list. */
  let {
    session,
    view,
    slideshow,
    background,
    failures,
  }: {
    session: TvSession;
    view: TvSessionState;
    slideshow: { readonly id: string; readonly title: string } | undefined;
    background: BackgroundAction;
    failures: Snippet;
  } = $props();

  const { t } = getTranslator();

  let browsing = $state(false);
  // Offered until the server says it is gone, or a list that arrived does not hold it.
  const offered = $derived(
    !browsing &&
      view.gone !== slideshow?.id &&
      (view.slideshows?.some(({ id }) => id === slideshow?.id) ?? true)
      ? slideshow
      : undefined,
  );

  /** The list took the focused button's place. */
  function takeFocus(question: HTMLElement): void {
    if (slideshow !== undefined) question.focus();
  }

  function showOffered(slideshowId: string): void {
    background.run(() => {
      session.select(slideshowId);
      return session.show();
    });
  }
</script>

{#if offered !== undefined}
  <Notice tone="mint">{t("tvSheet.connected", { code: view.connectedCode ?? "" })}</Notice>
  <p class="lead">{t("tvSheet.ready", { title: offered.title })}</p>
  <button
    class="btn primary large show"
    type="button"
    disabled={view.pending !== null}
    onclick={() => showOffered(offered.id)}
  >
    <Icon name="tv" /><span>{t("tvSheet.showThis", { title: offered.title })}</span>
  </button>
  <button class="btn large" type="button" onclick={() => (browsing = true)}>
    {t("tvSheet.pickAnother")}
  </button>
{:else}
  <span class="pill"><i></i>{t("tvSheet.connected", { code: view.connectedCode ?? "" })}</span>
  <p class="lead" tabindex="-1" {@attach takeFocus}>{t("tvSheet.which")}</p>
  {#if view.slideshows === undefined}
    {#if view.listing}<p class="hint">{t("tvSheet.loadingSlideshows")}</p>{/if}
  {:else if view.slideshows.length === 0}
    <p class="hint">{t("tvSheet.noSlideshows")}</p>
  {:else}
    <TvSlideshowCards
      slideshows={view.slideshows}
      selected={view.selected}
      onSelect={(slideshowId) => session.select(slideshowId)}
    />
  {/if}
  {#if view.listUnanswered}
    <Notice tone="error">
      {t("tvSheet.listFailed")}
      {#snippet actions()}
        <button class="btn" type="button" onclick={() => background.run(() => session.retryList())}>
          {t("server.tryAgain")}
        </button>
      {/snippet}
    </Notice>
  {/if}
{/if}
{@render failures()}
<footer class="split">
  <button class="btn danger" type="button" onclick={() => session.disconnect()}>
    {t("tvSheet.disconnect")}
  </button>
  {#if offered === undefined}
    <button
      class="btn primary"
      type="button"
      disabled={view.selected === null || view.pending !== null || view.listing}
      onclick={() => background.run(() => session.show())}
    >
      <Icon name="tv" />{t("tvSheet.show")}
    </button>
  {/if}
</footer>

<style>
  .lead {
    margin: 0;
    color: var(--gl-muted);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  footer.split {
    justify-content: space-between;
    align-items: center;
  }
  /* A long title wraps and the button grows with it. */
  button.show {
    height: auto;
    min-height: var(--gl-hit-min);
    padding-block: var(--gl-space-10);
    overflow-wrap: anywhere;
    white-space: normal;
  }
  button.show span {
    min-width: 0;
  }
  .pill {
    display: inline-flex;
    justify-self: start;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--gl-radius-pill);
    background: var(--gl-mint-tint);
    color: var(--gl-ink);
    font-size: var(--gl-size-small);
    font-weight: var(--gl-weight-semibold);
  }
  .pill i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--gl-mint);
  }
</style>
