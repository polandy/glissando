import type { SharePageLanguages, SharePageWords } from "../../share-page/share-page-words.ts";
import { de } from "../i18n/catalogue-de.ts";
import { en } from "../i18n/catalogue-en.ts";
import type { Catalogue } from "../i18n/messages.ts";

/** The share page's words in both languages, for the build (build/share-page-plugin.ts). */
export function sharePageLanguages(): SharePageLanguages {
  return { de: sharePageWords(de), en: sharePageWords(en) };
}

function sharePageWords(catalogue: Catalogue): SharePageWords {
  return {
    eyebrow: catalogue["sharePage.eyebrow"],
    summary: catalogue["htmlPage.summary"],
    pictures: catalogue["units.pictures"],
    withMusic: catalogue["htmlExport.withMusic"],
    withoutMusic: catalogue["htmlExport.withoutMusic"],
    madeWith: catalogue["sharePage.madeWith"],
    sampleMusicCredit: catalogue["sampleMusic.credit"],
    play: catalogue["htmlPage.play"],
    pause: catalogue["htmlPage.pause"],
    mute: catalogue["htmlPage.mute"],
    unmute: catalogue["htmlPage.unmute"],
    fullScreen: catalogue["htmlPage.fullScreen"],
    timeline: catalogue["htmlPage.timeline"],
    playAgain: catalogue["htmlPage.playAgain"],
    cannotPlay: catalogue["htmlPage.cannotPlay"],
    playWithSound: catalogue["sharePage.playWithSound"],
    playsWithSound: catalogue["sharePage.playsWithSound"],
    remoteOffer: catalogue["sharePage.remoteOffer"],
    turnPhone: catalogue["sharePage.turnPhone"],
    loadingFirst: catalogue["sharePage.loadingFirst"],
    loadingLate: catalogue["sharePage.loadingLate"],
    goneTitle: catalogue["sharePage.goneTitle"],
    goneText: catalogue["sharePage.goneText"],
    expiredTitle: catalogue["sharePage.expiredTitle"],
    expiredText: catalogue["sharePage.expiredText"],
    unreachableTitle: catalogue["sharePage.unreachableTitle"],
    unreachableText: catalogue["sharePage.unreachableText"],
    tryAgain: catalogue["server.tryAgain"],
    noscript: catalogue["sharePage.noscript"],
    appName: catalogue["app.name"],
    tvPairTitle: catalogue["tvPage.pairTitle"],
    tvScanCaption: catalogue["tvPage.scanCaption"],
    tvCodeCaption: catalogue["tvPage.codeCaption"],
    tvAllowSound: catalogue["tvPage.allowSound"],
    tvSoundAllowed: catalogue["tvPage.soundAllowed"],
    tvConnectedTitle: catalogue["tvPage.connectedTitle"],
    tvConnectedText: catalogue["tvPage.connectedText"],
    tvEndedTitle: catalogue["tvPage.endedTitle"],
    tvEndedText: catalogue["tvPage.endedText"],
    tvUnreachableTitle: catalogue["tvPage.unreachableTitle"],
    tvUnreachableText: catalogue["tvPage.unreachableText"],
    tvControlWithPhone: catalogue["tvPage.controlWithPhone"],
    tvScanToControl: catalogue["tvPage.scanToControl"],
    tvQrCode: catalogue["tvPage.qrCode"],
    tvNotePlaying: catalogue["tvPage.notePlaying"],
    tvNotePaused: catalogue["tvPage.notePaused"],
    tvNoteNext: catalogue["tvPage.noteNext"],
    tvNotePrevious: catalogue["tvPage.notePrevious"],
    tvNoteVolume: catalogue["tvPage.noteVolume"],
  };
}
