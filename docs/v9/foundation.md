# The Director’s Playground

V9 starts from the approved V8 export on `v8-v7-final`, commit `20e316ed69ac197935a15dea7efb4c0bee1e1c23`. The `main` and V8 refs stay untouched. Develop on `v9-directors-playground`; the repository's Netlify build guard remains enabled. The review site is independent and private.

V8 already provides the WebGL sculpture and material presets, floating props, shared animation scheduler, playback dialog, verified sprite previews, nine photographs, opt-in sound controls, boxed Geralt and the 75/25 clapperboard. New behavior should extend those owners rather than introduce parallel renderers, players or rerouted scroll. Keep original project data, artwork and asset paths unchanged.

Build an immutable, deployable folder with all original media:

```sh
python scripts/build-v9.py HEAD /path/to/new-build --originals /path/to/V8/assets/videos
```

The source accepts the eight original MP4s from the verified V8 ZIP or V7 Final Hotfix. It verifies them against the content hashes in [the inventory](../video-assets.md). MP4s stay outside Git. Serve the output over HTTP and deploy its root (`index.html`, `assets/`) when ready. For the private review, use `--staging` instead to reference the existing original media origin without rewriting or uploading the source footage. `release.json` identifies the checkout and hashes all deployed files.
