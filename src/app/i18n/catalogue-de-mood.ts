import type { Message } from "./messages.ts";

/** German copy of the slideshow's mood (ADR-0045); part of the German catalogue. */
export const deMood = {
  "mood.resetDone": "Stimmung ausgeschaltet",
  "mood.nowCustom": "Keine Stimmung ist an",
  "mood.title": "Stimmung",
  "mood.calm": "Ruhig",
  "mood.lively": "Lebhaft",
  "mood.custom": "Keine Stimmung",
  "mood.byMood": "nach Stimmung",
  "mood.pictureTimesWithBeats": "~{seconds} · {beats} Beats",
  "mood.pictureTimesNoBeat": "~{seconds}",
  "mood.kenBurnsGentle": "Sanft",
  "mood.kenBurnsStrong": "Kräftig",
  "mood.transitionStandard": "Automatisch",
  "mood.transitionLong": "{name}, lang",
  "mood.transitionShort": "{name}, kurz",
  "mood.transitionMixedName": "Gemischt",
  "mood.whatItSets": "Was sie festlegt",
  "mood.calmSubtitle": "Langsam, sanft",
  "mood.livelySubtitle": "Schnell, auf dem Beat",
  "mood.customSubtitle": "Deine Einstellungen",
  "mood.hintMood":
    "Die Bilddauer folgt dem Beat des Songs. Bilder mit gewählter Bilddauer, gewähltem Übergang oder gewählter Bewegung behalten sie.",
  "mood.hintCustom":
    "Bilddauer, Übergänge und Bewegung, wie du sie an der Diashow eingestellt hast.",
  "mood.backToCustom": "Stimmung ausschalten",
  "mood.alreadyCustom": "Keine Stimmung ist an",
  "mood.sound": "Ton",
  "mood.energySwitch": "Folgt der Energie der Musik",
  "mood.energySwitchSubtitle":
    "Langsamer, wenn es leise ist, schneller, wenn es laut ist, ein starker Wechsel bei einem Drop",
  "mood.energyPictureTimesRange": "{from} – {to} · nach Energie",
  "mood.energyLiftLabel": "Wenn die Musik Fahrt aufnimmt",
  "mood.energyLiftValue": "Schnitt auf den Beat",
  "mood.hintMoodEnergy":
    "Die Stimmung bestimmt das durchschnittliche Tempo; die Energie macht es in leisen Passagen langsamer und in lauten schneller. Bilder mit gewählter Bilddauer, gewähltem Übergang oder gewählter Bewegung behalten sie.",
  "mood.hintCustomEnergy":
    "Deine Bilddauer bleibt der Durchschnitt. Mit „Musik füllen“ endet die Diashow weiterhin mit dem Song. Bilder mit gewählter Bilddauer behalten sie.",
  "mood.energyStripQuiet": "leise → länger",
  "mood.energyStripLoud": "laut → schneller",
} as const satisfies Record<string, Message>;
