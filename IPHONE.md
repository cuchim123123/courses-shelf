# Install CourseShelf on iPhone from Windows

**[Download CourseShelf.ipa](https://github.com/cuchim123123/courses-shelf/releases/latest/download/CourseShelf.ipa)** · [GitHub Releases](https://github.com/cuchim123123/courses-shelf/releases)

You need an iPhone running **iOS 17 or newer**, a Windows PC with internet, a USB data cable and an Apple Account. A free account works. Your course folders must already be on the phone for offline use. The PC is needed for signing and periodic renewal, not for studying.

## 1. Download the app on your PC

Click the direct link above. Alternatively, open [the latest release](https://github.com/cuchim123123/courses-shelf/releases/latest), expand **Assets** and click **CourseShelf.ipa**. Save it in **Downloads**. Leave it as an IPA. The two **Source code** archives are for developers.

## 2. Prepare Windows

1. Open [Sideloadly’s official site](https://sideloadly.io/) and download the Windows installer for your PC.
2. Follow the Windows prerequisites on that page. Sideloadly specifies the **web versions of iTunes and iCloud** and provides Apple download links. If you have Microsoft Store versions, review its replacement instructions before installing.
3. Install the prerequisites and Sideloadly. Restart Windows if prompted. Open iTunes, connect your unlocked iPhone by USB and tap **Trust** on the phone. Enter the device passcode when asked.
4. Confirm iTunes can see the phone before continuing. If it cannot, try another USB data cable or port and check the [device detection FAQ](https://sideloadly.io/faq).

## 3. Sign and install the IPA

1. Open Sideloadly. Under **iDevice**, select your iPhone.
2. Drag `CourseShelf.ipa` from Downloads onto Sideloadly’s IPA icon.
3. Enter your Apple Account email in **Apple ID**. Leave the bundle identifier settings at their defaults. Use the same account and settings for future updates.
4. Click **Start**. Complete any Apple password or two-factor prompts in the signing flow. CourseShelf itself never asks for Apple credentials.
5. Wait for Sideloadly to finish, then find **CourseShelf** on the Home Screen or in the App Library. If you see a signing error, keep the exact message and check the [Sideloadly FAQ](https://sideloadly.io/faq).

## 4. Allow the app to open

On the iPhone, follow the prompts applicable to your device.

- **Developer Mode required:** Open **Settings → Privacy & Security → Developer Mode**, turn it on, restart, then confirm **Turn On** after unlocking. If the option is missing, first complete the installation and try opening CourseShelf.
- **Untrusted Developer:** Open **Settings → General → VPN & Device Management**. Under **Developer App**, select the Apple Account used to sign CourseShelf. Tap **Trust** and follow the verification prompts. Stay online until verification finishes.

## 5. Select your course library

1. Open **Files → Browse** and locate the course folders. If a cloud provider shows a download symbol, download the entire folder first. **On My iPhone** is the simplest location for offline use.
2. Launch **CourseShelf → Choose library folder**. Navigate into the parent directory where you can see the individual course folders. For example, if the course is in `On My iPhone/coursera/introduction-to-mongodb`, select **coursera**. Tap **Open** or **Done** to confirm.
3. Wait for **Study overview**, open **Library**, and play a lecture. Open a reading with an image. Close and reopen the app in airplane mode to confirm both the folder permission and local files are available.
4. For new courses choose **More → Rescan library**. For a moved folder or expired permission choose **More → Settings & backup → Change folder**. Preserve the downloader’s hidden `.cache/crawl.json` files when present so specializations and course IDs continue to match.

## Keep the app working after seven days

[Free Apple signing normally lasts seven days](https://sideloadly.io/faq). The app can stop launching when that period ends. **Keep the existing app installed.**

- **Manual refresh:** Reconnect the iPhone before expiry. Repeat step 3 with the same IPA, Apple Account and bundle identifier settings. If the signature already expired, re-sign it the same way.
- **Automatic refresh:** Enable automatic refresh in Sideloadly during installation. Leave its daemon running on Windows and periodically connect the phone by USB. For wireless refresh, first enable **Sync with this iPhone over Wi-Fi** in iTunes while connected by USB. Keep the PC and phone on the same network.
- **New CourseShelf version:** First use **More → Settings & backup → Save backup**. Download the new IPA and install it over the existing app with the same signing identity. The source bundle ID is `io.github.cuchim123123.courseshelf`. If a second app appears, keep the original until you have verified your data in the new one.

## Playback and study controls

- **Navigate** with the list button beside the back arrow. The curriculum opens on the current lesson. A check and crossed-out title show what you’ve finished. Close the sheet to keep studying or tap a lesson to switch. The back arrow returns to the screen you came from.
- **Watch** by opening a video. Playback starts automatically. Tap the player for fullscreen controls or double-tap near either edge to skip. Use the speed menu for **1.75×** and the caption icon to turn available subtitles on or off. The app remembers both choices. Picture-in-picture depends on iOS settings and may hide custom captions.
- **Resize** by dragging the divider between the player and study tools. Portrait and landscape keep separate sizes. Double-tap the divider to reset the current orientation. In landscape the **Course** tab opens first. Tap **Transcript**, **Notes** or **Files** to switch tools.
- **Go back** by swiping from the left edge. Drag down from the top of a sheet to dismiss it. The arrow and close buttons work too.
- **Find a passage** in Transcript. Tap a timestamp to seek. Scrolling pauses automatic following so you can read ahead. Tap **Live** to clear the filter and return to the current line.
- **Continue** after a video ends with **Next**, stay on the finished lesson with **Cancel**, or choose **Curriculum** to see your place. Next is disabled on the final lesson. Tap **Mark complete** to finish manually or **Completed** to undo. For continuous playback, enable **Skip the completion dialog between consecutive videos** under **More → Settings & backup**.
- **More** also opens bookmarks and activity.

## Transfer records in either direction

1. Rescan the same library on both devices using the updated versions. On Windows, use **Settings → Save backup**. On iPhone use **More → Settings & backup → Save backup** and select a private Files destination. Use a separate location from your course library.
2. Transfer that JSON using a method you trust, such as a USB drive accessible from Files, or your preferred Files provider. Do not commit or publicly share backups. No video files are part of the JSON.
3. Back up the destination separately. Open **Restore CourseShelf backup** in Settings, choose the transferred JSON and confirm. Restore replaces the destination profile, including preferences. It does not merge concurrent edits. Check a known lesson, timestamp and note before removing backups. Keep one authoritative copy if frequently switching devices.
4. Current identifiers use downloader metadata or normalized paths relative to the library, including PDF page keys. For old Windows profiles based on full paths, first open this release on Windows against the original location and export a new backup. A different hierarchy or missing downloader metadata can prevent a match. The native PDF viewer does not sync its current page.

## Optional developer builds

The [published IPA](https://github.com/cuchim123123/courses-shelf/releases/latest/download/CourseShelf.ipa) is ready for personal signing. To build from main yourself, sign in to GitHub with workflow access, open [CourseShelf iPhone builds](https://github.com/cuchim123123/courses-shelf/actions/workflows/iphone.yml) and use **Run workflow**. After the simulator step passes, download **CourseShelf-iPhone** and extract the ZIP once.

With GitHub CLI configured, run `./Get-iPhoneBuild.ps1 -Build` in PowerShell from the repository root to start a workflow, wait and download its IPA under `.local/builds`. Without arguments it retrieves the latest successful main build. Actions artifacts expire. Use Releases for the maintained download.

## Build and checks

The workflow uses [standard hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) on the public repository. No signing secrets or paid runner labels are configured. The build scripts compile Swift against the selected Xcode SDK and package an arm64 iPhone app. The simulator is compiled separately. The synthetic fixture is created inside the simulator's data directory, never the device app. Check the simulator step separately from packaging.

From the checkout, use Node.js 22.21, npm ci, then:

```powershell
npm test
node ios/bundle.js
node tests/phone.js
node tests/parity.js
npm run e2e
npx playwright install webkit
node tests/transfer.js
```

The phone test uses Edge and a mock Files bridge. The optional parity test compares the browser scanner and Node against adjacent real courses in memory. Neither test proves native hardware playback. The shared app bundle is built locally from pinned packages. Swift supplies the file manifest to the shared scanner and serves selected files through an application-only message bridge. A main-frame check and a selected-library allowlist restrict resource access. No HTTP listener runs on iPhone.

Before relying on a new installation, verify reopening the folder after force quit, portrait/landscape changes, a real H.264/AAC video, interruption recovery, PiP, Files permissions, export and restore, and a signed update on your device.
