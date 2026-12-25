import type { NetworkStatus } from "../../immich/immich-availability";
import type { LibraryStore } from "../../library/library-store";
import { sampleMediaId, SAMPLE_TRACKS, type SampleTrack } from "../../sample-music/sample-tracks";
import { suggestSong } from "../../sample-music/suggest-song";
import type { SampleSongPickPorts } from "./sample-song-pick";

export interface SuggestedTrackPorts {
  readonly store: Pick<LibraryStore, "listSlideshows">;
  readonly network: Pick<NetworkStatus, "isOnline">;
}

/** The song `suggestSong` names for this library and device (ADR-0067). */
export async function pickSuggestedTrack(
  { store, network }: SuggestedTrackPorts,
  sampleMusic: Pick<SampleSongPickPorts, "hasMusic">,
): Promise<SampleTrack | undefined> {
  const slideshows = await store.listSlideshows();
  const used = slideshows.flatMap((slideshow) => slideshow.songs);
  const held = await Promise.all(
    SAMPLE_TRACKS.map((track) => sampleMusic.hasMusic(sampleMediaId(track.id))),
  );
  const id = suggestSong({
    onDevice: new Set(SAMPLE_TRACKS.filter((_, index) => held[index]).map((track) => track.id)),
    usedBefore: used.flatMap((song) =>
      SAMPLE_TRACKS.filter((track) => track.id === song.sampleTrack).map((track) => track.id),
    ),
    online: network.isOnline(),
  });
  return SAMPLE_TRACKS.find((track) => track.id === id);
}
