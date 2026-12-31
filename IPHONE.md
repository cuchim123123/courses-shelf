# CourseShelf for iPhone

The iPhone app runs on iOS 17 or newer. The Windows server and PotPlayer are never required on the phone. Keep the originals on your device. The IPA contains the program and its UI dependencies only.

## Get the IPA from Windows

1. Sign in to GitHub and open [CourseShelf iPhone builds](https://github.com/cuchim123123/courses-shelf/actions/workflows/iphone.yml). Choose a successful run on main. For a new build choose **Run workflow**, select main and a standard macOS runner, and run it. It may queue before a Mac is assigned.
2. In the run summary, select **CourseShelf-iPhone** under Artifacts and extract the downloaded ZIP. The file inside is **CourseShelf.ipa**. It has an ad hoc build signature for replacement by your personal signing tool. Do not unzip the IPA. Download only from this repository. A build that fails in the simulator can still contain an unverified artifact. Prefer a green run.
3. Optional Windows helper with GitHub CLI. Run `./Get-iPhoneBuild.ps1 -Build` from the repository to start a fresh build, wait for its tests and download the IPA under .local/builds. Use `./Get-iPhoneBuild.ps1 -RunId 52819293646` to download the verified iPhone build. Without arguments it downloads the latest successful main build. It checks the IPA structure and prints its SHA-256. Signing is separate.

   Alternatively, download directly with GitHub CLI from the repository root.

```powershell
$run = gh run list --workflow iphone.yml --branch main --status success --limit 1 --json databaseId --jq '.[0].databaseId'
if ($run) { gh run download $run --name CourseShelf-iPhone --dir ".local/builds/$run" }
```

## Sign and install

1. Get [Sideloadly for Windows](https://sideloadly.io/) from its official site and follow its current Apple driver, iTunes and iCloud prerequisites. Use a trusted Windows machine. Only enter Apple credentials in the signing flow, never in GitHub, CourseShelf or a file in the repository.
2. Connect your unlocked phone over USB and approve **Trust This Computer**. Choose the iPhone in Sideloadly, drag in CourseShelf.ipa, enter your Apple Account and choose **Start**. Complete Apple verification if requested. Record the final identifier Sideloadly uses. The source identifier is `io.github.cuchim123123.courseshelf`.
3. If prompted, trust your developer profile in **Settings → General → VPN & Device Management**. On the phone, enable **Settings → Privacy & Security → Developer Mode** when required and confirm the restart. Launch CourseShelf. See the [Sideloadly FAQ](https://sideloadly.io/faq) for device detection, verification and account limits.
4. **Free personal signing normally expires after seven days.** Before expiry, reconnect the device and sign the same IPA again with the same Apple Account and effective bundle ID. Alternatively enable Sideloadly automatic refresh with its Windows daemon and USB or configured Wi-Fi sync. A PC and connectivity are needed for signing and renewal. CourseShelf itself can study offline while the signature is valid. A free account cannot provide permanent independent signing.
5. To update, export a backup first, then install the newer IPA over the existing app with the same account and identifier. Keep automatic refresh enabled if using it. Do not delete the old app first. If iOS creates a second installation, keep the original until you have restored the backup into the new one and verified your data.

## First launch and studying

- Tap **Choose library folder**. In Files select the parent of all your course folders. A folder under **On My iPhone** is preferable. Use a provider that permits folder access. If using cloud storage, mark the entire library to stay downloaded. Check access in airplane mode. Keep the downloader's hidden .cache/crawl.json where present so that specialization names and IDs can be read. CourseShelf uses the [system directory picker and security-scoped bookmarks](https://developer.apple.com/documentation/uikit/providing-access-to-directories).
- CourseShelf only reads the selected library. Files access can be lost after moving a folder, revoking permissions, replacing a provider or reinstalling. Re-select the folder if asked. Use **More → Settings & backup → Change folder** to switch and **More → Rescan library** to refresh. No path entry or Windows IP address is needed.
- Tap a course and select a lesson. Use the native play and fullscreen controls. Double tap near the left or right edge to jump by the selected skip interval. The speed selector is below the video. Use transcript timestamps to seek. Captions are drawn over the player when available. iOS picture-in-picture depends on system settings and may omit custom caption overlays. Use Files for attachments and the built-in PDF viewer. The app cannot recreate missing exams or answer keys.
- **More** opens Bookmarks, Activity and Settings. Roadmap entries have up and down buttons for touch reordering. Notes, collection membership, goals and progress are stored within the app on the device.

## Transfer records in either direction

1. Rescan the same library on both devices using the updated versions. On Windows, use **Settings → Save backup**. On iPhone use **More → Settings & backup → Save backup** and select a private Files destination. Use a separate location from your course library.
2. Transfer that JSON using a method you trust, such as a USB drive accessible from Files, or your preferred Files provider. Do not commit or publicly share backups. No video files are part of the JSON.
3. Back up the destination separately. Open **Restore CourseShelf backup** in Settings, choose the transferred JSON and confirm. Restore replaces the destination profile, including preferences. It does not merge concurrent edits. Check a known lesson, timestamp and note before removing backups. Keep one authoritative copy if frequently switching devices.
4. Current identifiers use downloader metadata or normalized paths relative to the library, including PDF page keys. For old Windows profiles based on full paths, first open this release on Windows against the original location and export a new backup. A different hierarchy or missing downloader metadata can prevent a match. The native PDF viewer does not sync its current page.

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
