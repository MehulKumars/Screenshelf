# Screenshelf

Find any screenshot by describing it. For Android and iOS.

[![Searching "shoes" finds the sneakers in a wall of screenshots](docs/images/demo.webp)](docs/demo.mp4)

**[Watch the full demo](docs/demo.mp4)** (48 seconds, with sound). It is filmed from the app's own interface, with made-up
screenshots.

![The wall, spotlight search, the viewer, the shelf and tidy up](docs/images/preview.png)

Search "shoes" and it finds the sneakers. Search "bill last month", type "sneekers" by mistake, or say it out loud. Every
result is cropped to the part that matched and lit there, so you can read the answer without opening anything.

- **Sorted automatically** into receipts, tickets, chats, recipes, code and more, with tags and titles taken from the screenshot itself
- **Works without text** too, by recognising what is in the picture
- **Reads Hindi** on Android, and understands words like *khana* and *paisa* in searches
- **Private.** No account, no uploads. The Android app does not have permission to use the internet
- **Vault** for passwords, cards and IDs: encrypted, and removed from your gallery
- **Tidy up** duplicates, expired codes and old tickets

## Try it on Android

Open the latest successful run of the [Android workflow on `main`](../../actions/workflows/android.yml?query=branch%3Amain+is%3Asuccess) that
built the app (a night with nothing new has no download), download `screenshelf-android-phone`, unzip it, and open the APK on your phone. Your phone will ask you to allow installing from
that source. These builds are signed with a public test key: fine for trying out, not for a store.

## Develop

You need Node 22. For Android, Android Studio with JDK 17. For iOS, a Mac with Xcode.

    npm install
    npm run preview     # the interface in a browser, with sample screenshots
    npm run android     # on a connected phone or emulator
    npm run ios
    npm run check       # types, lint and tests
    node e2e/preview.mjs  # tries every gesture, with the preview running
    demo/make.sh        # films the demo again after the interface changes

It uses its own native code, so it does not run in Expo Go.

Nothing goes to `main` until it has passed:

1. `bash scripts/check.sh` passes. It runs before every push once you have done `git config core.hooksPath .githooks`,
   and GitHub runs the same command on every pull request that changes more than
   documentation.
2. For changes a phone would notice, the Android and iOS workflows are started on the branch by hand. Those are practice
   runs: read the result in the log, because a failure does not mark them as failed.
3. The pull request is merged. Each phone test also runs at night when something that could change its app did.

| Folder | What is in it |
| --- | --- |
| `src/core` | Understanding searches and screenshots. Plain TypeScript with no phone dependencies |
| `src/db` | Schema, library and ranking |
| `src/indexer` | Keeps the library in step with the phone |
| `src/vault` | Encrypted screenshots |
| `src/platform` | Everything that talks to the phone |
| `src/app`, `src/ui`, `src/state` | Screens, components and app state |
| `modules/screenshot-reader` | Kotlin and Swift: finds screenshots, reads their text |
| `e2e` | Made-up screenshots, and tests that use the finished app on an Android emulator and an iPhone simulator |
| `demo` | Films the product demo from the real interface, and writes its music |

More: [plan](docs/PLAN.md), [research](docs/RESEARCH.md), [design](docs/DESIGN.md), [security](docs/SECURITY.md), [before launch](docs/LAUNCH.md)
