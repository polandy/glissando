import type { MusicOutput } from "../../player";
import type { Route } from "./route";

/** Call within the tap: iOS starts the music later only if it was unlocked inside a gesture. */
export function startPlaying(
  ports: {
    readonly musicOutput: Pick<MusicOutput, "unlock">;
    readonly navigator: { open(route: Route): void };
  },
  slideshowId: string,
  pictureId?: string,
): void {
  ports.musicOutput.unlock();
  ports.navigator.open({
    screen: "player",
    slideshowId,
    ...(pictureId === undefined ? {} : { pictureId }),
  });
}
