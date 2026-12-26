<script lang="ts" module>
  /** The link row's state: absent without a server library, or the slideshow's link. */
  export type ShareChooserLink =
    | { readonly kind: "absent" }
    | {
        /** A device slideshow's link needs a copy on the Glissando server first. */
        readonly kind: "server" | "device";
        /** Null while the slideshow is not shared (or not yet known). */
        readonly shared: { readonly expired: boolean } | null;
      };
</script>

<script lang="ts">
  import { getTranslator } from "../../../i18n/context";
  import type { ExportMenuState } from "../../../glissando-file/export-menu";
  import { shareSummary } from "../../../share-link/share-summary";
  import type { ShareSubject } from "../../../share-link/share-subject";
  import ExportDialog from "../export-sheet/ExportDialog.svelte";
  import ShareOption from "./ShareOption.svelte";

  /** "Share" (share_link/IN_THE_APP.md): link, video, TV, web page, file; a row opens its sheet. */
  let {
    subject,
    link,
    exportState,
    onServer,
    videoNoApple,
    onChooseLink,
    onChooseVideo,
    onChooseWebPage,
    onChooseFile,
    onChooseTv,
    runningTvCode = null,
    serverReachable = true,
    onClose,
  }: {
    subject: ShareSubject;
    link: ShareChooserLink;
    exportState: ExportMenuState;
    /** The slideshow lives on the server: its file is pictures pulled from Immich. */
    onServer: boolean;
    /** The video made here would have no sound on Apple devices (Opus instead of AAC). */
    videoNoApple: boolean;
    onChooseLink: () => void;
    onChooseVideo: () => void;
    onChooseWebPage: () => void;
    onChooseFile: () => void;
    /** Absent: no TV can be reached, so there is no "Watch together" group. */
    onChooseTv?: (() => void) | undefined;
    /** The TV code this slideshow plays on. */
    runningTvCode?: string | null;
    /** False: the link and TV rows need the server and wait for it. */
    serverReachable?: boolean;
    onClose: () => void;
  } = $props();

  const PERCENT = 100;
  const translator = getTranslator();
  const { t, formatBytes } = translator;
  const linked = $derived(link.kind === "absent" ? null : link);
  const needsServer = $derived(serverReachable ? null : t("share.needsServer"));
  const rowText = $derived(
    link.kind === "device" ? t("share.rowText") + t("share.rowCopyNote") : t("share.rowText"),
  );

  const tvText = $derived(
    runningTvCode === null ? t("share.tvText") : t("share.tvRunning", { code: runningTvCode }),
  );

  const fileText = $derived.by(() => {
    if (exportState.kind === "this") {
      return t("glissandoFile.exportRunning", {
        percent: Math.round(exportState.fraction * PERCENT),
      });
    }
    if (exportState.kind === "other") return t("glissandoFile.exportAfterRunning");
    if (onServer) return t("server.exportHint");
    return exportState.sizeBytes === null
      ? t("share.fileTextUnknown")
      : t("share.fileText", { size: formatBytes(exportState.sizeBytes) });
  });
</script>

{#snippet best()}
  <span class="pill best">{t("share.best")}</span>
{/snippet}

{#snippet live()}
  <i class="live"></i>
{/snippet}

<ExportDialog
  labelId="share-chooser-title"
  title={t("share.sheetTitle")}
  subtitle={shareSummary(translator, subject)}
  closeLabel={t("common.close")}
  closeOnScrim
  {onClose}
>
  <section class="group" aria-labelledby="share-group-send">
    <h3 class="eyebrow" id="share-group-send">{t("share.groupSend")}</h3>
    {#if linked !== null && linked.shared === null}
      <ShareOption
        icon="link"
        title={t("share.rowTitle")}
        text={needsServer ?? rowText}
        badge={serverReachable ? best : undefined}
        waiting={!serverReachable}
        onChoose={onChooseLink}
      />
    {:else if linked?.shared?.expired}
      <ShareOption
        icon="link"
        title={t("share.rowExpiredTitle")}
        text={needsServer ?? t("share.rowExpiredText")}
        waiting={!serverReachable}
        onChoose={onChooseLink}
      />
    {:else if linked !== null}
      <ShareOption
        icon="link"
        title={t("share.rowSharedTitle")}
        text={needsServer ?? t("share.rowSharedText")}
        waiting={!serverReachable}
        onChoose={onChooseLink}
      >
        {#snippet badge()}
          <span class="pill on"><i></i>{t("share.on")}</span>
        {/snippet}
      </ShareOption>
    {/if}
    <ShareOption
      icon="film"
      title={t("share.videoTitle")}
      text={t("share.videoText")}
      note={videoNoApple ? t("videoExport.appleNote") : undefined}
      badge={linked === null || !serverReachable ? best : undefined}
      onChoose={onChooseVideo}
    />
  </section>
  {#if onChooseTv !== undefined}
    <section class="group" aria-labelledby="share-group-watch">
      <h3 class="eyebrow" id="share-group-watch">{t("share.groupWatch")}</h3>
      <ShareOption
        icon="tv"
        title={t("share.tvTitle")}
        text={needsServer ?? tvText}
        badge={runningTvCode === null || !serverReachable ? undefined : live}
        waiting={!serverReachable}
        onChoose={onChooseTv}
      />
    </section>
  {/if}
  <section class="group" aria-labelledby="share-group-keep">
    <h3 class="eyebrow" id="share-group-keep">{t("share.groupKeep")}</h3>
    <ShareOption
      icon="files"
      title={t("share.fileTitle")}
      text={fileText}
      onChoose={onChooseFile}
      waiting={exportState.kind === "other"}
    />
    <ShareOption
      icon="page"
      title={t("share.pageTitle")}
      text={t("share.pageText")}
      onChoose={onChooseWebPage}
    />
  </section>
</ExportDialog>

<style>
  .group {
    display: grid;
    gap: 8px;
  }
  .eyebrow {
    margin: 0;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: var(--gl-radius-pill);
    color: var(--gl-ink);
    font-size: var(--gl-size-small);
    font-weight: var(--gl-weight-semibold);
  }
  .on {
    background: var(--gl-mint-tint);
  }
  .best {
    background: var(--gl-accent-tint);
  }
  .live {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--gl-mint);
  }
  .pill i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--gl-mint);
  }
</style>
