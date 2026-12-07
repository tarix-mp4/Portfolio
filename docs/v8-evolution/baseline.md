# V8 evolution: restored V7 baseline

Phase 1 starts directly from V7 Final Hotfix, GitHub `main` at
`6ebf1f4f61940e31f0eeab18bb9b7e9f91d0a6bd`. This checkpoint leaves the
site, assets, hosting configuration and all previous experiment branches alone.

## Restore the original media

1. Use the complete `Tareq_Albarqawi_Portfolio_V7_FINAL_HOTFIX.zip`, SHA-256
   `3e7afb589ebf90cb95b4221ed44cfdb9fdcedbffd7b94cc01848564ab3e70ed7`.
2. Validate the ZIP (for example, `python3 -m zipfile -t /path/to/archive.zip`).
   Extract to a separate directory first, then copy its eight MP4s into
   `assets/videos/` without renaming or re-encoding.
3. Check each MP4 against [the video manifest](../video-assets.md). They stay
   outside Git. Run `python3 -m http.server 8080` at the repo root.
4. Open `http://localhost:8080/`. This repo does not require a build step.

The restored website and its shared, tracked assets matched the archive.
The tracked README documents Git setup and is the only differing shared file.
All eight MP4 checksums matched and the restored site decoded and played each
in desktop Chromium. The showreel played at 1080 × 1920, and native and
YouTube project paths were kept separate. The baseline was reviewed before
changing site code. Cloud Chromium used the existing poster fallback for WebGL;
it does not stand in for a desktop GPU or a physical phone.
