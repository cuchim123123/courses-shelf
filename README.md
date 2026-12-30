# CourseShelf

For the standalone iPhone edition see [Build, installation and profile transfer](IPHONE.md).

A private Windows study desk for dl_coursera downloads. CourseShelf reads the course folders next to this checkout. The only runtime services are a Node process bound to 127.0.0.1 and a Windows PowerShell child for PotPlayer messages. Both exit with the app. All UI libraries are served locally.

## Daily use

Double-click **CourseShelf.vbs** in the checkout. Allow a few seconds for the browser to open and indexing to finish. A new window or tab uses a session link, so launch from the script after a restart. Work in one tab to avoid conflicting saves. **Exit CourseShelf** shuts down the app immediately. Closing the browser expires the server after roughly two minutes without requests. PotPlayer is a separate application and remains under your control.

- Open **Library**, choose a title and expand a module. Use the star for favorites or the three dots for pins, archives and collections. Add content folders alongside the checkout and click **Rescan library**. The parent folder of the checkout is the library. Keep the folder name `src_not_a_course`.
- PotPlayer is the default. Pick a lesson, module or course, then **Open in PotPlayer**. Queues start at the selected lecture. **Settings** shows the detected executable. A manual path must name a signed Kakao or Daum PotPlayer executable. Leave it empty to use registry detection.
- Keep the study tab visible beside PotPlayer. Clicking transcript times, timestamped notes or bookmarks requests a seek. The browser alternative uses native video controls, including fullscreen and picture-in-picture where supported. Choose the preferred default in Settings. Use **Files** to read PDF attachments or save copies of other files for their associated applications.
- Press **/** to search, **F** for focus, **N** for a note, **Alt + arrows** for lessons, **Space** to toggle browser playback and **arrows** to skip. Shortcuts apply outside form controls and the reading frame. Drag the left edge of the tools panel to resize it. Click a diagram to enlarge it.
- Notes save on edit. Export Markdown from Notes. Roadmaps reference the same indexed lessons. Add courses, modules or lessons with phase and section labels, drag entries to reorder and set their status. Required entries and those explicitly completed count toward the percentage. Optional and skipped entries are excluded. The first path appears on Home.
- Progress uses explicit completion or observed playback end. Study time estimates visible playback from advancing samples and counts reading for a short period after interaction. Time outside the browser session, hidden tabs and paused playback are excluded. Manual completion is available for every lesson.

## Data and recovery

Private files stay in ignored `.local/profile/`. The SQLite journal keeps the latest state and twelve earlier revisions. The scan cache, queue and session information can be regenerated. Use **Settings → Save backup** before upgrades or moving the library. Restore a trusted CourseShelf JSON export from the same page. This replaces learning data, including preferences. Backups and Markdown exports are private. Keep them outside Git. For filesystem backups, exit the app before copying the database. If the app reports conflicting edits, export a backup before reloading. Do not share session links.

## Development

Use Windows, Node.js 22.21 or a compatible later version with node:sqlite, Windows PowerShell 5.1 and a modern Chromium browser. A fresh clone requires internet for `npm ci` once. No online access is needed for study. Install dependencies and run commands inside this checkout.

```powershell
npm ci
npm start
npm test
npm run e2e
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

