# Before launch

Things only the owner can do or decide.

**Decide**

- [ ] The name. A quick search found no other screenshot app called Screenshelf, but that is not a trademark check.
- [ ] The app ID in `app.config.ts`, now `com.mehulkumars.screenshelf`. It can never change once published.
- [ ] A licence, if this stays public. Without one, nobody else has permission to use the code.

**Set up**

- [ ] Google Play developer account and Apple Developer account. Both cost money.
- [ ] A signing key for Android. Keep it out of the repository and backed up: losing it means losing the ability to update the app.
- [ ] Private vulnerability reporting, under Settings, Security, if this stays public.
- [ ] A privacy policy page. Both stores require one, even when nothing is collected.

**Google Play**

- [ ] Photo and video permissions declaration. Explain that searching and organising all screenshots is the core function and that
      the photo picker cannot provide it. Google decides; the app also works with only selected photos if they refuse.
- [ ] Data safety form.

**App Store**

- [ ] Privacy label.
- [ ] Encryption questions. The app encrypts its own data with standard algorithms. Check the current rules for exemptions.

**Test on real phones**

- [ ] A library of several thousand screenshots, watching heat and battery during the first read
- [ ] Text recognition on an iPhone with iOS 27, given the reported problems with Apple's recogniser
- [ ] Voice search, Face ID and fingerprint, which emulators cannot properly test
- [ ] Phones that kill background work aggressively, such as Xiaomi, Oppo and Vivo
- [ ] TalkBack and VoiceOver
