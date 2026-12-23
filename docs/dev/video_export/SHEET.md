# Sheet

The Share sheet's "Video schicken" row (film icon, group "Jemandem schicken";
share_link/IN_THE_APP.md) opens `VideoExportSheet`, titled "Video schicken":
a dialog on desktop, a bottom sheet below 720 px. Its Back control (not shown while the export
runs) returns to the Share sheet; Close closes the whole flow. The sheet's frame (`export-sheet/ExportDialog`),
size radios, file row and saved note are shared with the web page export.

| State            | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| choose           | Title "Video schicken", subtitle "<title> · <duration> · mit Musik"; three preset radios under "Wofür ist es?" (PRESETS.md: the purpose, below it "<size name> · <resolution>", a refused one adding why; estimate on the option); with Opus audio one muted line that it will not play on iPhone, iPad or Apple TV; space note (lemon); mint note without a status role "Dauert etwa so lange wie die Diashow: <duration>. Lass Glissando im Vordergrund …" (it pauses behind another app and stops with the tab); Abbrechen / Video erstellen |
| running          | The last encoded frame as a preview with "2:15 / 5:40"; a mint progress bar; "Bild 4.067 von 10.200"; "noch etwa 3:24" (elapsed per frame × frames left, from an injected clock); "Lass Glissando im Vordergrund. Der Bildschirm bleibt an."; after a pause in the background a warning note with "OK" above it; "Abbrechen"                                                                                                                                                                                                                    |
| done             | File row (thumbnail, name, size, duration, resolution). With the picker: mint "Gespeichert", "Fertig". With `navigator.canShare({ files })`: "Schicken …" (share sheet). Otherwise "Herunterladen". Plus "Schließen"                                                                                                                                                                                                                                                                                                                            |
| storage-full     | Coral note: at which frame space ran out, the partial file deleted, how much is missing; "Andere Größe wählen" (back to choose, 720p selected) / "Schließen"                                                                                                                                                                                                                                                                                                                                                                                    |
| failed           | Coral note with the error; "Schließen"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| unsupported      | The capability copy above; "Schließen"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| clip-unsupported | Warning note "Clip n cannot be exported." (German: "Clip n lässt sich nicht exportieren."), n counting the show's video slides; "Schließen"                                                                                                                                                                                                                                                                                                                                                                                                     |

- While running, the screen is kept awake (`navigator.wakeLock`, requested again on
  `visibilitychange` when visible).
- A browser may suspend a hidden page; the work then stands still and carries on by itself when
  the page is shown. More than 5 s without a finished frame on a hidden page is such a pause,
  also after frames finished there. The sheet then says on return "Das Erstellen hat pausiert,
  während Glissando im Hintergrund war. Nichts ist verloren. Jetzt geht es weiter." until "OK"
  (focus moves to "Abbrechen"), and the time left does not count that gap. A shorter gap counts
  as usual and shows no note.
- "Abbrechen" stops at once: the encoders are closed, the muxer aborts the writable, and the
  OPFS file is deleted. With the picker, only the writer is aborted: File System Access writes
  into a swap file that only `close()` commits, so a file the user chose to overwrite keeps its
  old content and a new name stays the empty file the picker created, which a browser cannot
  delete.
- One export at a time; the sheet is modal while running. While running, ✕ reads "Abbrechen"
  and Esc cancels too; a tap on the scrim closes the sheet only where nothing is lost (not while
  running, not once done). Opened from the Share list, Esc steps back to the list in every other
  state (`ExportDialog`'s `onBack`); ✕ always closes. Closed, focus goes back to "Video schicken".
- While the browser is being probed, the sheet shows "Glissando prüft, was dieses Gerät kann …".
  A probe or a target that fails shows as failed.
- Below the done file row: with "Schicken …" the hint on the share menu, with "Herunterladen"
  "Schließen löscht die Kopie in Glissando; vorher herunterladen." A dismissed share sheet is no
  error.
- A refused wake lock (e.g. battery saver) is logged; the export runs on without it.
