# CourseShelf

Study downloaded Coursera courses offline. The Windows web app and the standalone iPhone app each read your own course files.

**[Download CourseShelf.ipa for iPhone](https://github.com/cuchim123123/courses-shelf/releases/latest/download/CourseShelf.ipa)** · [iPhone installation guide](IPHONE.md) · [All releases](https://github.com/cuchim123123/courses-shelf/releases)

| I want to… | Start here |
| --- | --- |
| Open the web app I already installed | [Run on Windows](#run-on-windows) |
| Install the web app for the first time | [First-time Windows setup](#first-time-windows-setup) |
| Install on iPhone from Windows | [iPhone setup](#iphone-setup) |

## Run on Windows

1. Open File Explorer and go to `D:\coursera\src_not_a_course` or the folder where you installed CourseShelf.
2. Double-click **CourseShelf.vbs**. Your default browser opens automatically. Wait for **Study overview**, then choose **Library** and open a course.
3. When finished, choose **Exit CourseShelf** in the sidebar. Use the launcher again next time. Closing all tabs also stops the server after about two minutes.

**Prefer a terminal or have VBScript disabled?** Open PowerShell and run these commands. Adjust the path if needed.

```powershell
Set-Location -LiteralPath 'D:\coursera\src_not_a_course'
npm.cmd start
```

Leave PowerShell open while studying. If your browser does not open, copy the **entire** address printed in PowerShell, including the long session token, into Edge or Chrome. The bare address `http://127.0.0.1:47631` can return 403. The token changes on restart. Keep it private.

## First-time Windows setup

### 1. Install the prerequisites

Install [Node.js for Windows](https://nodejs.org/en/download) with npm. Use Node 22.21 or a newer compatible LTS release. Open a **new** PowerShell window and verify both commands print versions.

```powershell
node --version
npm.cmd --version
```

You also need a modern browser. PotPlayer is optional. Windows PowerShell 5.1 supplies the PotPlayer bridge.

### 2. Put the application next to the courses

CourseShelf scans the **parent** of its application folder. The example below uses `D:\coursera`. Keep the application folder named `src_not_a_course` so the scanner excludes it.

```text
D:\coursera\
├── introduction-to-mongodb\
├── java-development-with-databases\
└── src_not_a_course\
    ├── CourseShelf.vbs
    ├── package.json
    └── server.js
```

**Without Git:** [Download the source ZIP](https://github.com/cuchim123123/courses-shelf/archive/refs/heads/main.zip), choose **Extract All**, then move the extracted folder that contains `package.json` into your library and rename it `src_not_a_course`. Check for an extra nested folder before continuing.

**With Git:** If the application folder does not already exist, use [Git for Windows](https://git-scm.com/download/win) and run the following instead.

```powershell
Set-Location -LiteralPath 'D:\coursera'
git clone https://github.com/cuchim123123/courses-shelf.git src_not_a_course
```

### 3. Install dependencies and start

```powershell
Set-Location -LiteralPath 'D:\coursera\src_not_a_course'
npm.cmd ci
npm.cmd start
```

Wait for `npm.cmd ci` to finish successfully before starting. It needs internet for the initial download. After that, you can [run offline](#run-on-windows) without repeating the install.

### 4. Check your library and player

- Open **Settings → Local library** and verify the displayed path and course count. After adding courses, select **Rescan library**.
- For playback inside the web app, choose **Settings → Preferred player → Browser**. To use PotPlayer, leave the default, open a video lesson and choose **Open in PotPlayer**. If detection fails, enter the full path to your installed executable in **Settings → PotPlayer executable**.
- If you see a missing `package.json` error, run `Get-Location` and check that the current directory contains `package.json`. If a module is missing, exit CourseShelf and run `npm.cmd ci` in that directory.
- Before updating, use **Settings → Save backup**. Keep `.local\profile` in place. With a Git checkout, exit CourseShelf, run `git pull --ff-only` and `npm.cmd ci` from the application directory, then relaunch.

## iPhone setup

**[Download the IPA directly](https://github.com/cuchim123123/courses-shelf/releases/latest/download/CourseShelf.ipa)** on your Windows PC. You need an iPhone running iOS 17 or newer, a USB cable, an Apple Account and [Sideloadly](https://sideloadly.io/).

1. Install Sideloadly and its Windows prerequisites. Connect the unlocked iPhone and tap **Trust** when asked.
2. Drag **CourseShelf.ipa** into Sideloadly, select your iPhone, enter your Apple Account and click **Start**.
3. Enable Developer Mode and trust the developer profile if prompted. Open CourseShelf, tap **Choose library folder**, and select the folder containing all your courses in Files.

The phone runs independently of the web app. Free signing normally lasts **seven days**. Follow the [full iPhone guide](IPHONE.md) for Windows drivers, trust prompts, automatic refresh, updates and transferring progress.

## Using the web app

- Open **Library**, choose a title and expand a module. Use the star for favorites or the three dots for pins, archives and collections. Add content folders alongside the checkout and click **Rescan library**. The parent folder of the checkout is the library. Keep the folder name `src_not_a_course`.
- PotPlayer is the default. Opening a video starts the detected player automatically. Turn this off under **Settings → Playback → Start PotPlayer automatically** if you prefer to set up a queue first. For a queue, select Module or Course and choose **Open in PotPlayer**. Queues start at the selected lecture. **Settings** shows the detected executable. A manual path must name a signed Kakao or Daum PotPlayer executable. Leave it empty to use registry detection.
- In PotPlayer, use **Alt + H** to show or hide subtitles. PotPlayer manages its own speed and subtitle settings. In browser playback, use **CC** or **C** when a caption track is available. The app remembers your preference and playback speed, including **1.75×**.
- When you choose **Open in PotPlayer** for an unfinished lesson, CourseShelf waits for **Not yet** or **I’ve completed**. Choose **Not yet** to use transcripts or take notes while watching. Use **Mark complete** later, or click **Completed** to undo. To skip the reminder, enable **Settings → Playback → Mark complete when I open in PotPlayer**. Only an explicit click on **Open in PotPlayer** triggers the reminder or the automatic completion preference. Seeking or moving through the playlist does not count as a launch.
- Scroll the transcript to pause automatic scrolling. Search shows the number of matching lines. Choose **Live** to clear the search and follow playback again.
- Keep the study tab visible beside PotPlayer. Clicking transcript times, timestamped notes or bookmarks requests a seek. The browser alternative uses native video controls, including fullscreen and picture-in-picture where supported. Choose the preferred default in Settings. Use **Files** to read PDF attachments or save copies of other files for their associated applications.
- When a video ends, **Next** opens the following lesson, **Cancel** leaves you on the current lesson and **Curriculum** brings its highlighted row into view. Next is disabled at the end of the course. To keep consecutive browser videos playing continuously, use **Settings → Playback → Skip the completion dialog**. PotPlayer queues advance under PotPlayer’s control. The companion detects an ending when that same file stops after playback near its end. If the player closes or moves to another file, use **Mark complete** as needed.
- Drag the divider beside the tools panel to resize it. Double-click to reset, or focus the divider and use the left and right arrows. Click a diagram to enlarge it.

### Windows shortcuts

| Keys | Action |
| --- | --- |
| **K** | Expand the curriculum and focus the current lesson |
| **Alt + Left / Right** | Previous or next lesson |
| **Escape** | Close the active dialog where allowed, or return from study |
| **/** | Focus search, or search the visible transcript |
| **F**, **T** | Toggle focus mode, or go to the transcript |
| **B**, **N**, **M** | Bookmark, add a note, or toggle completion |
| **Space**, **Left / Right**, **C** | Play or pause, skip, or toggle captions in browser playback |

Shortcuts work outside text fields and selectors. Space activates a focused button. The PotPlayer reminder requires a choice.

### Notes and progress
- Notes save on edit. Export Markdown from Notes. Roadmaps reference the same indexed lessons. Add courses, modules or lessons with phase and section labels, drag entries to reorder and set their status. Required entries and those explicitly completed count toward the percentage. Optional and skipped entries are excluded. The first path appears on Home.
- Progress uses your completion choice, the optional launch setting or observed playback end. Study time estimates visible playback from advancing samples and counts reading for a short period after interaction. Time outside the browser session, hidden tabs and paused playback are excluded. Manual completion is available for every lesson.

## Data and recovery

Private files stay in ignored `.local/profile/`. The SQLite journal keeps the latest state and twelve earlier revisions. The scan cache, queue and session information can be regenerated. Use **Settings → Save backup** before upgrades or moving the library. Restore a trusted CourseShelf JSON export from the same page. This replaces learning data, including preferences. Backups and Markdown exports are private. Keep them outside Git. For filesystem backups, exit the app before copying the database. If the app reports conflicting edits, export a backup before reloading. Do not share session links.

## Development

Use Windows, Node.js 22.21 or a compatible later version with node:sqlite, Windows PowerShell 5.1 and a modern Chromium browser. A fresh clone requires internet for `npm.cmd ci` once. No online access is needed for study. Install dependencies and run commands inside this checkout.

```powershell
npm.cmd test
node tests/completion.js
npm.cmd run e2e
node tests/native.js
```

The command-line launcher also opens the default browser. If VBScript is disabled use `npm start`. The server uses loopback port 47631 and a random HttpOnly session. Never expose it through a proxy. Node 22 may print an experimental SQLite warning.

Unit tests create synthetic fixtures under .local. Playwright runs headless Edge against your adjacent library using a separate ignored testing profile and random port. Set CHANNEL to chrome to use Chrome instead. It expects videos with subtitles, HTML readings with images and an active course. Screenshots remain private in .local. The optional native test requires an idle machine with PotPlayer closed, opens real local lectures and closes the test player. PotPlayer may record playback history or perform its own update checks according to its preferences.

## Implementation and limits

- library.js uses numeric folder order and downloader metadata for names, specialization grouping and stable identifiers. It skips application files, links, cookies, cache payloads and runtime bundles. Only selected curriculum fields from crawl.json are used. Original playlists and remote download URLs are never executed. Missing material cannot be reconstructed. Moved items retain data when their downloader IDs are intact. Path-only fallback IDs can change after renaming. Removed items retain their stored records.
- indexer.js scans on a worker and caches MP4 durations and cues by file metadata. server.js serves indexed IDs and byte ranges, checks host and origin, and serializes revision-checked state writes. The app is intended for a single trusted Windows account.
- Readings are transformed in memory, sanitized with DOMPurify and displayed in a script-disabled sandbox. Relative images use the local file index, percent decoding and Windows filename substitutions. An exact local match or unique same-directory candidate is required. Unresolved references are marked in place and listed in Settings. Local KaTeX fonts and styling replace downloader scripts and styles. External links, arbitrary scripts, custom stylesheets and interactive embeds are disabled. PDF.js renders pages locally without document scripting. PDF viewing is canvas-based.
- The PotPlayer bridge uses WM_USER queries and WM_COPYDATA replies for the current path. Progress is attached only to an indexed path. The bridge never reads player memory or changes player configuration. Startup, seeking and subtitle selection are affected by the player version, keyframes and current settings. Single-file launches pass a subtitle path. M3U8 queues use PotPlayer's own subtitle matching. Native speed is not reported. Multiple instances, unsupported builds, missing callbacks or an abruptly closed player can prevent synchronization or final completion. Use manual completion or browser playback as needed.
- No Coursera answer keys are inferred. A local .quiz JSON file may contain a questions array of objects with prompt, options (strings), multiple (boolean), optional correct (zero-based indices) and explanation. Scores require valid keys for all questions. Ordinary downloaded activities use the original instructions and manual completion.
- Course metadata and duration estimates reflect available files only. Remaining video time excludes reading time. A reading's saved scroll offset can shift with font size or viewport changes. No cloud sync, credential access, remote content requests or download manager is included.

