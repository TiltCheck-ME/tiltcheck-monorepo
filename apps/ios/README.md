<!-- © 2024–2026 TiltCheck Ecosystem. All Rights Reserved. Last Updated: 2026-12-14 -->

# TiltCheck for iOS (Safari Web Extension)

An iOS app that ships the existing TiltCheck browser extension (`apps/chrome-extension`) as a Safari Web Extension. The app itself is a setup guide plus a placeholder Buddy List.

Status: scaffold. Builds for the iOS Simulator in CI without signing. Not on TestFlight or the App Store.

## Layout

| Path | What it is |
| --- | --- |
| `project.yml` | XcodeGen spec. The `.xcodeproj` is generated and not committed. |
| `TiltCheck/` | SwiftUI app target (iOS 17+): setup guide tab and Buddy List tab. |
| `TiltCheckExtension/` | Safari Web Extension target, embedded in the app. `SafariWebExtensionHandler.swift` is the native message handler. |
| `TiltCheckExtension/Resources/` | Filled by `scripts/sync-extension.sh` from `apps/chrome-extension/dist`. Generated, not committed. |
| `scripts/sync-extension.sh` | Copies the built web extension into the extension target (source maps left out). |

Placeholder bundle IDs: `me.tiltcheck.app` (app) and `me.tiltcheck.app.extension` (extension). No team ID is set. Info.plists are written by XcodeGen from `project.yml`. No entitlements are needed yet (no App Group, no keychain sharing).

## Setup

Needs a Mac with Xcode 15 or later, Node 22, pnpm, and XcodeGen.

```bash
brew install xcodegen
pnpm install --frozen-lockfile

# 1. Build the web extension (same build the Chrome extension uses)
pnpm --filter @tiltcheck/chrome-extension build

# 2. Copy it into the Safari extension target
bash apps/ios/scripts/sync-extension.sh

# 3. Generate the Xcode project
xcodegen generate --spec apps/ios/project.yml

# 4. Build for the simulator (no signing)
xcodebuild -project apps/ios/TiltCheck.xcodeproj -scheme TiltCheck \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```

Or open `apps/ios/TiltCheck.xcodeproj` in Xcode and run the TiltCheck scheme. To run on a device, set your team under Signing & Capabilities for both targets and change the bundle IDs if needed.

Run steps 1 and 2 again after any change to the extension. CI does the same in `.github/workflows/ios-build.yml`.

## Safari compatibility notes

The Chrome manifest is used as-is. Things to check on a device:

- `content_scripts[].world: "MAIN"` (page-bridge.js) needs Safari 18 / iOS 18. On iOS 17 the MAIN-world bridge is not guaranteed to run in the page's world. Either raise the minimum to iOS 18 or add a Safari fallback that injects page-bridge.js through a web-accessible `<script>` tag.
- Content-script `import()` of `pro-monolith-bootstrap.js` (Pro mode) has not been tested in Safari.
- `chrome.windows` (detach popup to its own window) does not exist on iOS. The popup already falls back to `chrome.tabs.create`.
- `chrome.runtime.setUninstallURL`, `importScripts` and `chrome.storage.sync` are already feature-checked in the code.
- Safari asks the user to allow each site. Content scripts do not run until the user grants access.
- The MV3 service worker is non-persistent; iOS can stop it at any time. `chrome.alarms` timing is approximate.

## Chat plan: AIM-style buddy list with real friends

The Buddy List tab is a placeholder: header, Buddies and Away groups, empty state "Real friends coming soon", and a disabled "Sign in with Discord" button. No networking.

Decision (2026-12-14): sign-in is Discord login, and buddies come from Discord. Telegram login is a possible second option later.

TODO:

1. **Discord sign-in.** OAuth2 with PKCE through `ASWebAuthenticationSession`. Reuse the existing tiltcheck.me Discord OAuth app if its redirect rules allow a custom scheme or universal link; otherwise register an iOS redirect. Scopes to decide (`identify` at minimum; `relationships.read` is restricted by Discord and needs approval, so the buddy source may instead be members of the TiltCheck Discord server, or people who opt in to each other).
2. **Backend.** Store sessions server-side (token exchange happens on the server, never in the app), presence (online, away, signed off), buddy lists, and messages. Push notifications through APNs.
3. **Telegram (later).** Telegram Login Widget or bot-based login as a second sign-in. Same buddy model.
4. **App Store rules for user content (guideline 1.2).** Before any chat ships: report a message or user, block a user, a filter for objectionable content, published contact info, and a way to act on reports within 24 hours. Also account deletion in the app (guideline 5.1.1(v)).
5. **Privacy.** Privacy nutrition label and a privacy manifest (`PrivacyInfo.xcprivacy`) once any data leaves the device.

## App Store notes

- **Enroll as an organization**, not an individual. Gambling-adjacent apps should come from a legal entity (guideline 5.1.1(ix), apps in highly regulated fields). Organization enrollment needs a D-U-N-S number for the legal entity; requesting one is free and can take a few business days.
- **Frame it as accountability and harm reduction.** Guideline 5.3.4 bans apps that help people gamble (for example card counters). Describe TiltCheck as spending limits, breaks, cool-downs, and reminders, and keep that framing in the app name, description, screenshots, and review notes.
- No operator names or logos in the listing or screenshots, and no promotion or referral links.
- Show a support resource (1-800-GAMBLER) in the app.
- Review notes should explain how to enable the Safari extension and that it is read-only.
- App icon: the app target has no asset catalog yet. Add `Assets.xcassets` with a 1024x1024 AppIcon before any TestFlight build.
