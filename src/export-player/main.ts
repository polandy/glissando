// The exported page's script (docs/dev/HTML_EXPORT.md), one self-contained bundle; no Svelte.
import { canFullscreen } from "../ui-kit/fullscreen";
import { MEDIA_TYPE_ATTRIBUTE } from "../html-export/page-contract";
import { createMusicAudioContext } from "../player/browser/platform";
import { decodeClipSound } from "../video-export/browser/decode-clip-sound";
import { MutableMusicOutput } from "./mutable-music-output";
import { readPageData, withSongUrls, type PageBlock } from "./page-data";
import { startInlineDecodeWorker } from "./inline-decode-worker";
import { createPagePlayer } from "./page-player";
import { loadCaptionFont, showStartFailure } from "./page-start";
import { createPageView } from "./page-view";
import "./page.css";

function readBlock(id: string): PageBlock | null {
  const element = document.getElementById(id);
  return element === null
    ? null
    : { text: element.textContent, mimeType: element.getAttribute(MEDIA_TYPE_ATTRIBUTE) };
}

async function startPage(): Promise<void> {
  const data = readPageData(readBlock);
  // Each embedded song becomes one `blob:` URL for the page's lifetime.
  const slideshow = withSongUrls(data.slideshow, data.songs, (song) => URL.createObjectURL(song));
  const view = createPageView(document.body, {
    stateRoot: document.documentElement,
    title: data.slideshow.title,
    copy: data.copy,
    withFullScreen: canFullscreen(),
    withMusic: slideshow.music !== undefined,
  });
  await loadCaptionFont();
  const music = new MutableMusicOutput(createMusicAudioContext);
  createPagePlayer(view, music, startInlineDecodeWorker, {}, decodeClipSound).show({
    slideshow,
    openPicture: data.openPicture,
    readVideo: data.readVideo,
  });
  // Only now is a click on Play heard; an error the player raised meanwhile stays shown.
  if (view.state === "loading") view.showState("start");
}

startPage().catch(showStartFailure);
