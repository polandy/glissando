<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { ExportOutcome } from "../../../glissando-file/export-job";
  import type { ExportMenuState } from "../../../glissando-file/export-menu";
  import type { HtmlExportSession } from "../../../html-export/html-export-session";
  import type { ShareLinkSession } from "../../../share-link/share-link-session";
  import type { ShareLinkState } from "../../../share-link/share-link-state";
  import type { DeviceCopySession } from "../../../share-link/device-copy-session";
  import ShareSheet from "../../../share-link/ShareSheet.svelte";
  import type { ExportPreview } from "../../../video-export/slideshow-video-export";
  import type { VideoExportSession } from "../../../video-export/video-export-session";
  import type { SlideshowDetails, SlideshowStorage } from "../../view-models";
  import HtmlExportSheet from "../HtmlExportSheet.svelte";
  import GlissandoFileSheet from "./GlissandoFileSheet.svelte";
  import ShareChooser, { type ShareChooserLink } from "./ShareChooser.svelte";
  import ChunkLoadFailed from "../../../routes/ChunkLoadFailed.svelte";
  import RouteSkeleton from "../../../routes/RouteSkeleton.svelte";
  import { inBackground } from "../../../errors/background";

  /** Everything the Share button opens; picks the sheet on screen, any close calls `onClose`. */
  let {
    slideshow,
    storage,
    linkSession,
    deviceCopy = null,
    exportState,
    onExport,
    onOpened,
    newVideoExport,
    newHtmlExport,
    onShowOnTv,
    runningTvCode = null,
    serverReachable = true,
    onClose,
  }: {
    slideshow: SlideshowDetails;
    /** Where the slideshow lives; null while the server library is off. */
    storage: SlideshowStorage | null;
    /** The slideshow's link, a device slideshow's through its copy. The screen owns and ends it. */
    linkSession: ShareLinkSession | null;
    /** A device slideshow's copy on the Glissando server, whose link `linkSession` is. */
    deviceCopy?: DeviceCopySession | null;
    exportState: ExportMenuState;
    onExport: () => Promise<ExportOutcome>;
    /** The chooser opened: the Glissando file's size is due. */
    onOpened: () => void;
    newVideoExport: () => VideoExportSession<ExportPreview>;
    newHtmlExport: () => HtmlExportSession;
    /** Takes over from the whole flow; absent without a TV session. */
    onShowOnTv?: (() => void) | undefined;
    /** The TV code this slideshow plays on. */
    runningTvCode?: string | null;
    /** False: the link and the TV cannot be used now. */
    serverReachable?: boolean;
    onClose: () => void;
  } = $props();

  type Step = "chooser" | "link" | "video" | "page" | "file";

  let step = $state<Step>("chooser");
  const onLinkStep = () => step === "link";
  let videoExport = $state.raw<VideoExportSession<ExportPreview> | null>(null);
  let htmlExport = $state.raw<HtmlExportSession | null>(null);
  let videoNoApple = $state(false);
  // svelte-ignore state_referenced_locally
  let linkView = $state.raw<ShareLinkState | null>(linkSession?.state ?? null);

  const subject = $derived({
    title: slideshow.title,
    pictureCount: slideshow.pictures.length,
    durationSeconds: slideshow.durationSeconds,
    durationApproximate: slideshow.durationApproximate,
    hasMusic: slideshow.songCount > 0,
  });

  const clipsOnly = $derived(slideshow.pictures.every(({ clipMs }) => clipMs !== undefined));
  const link = $derived.by((): ShareChooserLink => {
    if (storage === null || linkSession === null) return { kind: "absent" };
    const shared = linkView?.link ?? null;
    if (deviceCopy === null) return { kind: "server", shared };
    // A copy holds no video clips (ADR-0034), so a slideshow of clips only gets no new link;
    // one it still has keeps its row, so it can be turned off.
    return clipsOnly && shared === null ? { kind: "absent" } : { kind: "device", shared };
  });

  onMount(() => {
    onOpened();
    // A throwaway session asks which sound codec the video would get; the note is advisory, so a failed probe shows none.
    const probe = newVideoExport();
    const stopProbe = probe.subscribe((next) => {
      videoNoApple = next.kind === "choose" && next.audioCodec === "opus";
    });
    inBackground(probe.open());
    const stopAll = () => {
      stopProbe();
      probe.close();
    };
    if (linkSession === null) return stopAll;
    const unsubscribe = linkSession.subscribe((next) => {
      linkView = next;
      // The link sheet closing on its own, Back or a turned-off link, lands on the chooser.
      if (onLinkStep() && next.sheet === "closed") step = "chooser";
    });
    return () => {
      unsubscribe();
      stopAll();
    };
  });

  // Read at open and on a reconnect; an open link sheet keeps its own state and notices.
  $effect(() => {
    if (!serverReachable || linkSession === null) return;
    untrack(() => {
      if (onLinkStep()) return;
      inBackground(deviceCopy !== null ? deviceCopy.load() : linkSession.load());
    });
  });

  function backToChooser(): void {
    step = "chooser";
    videoExport = null;
    htmlExport = null;
  }

  function chooseLink(): void {
    step = "link";
    if (deviceCopy !== null) inBackground(deviceCopy.open());
    else if (linkSession !== null) inBackground(linkSession.open());
  }

  function chooseVideo(): void {
    videoExport = newVideoExport();
    step = "video";
  }

  function videoInsteadOfLink(): void {
    deviceCopy?.close();
    linkSession?.close();
    chooseVideo();
  }

  function chooseWebPage(): void {
    htmlExport = newHtmlExport();
    step = "page";
  }
</script>

{#if step === "chooser"}
  <ShareChooser
    {subject}
    {link}
    {exportState}
    onServer={storage?.kind === "server"}
    {videoNoApple}
    onChooseLink={chooseLink}
    onChooseVideo={chooseVideo}
    onChooseWebPage={chooseWebPage}
    onChooseFile={() => (step = "file")}
    onChooseTv={onShowOnTv}
    {runningTvCode}
    {serverReachable}
    {onClose}
  />
{:else if step === "link" && linkSession !== null}
  <ShareSheet
    session={linkSession}
    copy={deviceCopy}
    copyUpdatable={!clipsOnly}
    {subject}
    onVideoInstead={videoInsteadOfLink}
    {onClose}
  />
{:else if step === "video" && videoExport !== null}
  {#await import("../VideoExportSheet.svelte")}
    <RouteSkeleton variant="strip" />
  {:then { default: VideoExportSheet }}
    <VideoExportSheet
      session={videoExport}
      coverUrl={slideshow.coverUrl}
      {onClose}
      onBack={backToChooser}
    />
  {:catch error}
    <ChunkLoadFailed
      {error}
      onError={(failure) => inBackground(Promise.reject(failure))}
      onBack={backToChooser}
    />
  {/await}
{:else if step === "page" && htmlExport !== null}
  <HtmlExportSheet
    session={htmlExport}
    coverUrl={slideshow.coverUrl}
    thumbnailUrls={slideshow.pictures.map((picture) => picture.thumbnailUrl)}
    {onClose}
    onBack={backToChooser}
  />
{:else if step === "file"}
  <GlissandoFileSheet {subject} {exportState} onSave={onExport} onBack={backToChooser} {onClose} />
{/if}
