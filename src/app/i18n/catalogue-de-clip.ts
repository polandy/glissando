import type { Message } from "./messages.ts";

/** German copy of video slides (docs/dev/player/VIDEO_SLIDES.md); part of the German catalogue. */
export const deClip = {
  "clip.badge": "Video",
  "clip.badgeLength": "Video, {length}",
  "clip.tileLabelLength": ", Clip von {length}",
  "clip.cutFlag": "Ausschnitt",
  "clip.longNotice": {
    one: "{count} Clip ist länger als {max}. In der Diashow läuft ein Ausschnitt bis {max}; du wählst ihn später im Clip-Editor.",
    other:
      "{count} Clips sind länger als {max}. In der Diashow läuft jeweils ein Ausschnitt bis {max}; du wählst ihn später im Clip-Editor.",
  },
  "clip.refusedUnplayable":
    "„{fileName}“ lässt sich auf diesem Gerät nicht abspielen. Das Format wird hier nicht unterstützt.",
  "clip.refusedTooLarge":
    "„{fileName}“ ist größer als die {max}, die dieses Gerät aufnehmen kann, und wird übersprungen.",
  "clip.refusedTooShort": "„{fileName}“ ist kürzer als {min} und wird nicht übernommen.",
  "clip.crumb": "Clip {number}",
  "clip.previewLabel": "Vorschau des Ausschnitts",
  "clip.scrub": "Position im Ausschnitt",
  "clip.play": "Abspielen",
  "clip.pause": "Pause",
  "clip.previewFailed": "Dieses Gerät kann den Clip nicht abspielen.",
  "clip.missing": "Der Clip liegt nicht mehr auf diesem Gerät.",
  "clip.strip": "Ausschnitt wählen",
  "clip.noSound": "Kein Ton in diesem Clip",
  "clip.soundUnreadable": "Ton kann hier nicht gelesen werden",
  "clip.handleStart": "Anfang",
  "clip.handleEnd": "Ende",
  "clip.from": "Von",
  "clip.to": "Bis",
  "clip.inFilm": "In der Diashow: {length}",
  "clip.sound": "Ton",
  "clip.soundOn": "An",
  "clip.soundOff": "Aus",
  "clip.volume": "Lautstärke",
  "clip.volumeValue": "{percent} %",
  "clip.duck": "Musik währenddessen leiser",
  "clip.transitionNote":
    "Der Übergang zur nächsten Slide läuft in den letzten {length} des Ausschnitts mit.",
  "clip.reset": "Zurücksetzen",
  "clip.done": "Fertig",
  "clip.resetDone": "Clip zurückgesetzt",
  "clip.soundReading": "Ton wird gelesen …",
} as const satisfies Record<string, Message>;
