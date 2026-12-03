# Screen-reader walkthrough (VoiceOver, TalkBack)

A hand test of the core flow; run it on iOS (VoiceOver) and Android (TalkBack) with the installed PWA.
Mark each line pass or fail; note what the reader said when it fails.

Progress is spoken in steps of 10 % by a hidden live region (`ProgressAnnouncer`), so a long job is
announced about ten times, not on every picture.

## 1. Start

- [ ] The page language is read in the language chosen in settings (switch to English, reload: English voice).
- [ ] The library cards are reachable by swipe; each has a name and an actions menu button.
- [ ] A running subject search is announced ("Searching for subjects: 30 %") and stops when done.

## 2. Import

- [ ] Each step of the import has a heading; Next and Back are named.
- [ ] Adding pictures: "Importing pictures: 10 %" … is announced; the finished state is reachable.
- [ ] An error (e.g. an unreadable file) is announced at once.

## 3. Edit

- [ ] A picture opens in the editor; sliders and the focus line have names and values.
- [ ] Moving a slide to another place announces the new number.

## 4. Play

- [ ] Opening the player moves focus into it; the slideshow title is announced as the dialog.
- [ ] The picture area is one button named "Show or hide controls"; it toggles the controls.
- [ ] Play/Pause, previous/next, the position slider and Close are named.
- [ ] Captions are read as each slide comes on screen.
- [ ] Esc / Close returns focus to where the player was opened.

## 5. Export

- [ ] Video export: "Creating the video: 10 %" … is announced; Cancel is named.
- [ ] Web page export: "Creating the web page: 10 %" … is announced.
- [ ] The saved note is announced when the export is done.
