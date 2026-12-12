# V11 sound pass

All 18 cues were synthesized for this portfolio. No commercial recordings or sampled sound effects are used. `scripts/synthesize-v11-foley.py` builds the 48 kHz PCM bank and timing table from short filtered noise, damped resonances, envelopes and quieter reflections. The shutter has a two-stage mechanism, the slate has a wooden strike, and the film transport has its own acceleration and stop.

V10's interaction handler awaited file fetching and decoding at first use of each cue. V11 loads one small bank for all cues after opt-in (and can decode before the first gesture on future visits). A trusted gesture resumes the one context. Ready cues schedule at the current audio clock; if a cue cannot play now, it is skipped rather than landing late. A voice cap, repeat gates, priority, short fades and a shared compressor keep rapid clicks controlled. Source-video audio is separate.

The existing Sound toggle and Controls volume slider retain their stored settings. The reel cue now starts when the visible reel begins turning and has a distinct stop at the end of its animation. Screening open and close sounds follow the dialog state. Shutter and clapper retain their own actual flash/impact triggers.

The original V10 sound files remain in the approved archive for comparison. The V11 runtime loads only `assets/sounds/v11-foley.wav`. To rebuild: run `python scripts/synthesize-v11-foley.py` with NumPy and SciPy.
