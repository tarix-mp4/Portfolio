# V8 / final review

This branch continues the V7 Final Hotfix through `v8-v7-evolution`. The current production V7 and the previous Git checkpoints remain separate. The repository still disables automatic Netlify builds. Do not point production at the source-only checkout.

## Review and restore

- No framework or build install is needed. The project player, previews and WebGL still use the current static site architecture.
- Retrieve the original V7 Final Hotfix and extract its `assets/videos` directory. The eight files and their SHA-256 hashes are listed in [video-assets.md](../video-assets.md), including the 9:16 showreel and Elham. Do not substitute similarly named exports. Playthings still uses its original YouTube ID.
- Build the self-contained release (Python 3.11+): `python3 scripts/build-v8-final.py HEAD /path/to/empty-release --native-dir /path/to/V7/assets/videos`. The script rejects a missing or changed MP4 before packaging. It writes a commit stamp and file checksums to `release.json`.
- Serve the result from an HTTP static server, for example `python3 -m http.server 8000 --directory /path/to/empty-release`. For deployment, publish that directory only. Use a private staging site until playback and interactions have been checked. Follow the site's original 75/25 scene/take logic and account links.
- The isolated private review build uses the same branch and art. It streams the existing unchanged public V7 video URLs. The Netlify site is not written to.

## Visual QA guide

At the top, select Gold, Violet and Red while keeping an eye on the metal's reflected softboxes and the edge of the surrounding air. On a machine where WebGL cannot initialize, the three plates match the original model silhouette and use the same material settings, baked offline. The interactive props remain available. Dragging the ribbon itself requires the live renderer.

For Geralt, wait for a peek at the top of the page, click his eyes, and press Escape after the celebration. Scroll across the archive and into the photography chapter with him docked. Only the art in the middle of the original front and back cardboard SVGs moves. The original hiding observers are disconnected after discovery. Pause motion at the top to hold a peek or skip the flight.

At the end, hover over or tab to the Instagram and WhatsApp cards and back away. The color moves out from inside each card and returns to navy. On touch, the normal press feedback and links are retained. On an iPhone, also expand/collapse the toolbar and rotate after docking. Real-device Safari checks are separate from narrow-width Chromium preview checks.
