#!/usr/bin/env python3
"""Build a local release or an isolated, private review from a Git commit."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tarfile
import urllib.parse
from pathlib import Path

RELEASE_ROOT = {
    "index.html", "favicon.png", "Tareq_Albarqawi_CV.pdf",
    "_headers", "robots.txt", "sitemap.xml",
}
ORIGINAL_ORIGIN = "https://tarix-portfolio.netlify.app/"


def git(*args):
    return subprocess.check_output(["git", *args], text=True)


def checksum(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def build(revision, out, native):
    commit = git("rev-parse", "--verify", f"{revision}^{{commit}}").strip()
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise SystemExit("Use a new or empty output directory.")
    media = {
        path: {"sha256": digest, "url": urllib.parse.urljoin(ORIGINAL_ORIGIN, path)}
        for digest, path in re.findall(
            r"^([a-f0-9]{64})  (assets/videos/[^\s]+[.]mp4)$",
            git("show", f"{commit}:docs/video-assets.md"), re.M,
        )
    }
    if len(media) != 8:
        raise SystemExit("The manifest must contain all eight V7 MP4s.")
    if native:
        for path, record in media.items():
            clip = native / Path(path).name
            if not clip.is_file() or checksum(clip) != record["sha256"]:
                raise SystemExit(f"Wrong or missing V7 master: {clip}")

    process = subprocess.Popen(["git", "archive", commit], stdout=subprocess.PIPE)
    with tarfile.open(fileobj=process.stdout, mode="r|") as tracked:
        for member in tracked:
            name = member.name
            root_code = "/" not in name and Path(name).suffix in {".js", ".css"}
            if not member.isfile() or not (name in RELEASE_ROOT or root_code or name.startswith("assets/")):
                continue
            if name.startswith("assets/videos/"):
                continue
            target = out / name
            target.parent.mkdir(exist_ok=True, parents=True)
            with target.open("wb") as handle:
                shutil.copyfileobj(tracked.extractfile(member), handle)
    if process.wait() != 0:
        raise SystemExit("git archive failed.")

    page = out / "index.html"
    html = page.read_text()
    for path, record in media.items():
        if path not in html:
            raise SystemExit(f"No video mapping found for {path}")
        if native:
            target = out / path
            target.parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(native / Path(path).name, target)
        else:
            # The original project data and the real-frame manifest resolve
            # to the same source; the native player still controls playback.
            html = html.replace(path, record["url"])
    if not native:
        html = re.sub(r'^.*(?:rel="canonical"|property="og:url").*\n', '', html, flags=re.M)
        headers = (out / "_headers").read_text()
        csp = re.search(r"Content-Security-Policy: (.+)", headers).group(1)
        csp = csp.replace("media-src 'self' blob:", f"media-src 'self' blob: {ORIGINAL_ORIGIN.rstrip('/')}")
        csp = re.sub(r";\s*frame-ancestors[^;]*", "", csp)
        html = html.replace("<head>", f'<head>\n<meta http-equiv="Content-Security-Policy" content="{csp}">', 1)
        html = html.replace("</head>", '<meta name="robots" content="noindex,nofollow">\n</head>', 1)
        html = html.replace("</body>", f'<div class="preview-build">Private V8 review / Git <a href="https://github.com/tarix-mp4/Portfolio/commit/{commit}">{commit[:12]}</a></div></body>', 1)
        # The managed private preview does not apply Netlify-specific headers.
        for name in ("_headers", "sitemap.xml"):
            (out / name).unlink()
        (out / "robots.txt").write_text("User-agent: *\nDisallow: /\n")
    html = html.replace("</head>", f'<meta name="portfolio-commit" content="{commit}">\n</head>', 1)
    page.write_text(html)
    files = sorted(p for p in out.rglob("*") if p.is_file())
    (out / "release.json").write_text(json.dumps({
        "branch": "v8-v7-final", "commit": commit, "kind": "release" if native else "private review",
        "files": {p.relative_to(out).as_posix(): checksum(p) for p in files},
        "original_media": media,
    }, indent=2) + "\n")
    print(f"{commit}: {len(files)} files; 8 original video mappings")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision")
    parser.add_argument("output", type=Path)
    parser.add_argument("--native-dir", type=Path, help="Path to the eight exact original MP4s. Omit only for the private review.")
    args = parser.parse_args()
    build(args.revision, args.output, args.native_dir)
