#!/usr/bin/env bash
# Screenshots of the screens behind a Glissando server, in Chromium, with the e2e fakes.
# Arguments go to `playwright test`. Output: scripts/ux-tour/shots/ or $UX_TOUR_OUT.
cd "$(dirname "$0")/../.." || exit 1
GLISSANDO_UX_TOUR=1 exec npx playwright test --project tour "$@"
