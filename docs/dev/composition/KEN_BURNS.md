# Ken Burns

Zoom alternates in/out by slide index between `MIN_KEN_BURNS_ZOOM` and 1.2; a gentle horizontal
pan alternates direction with it. The motion swings around the picture's focus — the centre of
the subject box the on-device detection found (`PictureFocus`, ADR-0012), each pan end kept
inside the picture. The box surrounds the whole group (ADR-0029), so when it is wider or taller
than the frame at zoom 1.2 (its larger side grown by 15%) the motion's largest zoom drops until
it fits, down to 1. Without a subject (nothing found, or not looked at yet) a portrait picture's
centre is raised toward where faces usually sit and a landscape picture's stays in the middle.
Easing is always `linear`. A picture with a chosen motion (set in the picture editor, stored as
`StoredPicture.kenBurns`, ADR-0006) plays that one instead, wherever it sits, with the same
easing (`pictureKenBurns`): the automatic motion follows the position, an own one stays with
its picture. A composed pair's two halves (`pairKenBurns`) each get the automatic motion for
the slide index, aimed at their own focus, but with no horizontal pan — `from.centerX` equals
`to.centerX` — so the two stay in step; the zoom still alternates by index, the same direction
for both halves.

The automatic motion's strength scales its zoom and pan (`KEN_BURNS_STRENGTHS`): the standard is
1, `gentle` 0.5, `strong` 1.4 and `none` 0, which holds the picture still. Under a mood
([MOOD](../app/slideshow-editing/MOOD.md), ADR-0045) it is the mood's; without one it is the
slideshow's own `motion`, the standard when absent. A chosen motion is never scaled. The picture on a
title, closing or chapter slide of its own is not scaled either, except that without a mood the
slideshow's `none` holds it still too.

A picture's measured sharpness on screen (`focus.sharpness`, ADR-0061) caps the automatic
motion: `maxZoomForSharpness` turns it into the largest zoom at which the frame stays above
`SOFT_ON_SCREEN_SHARPNESS` — zooming by z divides the score by about z² — never below
`SMALLEST_ZOOM_TRAVEL`. It lowers a subject's zoom and both ends of a scenery sweep; a focus
without a sharpness (an older file) is not capped.
