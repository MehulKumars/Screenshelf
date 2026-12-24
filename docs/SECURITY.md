# Security

A screenshot library holds passwords, bank balances and private chats. This is what protects it, and what does not.

## What is protected, and how

| Risk | What we do |
| --- | --- |
| Screenshots or their text leaving the phone | No servers, accounts, analytics or crash reporting. The Android release build has no internet permission, and every build is checked for that. Google's usage reporting inside ML Kit is removed as well. |
| Someone copying the app's files | The database is encrypted with SQLCipher. The key is random, made on the phone, and kept in the Android Keystore or iOS Keychain. The app refuses to run if a build has no encryption. |
| Someone picking up an unlocked phone | Optional app lock with fingerprint, face or passcode. While locked, the library is not drawn at all. |
| Previews in the app switcher | Optional cover. On Android this also blocks screenshots of the app. |
| Shoulder surfing | Screenshots that look like cards, passwords, codes, recovery phrases or IDs are covered until you choose to show them. The picture is not even loaded. |
| Other apps reading the gallery | The vault. Pictures are encrypted with AES-256-GCM and removed from the gallery. |
| Losing a picture while moving it to the vault | The encrypted copy is opened and compared with the original before anything is deleted. If anything is unclear, both copies are kept. |
| Voice searches | Recognised on the phone. If the phone cannot do that, voice search says so instead of using a server. |

## What it does not protect against

- **A compromised phone.** Malware with full control, or a rooted phone, can read what the app can read.
- **Someone who knows your phone's passcode.** It opens the app lock and the vault too.
- **Copies elsewhere.** Google Photos, iCloud, or the gallery's recently deleted folder may still hold a picture that was moved
  to the vault. The app says so when moving.
- **Losing the phone.** Vault pictures exist only on that phone. Removing the app deletes them, and backups cannot open them.
- **Anything while the library is open.** The database key can be read by the app after the phone's first unlock since
  restarting, because reading new screenshots in the background needs it.
- **iOS has no internet permission to remove.** There, "never uploads" rests on the code, which is why it is short and readable.

App lock is a gate in front of the screens, not a second encryption key. Tying the keys to biometrics would mean that adding a
fingerprint could destroy the vault, which is a worse outcome for most people.

## Not yet done

No independent security review has been carried out.

## Reporting a problem

Please use GitHub's private vulnerability reporting on this repository rather than a public issue.
