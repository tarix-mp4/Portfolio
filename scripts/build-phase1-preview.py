#!/usr/bin/env python3
"""Build the separate, private Phase 1 review site from an exact Git revision.

Native video originals stay outside Git. Only this review build points at the
eight byte-verified V7 media URLs. A normal checkout continues to use local paths.
"""
import argparse
import hashlib
import io
import json
import re
import subprocess
import tarfile
from pathlib import Path

V7_MEDIA = "https://tarix-portfolio.netlify.app/"
ROOT_FILES = {"index.html", "favicon.png", "Tareq_Albarqawi_CV.pdf"}


def git(*args):
    return subprocess.check_output(["git", *args])


def build(revision, output):
    commit = git("rev-parse", "--verify", f"{revision}^{{commit}}").decode().strip()
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise SystemExit("Use a new or empty output directory.")
    files = {}
    with tarfile.open(fileobj=io.BytesIO(git("archive", commit))) as tracked:
        for member in tracked:
            name = member.name
            if not member.isfile():
                continue
            root_asset = "/" not in name and Path(name).suffix in {".js", ".css"}
            if not (name in ROOT_FILES or root_asset or name.startswith("assets/")):
                continue
            if name.startswith("assets/videos/"):
                continue
            files[name] = tracked.extractfile(member).read()

    inventory = git("show", f"{commit}:docs/video-assets.md").decode()
    media = {
        path: {"url": V7_MEDIA + path, "sha256": sha}
        for sha, path in re.findall(r"^([a-f0-9]{64})  (assets/videos/[^\s]+[.]mp4)$", inventory, re.M)
    }
    if len(media) != 8:
        raise SystemExit("Expected the eight original V7 MP4 checksums.")
    html = files["index.html"].decode()
    for path, proof in media.items():
        # Both the project data and the scrub manifest must resolve to the
        # same source. Keep the original player, dimensions, IDs and posters.
        if path not in html:
            raise SystemExit(f"Native media is not referenced in the source: {path}")
        html = html.replace(path, proof["url"])
    html = re.sub(r"^.*(?:rel=\"canonical\"|property=\"og:url\").*\n", "", html, flags=re.M)
    if "</head>" not in html or "</body>" not in html:
        raise SystemExit("Could not add review metadata to the document.")
    headers = git("show", f"{commit}:_headers").decode()
    csp = re.search(r"Content-Security-Policy: (.+)", headers).group(1)
    csp = csp.replace("media-src 'self' blob:", f"media-src 'self' blob: {V7_MEDIA.rstrip('/')}")
    csp = re.sub(r";\s*frame-ancestors[^;]*", "", csp)
    html = html.replace("<head>", f'<head>\n<meta http-equiv="Content-Security-Policy" content="{csp}">', 1)
    html = html.replace("</head>", f'<meta name="robots" content="noindex,nofollow">\n<meta name="portfolio-preview-commit" content="{commit}">\n</head>', 1)
    html = html.replace("</body>", f'<div class="preview-build">Private V8 review / Git <a href="https://github.com/tarix-mp4/Portfolio/commit/{commit}">{commit[:12]}</a></div></body>', 1)
    files["index.html"] = html.encode()
    files["robots.txt"] = b"User-agent: *\nDisallow: /\n"
    files["release.json"] = (json.dumps({
        "branch": "v8-v7-evolution", "phase": 1, "commit": commit,
        "files": {name: hashlib.sha256(data).hexdigest() for name, data in sorted(files.items())},
        "original_media": media,
    }, indent=2) + "\n").encode()
    for name, data in files.items():
        target = output / name
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_bytes(data)
    print(f"{commit}: {len(files)} files; eight original videos mapped in the review build")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.revision, args.output)
