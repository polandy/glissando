<script lang="ts">
  import { onMount } from "svelte";
  import { BackgroundAction } from "../components/background-action.svelte";
  import Icon from "../components/Icon.svelte";
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";
  import type { MessageKey } from "../i18n/messages";
  import { inBackground } from "../errors/background";
  import ExportDialog from "../screens/slideshow/export-sheet/ExportDialog.svelte";
  import { shareSummary } from "./share-summary";
  import type { ShareSubject } from "./share-subject";
  import SharedLinkBody from "./SharedLinkBody.svelte";
  import type { ShareLinkSession } from "./share-link-session";
  import type { ShareLinkState } from "./share-link-state";
  import { initialOf } from "../components/initial-of";
  import DeviceCopyBody from "./DeviceCopyBody.svelte";
  import {
    DEVICE_COPY_STEP,
    type CopyFailure,
    type DeviceCopySession,
    type DeviceCopyState,
  } from "./device-copy-session";
  import { SHARE_LINK_REQUEST, SHARE_SHEET_VIEW, type ShareLinkRequest } from "./share-link-state";

  /** "Send a link" (share_link/IN_THE_APP.md): making the link, shared, "Turn off the link?". */
  let {
    session,
    copy = null,
    copyUpdatable = true,
    subject,
    onVideoInstead,
    onClose,
  }: {
    session: ShareLinkSession;
    /** A device slideshow's copy, put on the server before `session` has a link to show. */
    copy?: DeviceCopySession | null;
    /** False for a slideshow without a picture to copy (video clips only): no "Update the link". */
    copyUpdatable?: boolean;
    subject: ShareSubject;
    /** Leaves for the video sheet, offered where no link could be made. */
    onVideoInstead: () => void;
    /** Closes the whole Share flow; Back closes only the session's sheet (back to chooser). */
    onClose: () => void;
  } = $props();

  const translator = getTranslator();
  const { t } = translator;
  const background = new BackgroundAction((error) => session.log(error));

  // svelte-ignore state_referenced_locally
  let view = $state.raw<ShareLinkState>(session.state);
  onMount(() => session.subscribe((next) => (view = next)));
  let copyView = $state.raw<DeviceCopyState | null>(initialOf(() => copy?.state ?? null));
  onMount(() => copy?.subscribe((next) => (copyView = next)));

  const FAILED_TEXT: Readonly<Record<ShareLinkRequest, MessageKey>> = {
    load: "share.loadFailed",
    create: "share.createFailed",
    changeExpiry: "share.changeFailed",
    turnOff: "share.turnOffFailed",
  };
  const COPY_FAILED_TEXT: Readonly<Record<CopyFailure, MessageKey>> = {
    unanswered: "share.copyFailed",
    noRoom: "share.copyNoRoom",
    updateUnanswered: "share.updateFailed",
    updateNoRoom: "share.updateNoRoom",
    unexpected: "common.unexpectedError",
    unread: FAILED_TEXT.load,
  };

  const confirming = $derived(view.sheet === SHARE_SHEET_VIEW.confirmTurnOff);
  /** The device copy's step while it has no link to show; null at the link. */
  const copyStep = $derived(
    copyView !== null && copyView.kind !== DEVICE_COPY_STEP.link ? copyView : null,
  );
  const copyMadeAt = $derived(copyView?.kind === DEVICE_COPY_STEP.link ? copyView.madeAt : null);
  function back(): void {
    copy?.close();
    session.close();
  }
  function close(): void {
    back();
    onClose();
  }

  const summary = $derived(shareSummary(translator, subject));
</script>

<ExportDialog
  labelId="share-sheet-title"
  title={confirming ? t("share.confirmTitle") : t("share.title")}
  subtitle={confirming ? null : summary}
  closeLabel={t("common.close")}
  closeOnScrim={view.pending === null}
  onClose={close}
  onBack={back}
  backLabel={t("common.back")}
>
  {#if confirming}
    <p class="confirm">{t("share.confirmText", { title: subject.title })}</p>
  {:else if copy !== null && copyStep !== null}
    <DeviceCopyBody
      view={copyStep}
      title={subject.title}
      hasMusic={subject.hasMusic}
      onMake={() => background.run(() => copy.makeLink())}
      onCancel={() => (copyStep.kind === DEVICE_COPY_STEP.copying ? copy.cancel() : back())}
      onRetry={() => background.run(() => copy.retry())}
      {onVideoInstead}
      failedText={copyStep.kind === DEVICE_COPY_STEP.failed
        ? t(COPY_FAILED_TEXT[copyStep.failure])
        : ""}
    />
  {:else if view.link === undefined}
    {#if view.pending !== null}<p class="hint">{t("share.loading")}</p>{/if}
  {:else if view.link === null}
    {#if view.pending === SHARE_LINK_REQUEST.create}
      <p class="making" role="status">
        <span class="ring" aria-hidden="true"></span>{t("share.creating")}
      </p>
    {/if}
  {:else}
    <SharedLinkBody
      {session}
      link={view.link}
      changing={view.pending !== null}
      copied={view.copied}
      qrCodeShown={view.qrCodeShown}
      title={subject.title}
      hasMusic={subject.hasMusic}
      {copyMadeAt}
      onUpdate={copyUpdatable
        ? () => background.run(() => copy?.update() ?? Promise.resolve())
        : null}
    />
  {/if}
  {#if !confirming && session.atHomeNetworkAddress}
    <Notice tone="warn">
      <b>{t("share.homeNetworkStrong")}</b>{t("share.homeNetworkAfter")}
    </Notice>
  {/if}
  {#if copyStep === null && view.unanswered !== null}
    <Notice tone="error">
      {t(FAILED_TEXT[view.unanswered])}
      {#snippet actions()}
        <button class="btn" type="button" onclick={() => background.run(() => session.retry())}>
          {t("server.tryAgain")}
        </button>
        {#if view.unanswered === SHARE_LINK_REQUEST.create}
          <button class="btn" type="button" onclick={onVideoInstead}>
            {t("share.videoInstead")}
          </button>
        {/if}
      {/snippet}
    </Notice>
  {/if}
  {#if copyStep === null && view.makeFailed}
    <Notice tone="error">
      {t("common.unexpectedError")}
      {#snippet actions()}
        <button class="btn" type="button" onclick={() => inBackground(session.makeLink())}>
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
  {#if confirming}
    <footer>
      <button class="btn ghost" type="button" onclick={() => session.cancelTurnOff()}>
        {t("common.cancel")}
      </button>
      <button
        class="btn danger"
        type="button"
        disabled={view.pending !== null}
        onclick={() => background.run(() => session.turnOff())}
      >
        {t("share.turnOff")}
      </button>
    </footer>
  {:else if view.link && copyStep === null}
    <footer class="split">
      <button class="btn danger-text" type="button" onclick={() => session.askTurnOff()}>
        <Icon name="unlink" />{t("share.turnOff")}
      </button>
      <button class="btn" type="button" onclick={close}>
        {t("share.done")}
      </button>
    </footer>
  {/if}
</ExportDialog>

<style>
  .making {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin: 0;
    padding: 20px 0;
  }
  .confirm {
    margin: 0;
    line-height: 1.5;
  }
  footer.split {
    justify-content: space-between;
  }
  .danger-text {
    border-color: transparent;
    background: transparent;
    color: var(--gl-danger-text);
  }
  .danger-text:hover {
    background: color-mix(in srgb, var(--gl-coral) 14%, var(--gl-surface));
  }
</style>
