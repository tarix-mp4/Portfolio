#!/usr/bin/env python3
"""Extract sampled frames from the unchanged 60 fps V8 master. Needs ffmpeg and Pillow."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image

source, target = map(Path, sys.argv[1:3])
expected = "d1903a8ab0cfb91ccf6ed980cd52d005af64b50b5c1f451c5e2aeccedeffbb18"
with source.open("rb") as handle:
    if hashlib.file_digest(handle, "sha256").hexdigest() != expected:
        raise SystemExit("Use the original showreel from the verified V8 export.")
w, h, fps, total, columns, rows = 126, 224, 60, 2010, 6, 6
frames = [round(i * (total - 1) / 32) for i in range(33)]
filters = "select=" + "+".join(f"eq(n\\,{i})" for i in frames) + f",scale={w}:{h}:flags=lanczos"
rgb = subprocess.check_output([
    "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(source), "-an",
    "-vf", filters, "-fps_mode", "passthrough", "-threads", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"
])
stride = w * h * 3
assert len(rgb) == stride * len(frames)
sheet = Image.new("RGB", (w * columns, h * rows))
for i in range(len(frames)):
    picture = Image.frombytes("RGB", (w, h), rgb[i * stride:(i + 1) * stride])
    sheet.paste(picture, ((i % columns) * w, (i // columns) * h))
sheet.save(target, "WEBP", quality=73, method=6)
print(json.dumps({
    "source": "assets/videos/showreel.mp4", "sourceSha256": expected,
    "sheet": target.as_posix(), "columns": columns, "rows": rows, "frameWidth": w, "frameHeight": h,
    "frameCount": len(frames), "times": [round(index / fps, 6) for index in frames],
    "duration": total / fps, "fps": fps, "sourceFrameIndices": frames,
    "sheetSha256": hashlib.sha256(target.read_bytes()).hexdigest(), "sizeBytes": target.stat().st_size
}, separators=(",", ":")))
