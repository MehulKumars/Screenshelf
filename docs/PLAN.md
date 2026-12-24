# Plan

Find any screenshot by describing it. Everything happens on the phone.

## Architecture

    Photo library ──> modules/screenshot-reader (Kotlin / Swift)
                      list screenshots, read text, label picture, fingerprint
                              │
                              ▼
                      src/indexer      resumable queue, newest first
                              │
                              ▼
                      src/core         pure TypeScript, no phone needed to test
                      clean lines, category, tags, title, sensitive check
                              │
                              ▼
                      src/db           SQLCipher + FTS5 full-text index
                              │
                              ▼
                      src/app, src/ui  screens

| Choice | Why |
| --- | --- |
| React Native + Expo SDK 58, TypeScript | One codebase for both stores, native modules where it matters |
| Own Kotlin/Swift module instead of an OCR wrapper | One native call per screenshot, tall screenshots read in tiles, no image bytes crossing into JavaScript |
| ML Kit bundled (Android), Vision (iOS) | Offline, free, no model download |
| SQLite FTS5 with SQLCipher | Fast ranking, and the text of every screenshot is encrypted at rest |
| Precomputed related-word table | 26,000 words, no vector maths on the phone, explainable matches |

## Phases

**1. Search engine.** Query understanding, related words, typo tolerance, categories, tags, titles, sensitive detection,
schema, ranking. Tested against real SQLite. Target: under 100 ms on 10,000 screenshots.

**2. Import and reading.** Native module, resumable indexing, background catch-up, deleted-photo cleanup.

**3. Screens.** Wall, live search with voice, full-screen viewer, shelf, collections, tidy up, settings, welcome. Light and
dark. See [design](DESIGN.md).

**4. Security.** Encrypted index, app lock, hidden app-switcher preview, vault, no internet permission on Android.

**5. Builds.** Checks on every push, installable APK, iOS simulator build, and the finished app used end to end on an Android emulator and an iPhone simulator.

## Later, not in this version

| Idea | Why it waits |
| --- | --- |
| Describe a picture in a full sentence (CLIP) | Smallest listed model is about 94 MB and needs a download; labels cover the common case |
| Share sheet, home screen widget | Need extra app targets and signing set up on a real account |
| Reminders | Useful, but search has to be excellent first |
| Sync between phones | Needs end-to-end encryption designed properly |
