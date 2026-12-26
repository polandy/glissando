<script lang="ts">
  import type { ImmichAvailabilityState } from "../../immich/immich-availability";
  import type { ImmichAlbum, ImmichPerson, ImmichPhoto } from "../../immich/immich-client";
  import type { StoredSlideshow } from "../../library/stored-slideshow";
  import type { AddPicturesFlow } from "../add-pictures/add-pictures-flow";
  import type { AddPicturesSession } from "../add-pictures/add-pictures-session";
  import AddPicturesRoute from "../add-pictures/AddPicturesRoute.svelte";
  import { getTranslator } from "../i18n/context";
  import type { ImmichBrowsers } from "../immich/immich-browsers";
  import type { ImmichSlideshowFlow } from "../start/immich-slideshow-flow";
  import type { Route } from "../navigation/route";
  import type { AppServices } from "../wiring/services";
  import ChunkLoadFailed from "./ChunkLoadFailed.svelte";
  import RouteSkeleton from "./RouteSkeleton.svelte";
  import { inBackground } from "../errors/background";

  /** The add screen and Immich browser; feeds the intake of the screen that opened it. */
  let {
    route,
    immichSlideshows,
    addSession,
    addFlow,
    immichBrowsers,
    services,
    immichState,
    onCopyAndAdd,
  }: {
    route: Extract<Route, { screen: "add" | "immich" }>;
    /** Makes a new slideshow from the pictures picked in Immich. */
    immichSlideshows: ImmichSlideshowFlow;
    addSession: AddPicturesSession | null;
    addFlow: AddPicturesFlow<AddPicturesSession>;
    immichBrowsers: ImmichBrowsers;
    services: Pick<
      AppServices,
      "store" | "serverLibrary" | "navigator" | "immich" | "reportError" | "reload"
    >;
    immichState: ImmichAvailabilityState;
    /** Copies a server slideshow to this device and adds the files to the copy. */
    onCopyAndAdd: (serverSlideshow: StoredSlideshow, files: readonly File[]) => void;
  } = $props();

  const { t } = getTranslator();
  // svelte-ignore state_referenced_locally
  const { store, serverLibrary, navigator, immich, reportError, reload } = services;

  function copyAndAdd(serverSlideshow: StoredSlideshow, files: readonly File[]): void {
    inBackground(addFlow.discard(true));
    onCopyAndAdd(serverSlideshow, files);
  }

  const adding = $derived(
    route.slideshowId !== null && addSession?.slideshowId === route.slideshowId ? addSession : null,
  );
  /** What the Immich browser feeds when adding to a slideshow. */
  const feed = $derived(
    adding && {
      intake: adding.intake,
      addPhotos: (photos: readonly ImmichPhoto[]) => adding.addImmichPhotos(photos),
      crumbs: [t("start.library"), adding.slideshow.title, t("add.title")],
      withVideos: adding.home === "device",
    },
  );
  /** What both kinds of Immich browser share. */
  function browsing(slideshowId: string | null) {
    return {
      missingPermissions: immichState.kind === "available" ? immichState.missingPermissions : [],
      thumbnailUrl: (photoId: string) => immich.client.thumbnailUrl(photoId),
      faceUrl: (personId: string) => immich.client.personThumbnailUrl(personId),
      onBack: () => navigator.back(),
      onOpenAlbum: (album: ImmichAlbum) =>
        navigator.open({ screen: "immich", opened: { kind: "album", id: album.id }, slideshowId }),
      onOpenPerson: (person: ImmichPerson) =>
        navigator.open({
          screen: "immich",
          opened: { kind: "person", id: person.id },
          slideshowId,
        }),
      onError: reportError,
      onReload: reload,
    };
  }
</script>

{#if route.screen === "add" && adding !== null}
  {@const slideshowId = route.slideshowId}
  <AddPicturesRoute
    session={adding}
    loadThumbnail={(id) =>
      (adding.home === "server" ? serverLibrary.store : store).thumbnailBlob(id)}
    loadPicture={(id) =>
      (adding.home === "server" ? serverLibrary.store : store).playbackPictureBlob(id)}
    onError={reportError}
    guardLeave={(guard) => navigator.guardLeave(guard)}
    onDiscard={(leave) => inBackground(addFlow.discard(leave))}
    onCommit={() => addFlow.commit()}
    onCopyAndAdd={(files) => copyAndAdd(adding.slideshow, files)}
    immich={immichState}
    onOpenImmich={() => navigator.open({ screen: "immich", opened: null, slideshowId })}
    onImmichSettings={() => navigator.open({ screen: "settings" })}
  />
{:else if route.screen === "immich" && route.slideshowId === null}
  {#key immichSlideshows.browsing}
    {#await import("../start/ImmichSlideshowRoute.svelte")}
      <RouteSkeleton variant="strip" />
    {:then { default: ImmichSlideshowRoute }}
      <ImmichSlideshowRoute
        flow={immichSlideshows}
        browser={immichBrowsers.for(immichSlideshows.browsing, immichSlideshows.withVideos)}
        opened={route.opened}
        {...browsing(null)}
      />
    {:catch error}
      <ChunkLoadFailed {error} onError={reportError} onBack={() => navigator.back()} />
    {/await}
  {/key}
{:else if route.screen === "immich" && feed !== null}
  {@const { opened, slideshowId } = route}
  {#key feed.intake}
    {#await import("../immich/ImmichIntakeRoute.svelte")}
      <RouteSkeleton variant="strip" />
    {:then { default: ImmichIntakeRoute }}
      <ImmichIntakeRoute
        intake={feed.intake}
        addPhotos={feed.addPhotos}
        browser={immichBrowsers.for(feed.intake, feed.withVideos)}
        parentCrumbs={feed.crumbs}
        {opened}
        {...browsing(slideshowId)}
        onAdded={() => slideshowId !== null && navigator.open({ screen: "add", slideshowId })}
      />
    {:catch error}
      <ChunkLoadFailed {error} onError={reportError} onBack={() => navigator.back()} />
    {/await}
  {/key}
{/if}
