import type { ClipToDecode } from "../clip-check";
import type { OpenVideo } from "./clip-frames";
import { openClipFile } from "./open-clip";

/** Video decodable, plus audio if the clip has a sound track (it needs no decoder otherwise). */
export async function canDecodeClip(
  { src, withSound }: ClipToDecode,
  openVideo: OpenVideo,
): Promise<boolean> {
  const clip = await openClipFile(await openVideo(src));
  if (clip === null) {
    return false;
  }
  try {
    const needsAudio = withSound && clip.audio !== null;
    const [video, audio] = await Promise.all([
      clip.video.canDecode(),
      needsAudio ? clip.audio?.canDecode() : true,
    ]);
    return video && audio === true;
  } finally {
    clip.dispose();
  }
}
