# Copy — the glossary

One word per concept, in every user-facing string, the user guide and the mockups. The English
column is the word in the catalogue `src/app/i18n/catalogue-en*.ts`, the German column its
mirror in `catalogue-de*.ts`. A string that uses another word for one of these concepts is a
defect; `src/app/i18n/catalogue-glossary.test.ts` greps the English catalogue for the banned
variants and fails on the first one.

| Concept                           | English                                        | German                                       | Not                                                   |
| --------------------------------- | ---------------------------------------------- | -------------------------------------------- | ----------------------------------------------------- |
| the whole work                    | slideshow                                      | Diashow                                      | show, film, Slideshow (German)                        |
| what goes in                      | pictures (and videos where it matters)         | Bilder (und Videos)                          | media, photos                                         |
| a video item                      | clip                                           | Clip                                         | video (that is the MP4 export, see "keep & share")    |
| the MP4 export                    | video                                          | Video                                        | clip, film                                            |
| one piece of music                | song                                           | Song                                         | track, title, soundtrack                              |
| all the music                     | music                                          | Musik                                        | playlist, soundtrack                                  |
| the automatic value, state        | Automatic                                      | Automatisch                                  | Default, Own, Custom, "own choice"                    |
| reset to it, action               | Back to automatic                              | Zurück auf Automatisch                       | Reset, Default, "Back to crossfade / None / levelled" |
| the value set by hand, state      | Chosen                                         | Gewählt                                      | Own, Custom, "own choice"                             |
| time per picture                  | Picture length                                 | Bilddauer                                    | Duration, Picture times, seconds per picture          |
| taking away, reversible           | Remove                                         | Entfernen                                    | Discard, Clear                                        |
| taking away, for good             | Delete (a slideshow only)                      | Löschen (nur eine Diashow)                   | Remove                                                |
| parking a picture                 | Set aside / Take in                            | Beiseitelegen / Aufnehmen                    | Remove, hide                                          |
| keep & share, the entry           | Share                                          | Teilen                                       | Export                                                |
| keep & share, send                | Send                                           | Schicken                                     | "Share" as a row or button action, Export             |
| keep & share, save                | Save                                           | Speichern                                    | Export, "sichern" in a Share row or sheet title       |
| the update ask                    | Please update Glissando                        | Bitte aktualisiere Glissando                 | Upgrade                                               |
| the server                        | Glissando server                               | Glissando-Server                             | server, backend                                       |
| made smaller for a device         | downscaled                                     | verkleinert                                  | downsized, downscales                                 |
| two pictures on one slide         | pair / Split / Pair again                      | Paar / Trennen / Wieder als Paar             | Unpair, Separate, Detach                              |
| the full-screen view              | Full screen                                    | Vollbild                                     | Fullscreen, View full screen                          |
| the part of a clip or song        | Excerpt                                        | Ausschnitt                                   | Trimmed, clip (for music), Cut                        |
| the transition without fade       | Hard cut                                       | Harter Schnitt                               | Cut (collides with the excerpt)                       |
| the settings fold                 | More settings                                  | Weitere Einstellungen                        | Fine settings                                         |
| the originals                     | pictures ("your pictures stay where they are") | Bilder ("deine Bilder bleiben, wo sie sind") | photos, originals                                     |
| length before the beats are found | ca. 1:38 (`units.approximateDuration`)         | ca. 1:38                                     | about, approx.                                        |

Rules beyond the table:

- Anrede: du. German addresses the user as "du" ("Deine Einstellungen"), never "Sie"/"Ihr".
  The catalogue test rejects them as address.
- The word stays the same across screens, toasts, dialogs and the user guide; a concept is
  never introduced under a second name "for variety".
- A button says the outcome ("Save", "Remove"), never the mechanism ("Export", "Clear").
- German keeps the English loan words the table lists (Clip, Song) and compounds the rest with a
  hyphen (Glissando-Server).
- A helper line says what the viewer will see ("Crossfade to picture 4, 0.6 s."), never how the
  app works it out.
