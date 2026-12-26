# Design concept

The single binding source for UI work in Glissando. A UI change is checked against this concept
(`.claude/skills/pr-review/SKILL.md` §5a); where another document disagrees, this one wins and
the other is corrected. It consolidates what the app already does and decides what was
inconsistent. The live reference is the mockup [design-concept/index.html](design-concept/index.html):
tokens, every shared component in every state and three screens, with a light/dark and a
phone/desktop switch.

| Section                                                | Covers                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| Principles (below)                                     | What every decision is measured against                      |
| [Layout](design-concept/LAYOUT.md)                     | Breakpoints, screen frame, grids, platform variables         |
| [Tokens](design-concept/TOKENS.md)                     | Colour, spacing, type, radius                                |
| [Depth and motion](design-concept/DEPTH_AND_MOTION.md) | Elevation, layers, motion                                    |
| [Components](design-concept/COMPONENTS.md)             | Controls and their states                                    |
| [Patterns](design-concept/PATTERNS.md)                 | Containers, feedback, waiting, empty and error states        |
| [Interaction](design-concept/INTERACTION.md)           | Touch, keyboard, focus, undo and confirm, feedback over time |
| [Copy and tone](design-concept/COPY_AND_TONE.md)       | Language rules, typography of strings, glossary pointer      |
| [Accessibility](design-concept/ACCESSIBILITY.md)       | Contrast, reduced motion, screen readers                     |
| Checklist (below)                                      | How a reviewer checks a UI change in minutes                 |
| [Follow-ups](design-concept/FOLLOW_UPS.md)             | Where today's UI departs from the concept, one line per item |

Detail that the concept does not repeat stays where it is and is secondary to it:
[BRAND.md](BRAND.md) (logo, fonts, the full colour table), [COPY.md](COPY.md) (the glossary),
the screen specs under [app/](app/), UI ADRs, [SCREEN_READER_CHECKLIST.md](SCREEN_READER_CHECKLIST.md).

A token marked **new** is decided here and not in `src/styles/tokens.css` yet. The first change
that needs it adds it with exactly the name and value given; until then the listed raw value is
the only one allowed in its place.

## Principles

1. **The pictures bring the colour.** Surfaces are neutral, peach is the one accent and marks
   the one main action of a view; mint, lemon, coral and lilac only report a status.
   - Do: one `.btn.primary` per screen, sheet or dialog; everything else default or ghost.
   - Don't: a second accent button, a coloured card, a status colour as decoration or body text.
2. **Automatic first; a choice is visible and reversible.** Every setting starts on Automatic
   and gives a good slideshow untouched. A value set by hand is marked "Chosen" where it shows,
   and one step leads "Back to automatic".
   - Do: a "Chosen" pill on the section, a badge on the picture, a reset button beside it.
   - Don't: a required setting before the first play; a chosen value that looks like the default.
3. **Say and show what the viewer will see.** A control names its outcome, a preview beats a
   number, a helper line describes the result on screen.
   - Do: "Crossfade to picture 4, 0.6 s."; a live preview in the Mood sheet.
   - Don't: mechanism words ("Export", "Render"), internal terms, a number without its unit.
4. **Nothing is lost, nothing asks twice.** A change applies at once and can be undone; a
   question is asked only when undo is impossible. Long work runs in the background with a
   labelled progress and a Cancel.
   - Do: remove the pictures, show "3 pictures removed · Undo".
   - Don't: "Are you sure?" before a reversible step; a spinner without words; a blocked app
     for work that could run behind it.
5. **Phone first, one app everywhere.** The phone layout is the base; at 720 and 1024 px it
   reflows, it never becomes another app. Every action works by touch, mouse and keyboard.
   - Do: the same components and words at every width; a visible control for every action.
   - Don't: an action that shows only on hover, a desktop-only feature, a label that changes
     meaning between widths.
6. **Calm and steady.** Nothing jumps: an action never moves the control under the finger,
   content that arrives later has its room reserved, motion is short and explains a change.
   - Do: reserve the height of a late line; fade or glide within 300 ms.
   - Don't: layout shift after a tap, looping decoration, motion that ignores "reduce motion".

## Checklist: a UI change against this concept

Apply it to the PR's screenshots (320, 390, 820 and 1280 px, light and dark) and its
diff. Any "no" without an ADR or an approved mockup covering it blocks the PR.

1. **Tokens** — no raw colour, font size, weight, radius, z-index or duration in the diff;
   spacing is on the scale ([Tokens](design-concept/TOKENS.md),
   [Depth and motion](design-concept/DEPTH_AND_MOTION.md)).
2. **Reuse** — every control is a shared component or pattern from
   [Components](design-concept/COMPONENTS.md) / [Patterns](design-concept/PATTERNS.md); no new
   look-alike. A deliberate new pattern is added to the concept and the mockup in the same PR.
3. **One primary** — at most one accent button per screen, sheet or dialog; status colours
   only for status.
4. **States** — default, hover, focus, active/selected, disabled (with its reason), loading,
   empty and error exist and are shown or tested where they can occur.
5. **Both widths, both themes** — the screenshots look right at 320, 390, 820 and 1280 px, light and
   dark; breakpoints are 720 / 1024 only ([Layout](design-concept/LAYOUT.md)).
6. **Touch and keyboard** — targets reach 44 px under a coarse pointer; every action is
   reachable without hover and by keyboard, the focus ring is the standard one, focus returns
   to the opener when a layer closes ([Interaction](design-concept/INTERACTION.md)).
7. **Steady** — no layout shift after the action or when late content arrives; motion uses
   the duration tokens and has a reduced-motion form.
8. **Undo or confirm** — a reversible step has an Undo toast, an irreversible one a confirm
   dialog naming the outcome; never both, never neither.
9. **Waiting** — work over 1 s shows a labelled progress; over 10 s it can be cancelled or
   runs in the background; the end is announced.
10. **Copy** — glossary words only ([COPY.md](COPY.md)); outcome on the button, sentence case,
    punctuation per [Copy and tone](design-concept/COPY_AND_TONE.md); English and German both.
11. **Accessibility** — text contrast ≥ 4.5:1, marks and borders of controls ≥ 3:1; names on
    icon-only buttons; status changes announced once
    ([Accessibility](design-concept/ACCESSIBILITY.md)).
12. **Follow-ups** — the change does not add to [Follow-ups](design-concept/FOLLOW_UPS.md);
    an item it fixes is deleted from the list.
