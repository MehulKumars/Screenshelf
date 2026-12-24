# Research

Checked on 24 December 2026. Store listings and reviews change, so re-check before launch.

## Who else does this

| App | Platform | Good at | Gap |
| --- | --- | --- | --- |
| Pixel Screenshots | Newer Pixels only | Natural-language search, reminders, collections, automatic processing | One reviewer had about 300 of 1,800 screenshots processed, with no button to do the rest. No sorting by source app or type, no cleanup, no timeline. AI summaries got prices and dates wrong. A 2026 update moved some processing to the cloud. |
| PixelShot | Android 11+ | Free, OCR on device, collections, notes | Sends the extracted text to a hosted language model. Nothing useful for screenshots without text. No background processing. |
| ScreenVault | iPhone | On-device OCR, categories, one-time price | One rating at time of check. Reviewer asked for batch actions everywhere, status bar excluded from names, and scroll position kept. |
| SnapSort | iPhone | Categories, one-time price | Two ratings, both 1 star. One buyer could not import their screenshots at all. Says "no cloud uploads", but its privacy label lists photos as collected. |
| SnapKeep | Mac only | Encryption, on-device summaries, strips metadata | Not on phones. |

Sources: [Android Authority review](https://www.androidauthority.com/pixel-screenshots-review-3476772),
[why one writer turned it off](https://www.androidauthority.com/google-made-me-turn-off-pixel-screenshots-3680197/),
[9to5Google on the cloud change](https://9to5google.com/2026/06/17/pixel-screenshots-cloud-ai/),
[PixelShot](https://www.androidauthority.com/pixelshot-app-3501179/),
[ScreenVault](https://apps.apple.com/us/app/screenvault/id6758919297),
[SnapSort](https://apps.apple.com/app/id6746203579),
[SnapKeep](https://alternativeto.net/software/snapkeep-private-screenshots/about/).

There are at least a dozen more small iPhone apps in this space, most with very few ratings. The category is
crowded but nobody owns it, and it is thinner on Android outside Pixels.

## What that tells us to build

1. **Index everything, with visible progress.** Never throttle silently. Newest first, pausable, resumes after a restart.
2. **Stay on the device, and make it checkable.** On Android the release build has no internet permission at all.
3. **Show why a result matched.** Crop to the matching words and highlight them, instead of a wall of tiny phone screens.
4. **Never invent facts.** No generated summaries. Titles, tags and amounts are copied from what is on the screenshot.
5. **Work without text too.** Label the picture itself, so a photo of a shoe is findable.
6. **Forgive the search.** Related words, typos, OCR mistakes, "last month", and voice.
7. **Help clean up.** Duplicates, expired codes and old tickets.

## Constraints that shaped the design

- **Google Play photo policy.** Full photo access is only for apps whose core function needs it, such as gallery apps,
  and needs a declaration in Play Console. People who decline must still get a working app, so choosing individual
  screenshots is a supported mode. Whether a screenshot library qualifies is Google's decision, not a given.
  ([policy](https://support.google.com/googleplay/android-developer/answer/14115180))
- **iOS 27 text recognition.** A developer reports that Apple's accurate text recogniser got worse on real iPads: upside-down
  strings, duplicate lines, junk characters. We drop duplicate lines and tolerate character mistakes in search.
  Needs testing on a real device. ([report](https://developer.apple.com/forums/thread/851862))
- **Hindi.** ML Kit reads Devanagari on Android, at about 4 MB per script per architecture. On iOS we ask the system at
  run time which languages it supports and use those.
  ([ML Kit](https://developers.google.com/ml-kit/vision/text-recognition/v2/android))
- **Screenshots are a target.** SparkCat was malware in both stores that read gallery photos with OCR to steal wallet recovery
  phrases. Kaspersky's advice is to keep such images in an encrypted app, not the gallery. That is what the vault is for.
  ([Kaspersky](https://www.kaspersky.com/blog/ios-android-ocr-stealer-sparkcat/52980/))
