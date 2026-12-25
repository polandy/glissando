<script lang="ts">
  import { onMount } from "svelte";
  import { BackgroundAction } from "../components/background-action.svelte";
  import Icon from "../components/Icon.svelte";
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";
  import type { MessageKey } from "../i18n/messages";
  import ExportDialog from "../screens/slideshow/export-sheet/ExportDialog.svelte";
  import TvCodeBoxes from "./TvCodeBoxes.svelte";
  import TvSlideshowCards from "./TvSlideshowCards.svelte";
  import {
    CLAIM_REQUEST,
    NO_MATCH,
    TOO_MANY,
    type TvRequest,
    type TvSession,
    type TvSessionState,
  } from "./tv-session";

  /** "Show on TV" (tv_remote/IN_THE_APP.md): a dialog on desktop, a bottom sheet on a phone. */
  let { session }: { session: TvSession } = $props();

  const { t } = getTranslator();
  const background = new BackgroundAction((error) => session.log(error));

  // svelte-ignore state_referenced_locally
  let view = $state.raw<TvSessionState>(session.state);
  onMount(() => session.subscribe((next) => (view = next)));

  const FAILED_TEXT: Readonly<Record<TvRequest, MessageKey>> = {
    claim: "tvSheet.claimFailed",
    list: "tvSheet.listFailed",
    show: "tvSheet.showFailed",
  };
</script>

<ExportDialog
  labelId="tv-sheet-title"
  title={t("tvSheet.title")}
  subtitle={null}
  closeLabel={t("common.close")}
  closeOnScrim={view.pending === null}
  onClose={() => session.close()}
>
  {#if view.step === "code"}
    <p class="lead">{t("tvSheet.codeBefore")}<b>{session.tvAddress}</b>{t("tvSheet.codeAfter")}</p>
    {#if view.tvClosed}
      <Notice tone="warn">{t("tvSheet.tvClosed", { address: session.tvAddress })}</Notice>
    {/if}
    <TvCodeBoxes
      code={view.code}
      readOnly={view.pending === CLAIM_REQUEST}
      disabled={view.refused === TOO_MANY}
      onType={(code) => background.run(() => session.type(code))}
    />
    {#if view.refused === TOO_MANY}
      <Notice tone="error">{t("tvSheet.tooMany")}</Notice>
    {:else}
      <p class="hint" role="status">
        {view.pending === CLAIM_REQUEST ? t("tvSheet.connecting") : t("tvSheet.autoConnect")}
      </p>
    {/if}
    {#if view.refused === NO_MATCH}
      <Notice tone="error">
        <b>{t("tvSheet.noMatchStrong")}</b>{t("tvSheet.noMatchText")}
      </Notice>
    {/if}
  {:else if view.step === "pick"}
    <span class="pill"><i></i>{t("tvSheet.connected", { code: view.connectedCode ?? "" })}</span>
    <p class="lead">{t("tvSheet.which")}</p>
    {#if view.slideshows === undefined}
      {#if view.pending === "list"}<p class="hint">{t("tvSheet.loadingSlideshows")}</p>{/if}
    {:else if view.slideshows.length === 0}
      <p class="hint">{t("tvSheet.noSlideshows")}</p>
    {:else}
      <TvSlideshowCards
        slideshows={view.slideshows}
        selected={view.selected}
        onSelect={(slideshowId) => session.select(slideshowId)}
      />
    {/if}
  {/if}
  {#if view.unanswered !== null}
    <Notice tone="error">
      {t(FAILED_TEXT[view.unanswered])}
      {#snippet actions()}
        <button class="btn" type="button" onclick={() => background.run(() => session.retry())}>
          {t("server.tryAgain")}
        </button>
      {/snippet}
    </Notice>
  {/if}
  {#if background.failed}
    <Notice tone="error">
      {t("common.unexpectedError")}
      {#snippet actions()}
        <button class="btn" type="button" onclick={() => background.retry()}>
          {t("server.tryAgain")}
        </button>
      {/snippet}
    </Notice>
  {/if}
  {#if view.step === "pick"}
    <footer class="split">
      <button class="btn danger" type="button" onclick={() => session.close()}>
        {t("tvSheet.disconnect")}
      </button>
      <button
        class="btn primary"
        type="button"
        disabled={view.selected === null || view.pending !== null}
        onclick={() => background.run(() => session.show())}
      >
        <Icon name="tv" />{t("tvSheet.show")}
      </button>
    </footer>
  {/if}
</ExportDialog>

<style>
  .lead {
    margin: 0;
    color: var(--gl-muted);
    line-height: 1.4;
  }
  footer.split {
    justify-content: space-between;
    align-items: center;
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
