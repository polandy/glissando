<script lang="ts">
  import { onMount } from "svelte";
  import { BackgroundAction } from "../components/background-action.svelte";
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";
  import type { MessageKey } from "../i18n/messages";
  import ExportDialog from "../screens/slideshow/export-sheet/ExportDialog.svelte";
  import TvCodeBoxes from "./TvCodeBoxes.svelte";
  import TvConnected from "./TvConnected.svelte";
  import type { TvSession } from "./tv-session";
  import {
    CLAIM_REQUEST,
    NO_MATCH,
    TOO_MANY,
    type TvRequest,
    type TvSessionState,
  } from "./tv-session-state";

  /** "Show on TV" (tv_remote/IN_THE_APP.md): a dialog on desktop, a bottom sheet on a phone. */
  let {
    session,
    slideshow,
  }: {
    session: TvSession;
    /** The slideshow the sheet was opened from; undefined from the start screen. */
    slideshow: { readonly id: string; readonly title: string } | undefined;
  } = $props();

  const { t } = getTranslator();
  const background = new BackgroundAction((error) => session.log(error));

  // svelte-ignore state_referenced_locally
  let view = $state.raw<TvSessionState>(session.state);
  onMount(() => session.subscribe((next) => (view = next)));

  const FAILED_TEXT: Readonly<Record<TvRequest, MessageKey>> = {
    claim: "tvSheet.claimFailed",
    show: "tvSheet.showFailed",
  };
</script>

{#snippet failures()}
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
{/snippet}

<ExportDialog
  labelId="tv-sheet-title"
  title={t("tvSheet.title")}
  subtitle={null}
  closeLabel={t("common.close")}
  closeOnScrim={view.pending === null && !view.listing}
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
    {@render failures()}
  {:else if view.step === "pick"}
    <TvConnected {session} {view} {slideshow} {background} {failures} />
  {/if}
</ExportDialog>

<style>
  .lead {
    margin: 0;
    color: var(--gl-muted);
    line-height: 1.4;
  }
</style>
