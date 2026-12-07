# Phase 1 — V7 with a live lighting desk

The [restored V7 checkpoint](baseline.md) is the parent of this evolution.
The same WebGL ribbon, gold material, floating props and showreel remain
in place. In the hero, Gold leaves the existing shader's gold intact;
Violet and Ember color the rim and specular light. The scene's light washes
move with the pointer, and the existing props retain their own motion.
The scene frame and short entrance cue use the original colors and take
inspiration from the provided editorial references. The light controls
work by keyboard and with motion disabled. The original no-WebGL fallback
is still in place and responds to the three light choices.

Instagram and WhatsApp use separate, slowly crossfading color and highlight
layers. Opacity and translation animate in and out without interpolating the
gradient pixels each frame. Keyboard focus and touch press retain an
equivalent state. The card layout, icon shapes and destinations are unchanged.

## What the browser measurements established

Both builds were measured in the same cloud Chromium browser with a small
QA probe. Three pointer events were dispatched per visual refresh during
the scrub test; the interaction footage separately uses real pointer input.
The cloud browser did not provide WebGL and sometimes throttled refreshes
to about 200 ms even when offscreen work was zero. These are measurements
of browser work, not FPS or hardware latency claims.

| Measured work | Restored V7 | Phase 1 |
| --- | ---: | ---: |
| Reads of preview bounds in scrub window | 52 / 51 pointer events | 3 / 48 pointer events |
| Custom cursor label rewrites in scrub window | 51 | 1 |
| CSS custom property writes in the idle sample | 759 / 69 dispatcher frames | 18 / 18 dispatcher frames |
| CSS property writes in the offscreen sample | 0 | 0 |

Preview coordinates are cached until scroll, layout or resize changes, and
the original authentic sprite frame is still selected by horizontal position.
Chrome applies progress and cursor output on the existing shared animation
frame. Tilt only updates an active or settling card, and the cinema effects
skip unchanged scroll positions. Native video is still loaded by the player
only when opened, independently of the preview frames.

The browser preference is now `high-performance` on capable fine-pointer
desktops, with the existing `low-power` hint on mobile and constrained
devices. It is a hint; the browser and machine make the final GPU decision.
The same geometry, draw budget, pixel cap and WebGL fallback remain. No
physical iPhone or hardware GPU result is claimed for this review.

## Isolated staging and recovery

Restore videos at their original paths for independent local playback.
To produce a private review build without committing video masters:

```sh
python3 scripts/build-phase1-preview.py HEAD /tmp/portfolio-phase1-preview
```

The separate build uses the eight existing V7 native media URLs. All eight
were checked against the original SHA-256 checksums and returned HTTP 206
for byte-range access. The review tree records its exact Git revision and
asset hashes in `release.json`, excludes test fixtures, and disables indexing.
It must be hosted privately; do not use it to publish changes to Netlify.

The project archive and photography layouts, original assets, player design,
Geralt and finale are preserved. Once this direction is approved, the next
phase can evolve the archive and photo exhibition while retaining their
media and current interactions. The Geralt cardboard box is a later phase.
