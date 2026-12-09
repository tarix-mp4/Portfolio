#!/usr/bin/env python3
"""Build a static V9 release from an immutable revision, with verified original media."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tarfile
from pathlib import Path

BASELINE = "20e316ed69ac197935a15dea7efb4c0bee1e1c23"
STAGING_MEDIA = "https://tarix-portfolio.netlify.app/"
RUNTIME = {"index.html", "favicon.png", "Tareq_Albarqawi_CV.pdf", "_headers", "robots.txt", "sitemap.xml"}


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def build(revision, out, originals, staging):
    commit = git("rev-parse", "--verify", f"{revision}^{{commit}}")
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise SystemExit("Choose a new or empty output directory.")
    if staging == (originals is not None):
        raise SystemExit("Pass either --originals (self-contained deployment) or --staging (original CDN).")
    manifest = dict((path, sha) for sha, path in re.findall(
        r"^([a-f0-9]{64})  (assets/videos/[^\s]+[.]mp4)$",
        git("show", f"{BASELINE}:docs/video-assets.md"), re.M,
    ))
    if len(manifest) != 8:
        raise SystemExit("Invalid original media manifest.")
    if originals:
        for path, sha in manifest.items():
            video = originals / Path(path).name
            if not video.is_file() or digest(video) != sha:
                raise SystemExit(f"Missing or altered V8 original: {video}")
    allowed_asset_changes = {"assets/video-previews/showreel-v9.webp"}
    changed_assets = set(git("diff", "--name-only", BASELINE, commit, "--", "assets").splitlines())
    if changed_assets - allowed_asset_changes:
        raise SystemExit(f"V8 asset changed: {changed_assets - allowed_asset_changes}")

    with subprocess.Popen(["git", "archive", commit], stdout=subprocess.PIPE) as archive:
        with tarfile.open(fileobj=archive.stdout, mode="r|") as files:
            for entry in files:
                name = entry.name
                root_code = "/" not in name and Path(name).suffix in {".js", ".css"}
                if not entry.isfile() or not (name in RUNTIME or root_code or name.startswith("assets/")):
                    continue
                dest = out / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("wb") as handle, files.extractfile(entry) as source:
                    shutil.copyfileobj(source, handle)
        if archive.wait():
            raise SystemExit("Git archive failed.")

    page = out / "index.html"
    html = page.read_text()
    reference_html = git("show", f"{BASELINE}:index.html")
    for identifier in ("photo-data", "project-data", "scrub-preview-data"):
        pattern = rf'<script id="{identifier}"[^>]*>(.*?)</script>'
        old_data = json.loads(re.search(pattern, reference_html, re.S)[1])
        new_data = json.loads(re.search(pattern, html, re.S)[1])
        if identifier == "scrub-preview-data":
            new_data.pop("showreel", None)
        if old_data != new_data:
            raise SystemExit(f"V8 content changed: {identifier}")
    for path, sha in manifest.items():
        if path not in html:
            raise SystemExit(f"Source mapping missing: {path}")
        if originals:
            dest = out / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(originals / Path(path).name, dest)
            if digest(dest) != sha:
                raise SystemExit(f"Video changed during copy: {path}")
        else:
            html = html.replace(path, STAGING_MEDIA + path)
    if staging:
        html = re.sub(r'^.*(?:rel="canonical"|property="og:url").*\n', "", html, flags=re.M)
        policy = re.search(r"Content-Security-Policy: (.+)", (out / "_headers").read_text())[1]
        policy = re.sub(r";\s*frame-ancestors[^;]*", "", policy)
        policy = policy.replace("media-src 'self' blob:", "media-src 'self' blob: " + STAGING_MEDIA.rstrip("/"))
        html = html.replace("<head>", f'<head>\n<meta http-equiv="Content-Security-Policy" content="{policy}">', 1)
        html = html.replace("</head>", '<meta name="robots" content="noindex,nofollow">\n</head>', 1)
        (out / "_headers").unlink()
        (out / "sitemap.xml").unlink()
        (out / "robots.txt").write_text("User-agent: *\nDisallow: /\n")
        html = html.replace("</body>", '<div class="preview-build">Private V9 staging / Git '
                            f'<a href="https://github.com/tarix-mp4/Portfolio/commit/{commit}">{commit[:12]}</a></div></body>', 1)
    html = html.replace("</head>", f'<meta name="portfolio-commit" content="{commit}">\n</head>', 1)
    page.write_text(html)
    metadata = {"branch": "v9-directors-playground", "commit": commit, "baseline": BASELINE,
                "kind": "private staging" if staging else "self-contained release",
                "original_media": {p: {"sha256": sha, "source": STAGING_MEDIA + p if staging else p}
                                   for p, sha in manifest.items()},
                "files": {p.relative_to(out).as_posix(): digest(p) for p in sorted(out.rglob("*")) if p.is_file()}}
    (out / "release.json").write_text(json.dumps(metadata, indent=2) + "\n")
    print(f"{commit[:12]} · {metadata['kind']} · {len(metadata['files'])} files · {len(manifest)} original video mappings")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision")
    parser.add_argument("output", type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--originals", type=Path, help="Directory containing the eight verified V8 MP4s.")
    mode.add_argument("--staging", action="store_true", help="Stream the original files from the existing media origin.")
    args = parser.parse_args()
    build(args.revision, args.output, args.originals, args.staging)
