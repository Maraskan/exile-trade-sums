"""Build a clean Chrome Web Store ZIP package for Exile Trade Sums."""

from __future__ import annotations

import json
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST_DIR = ROOT / "dist"

RUNTIME_FILES = [
    "manifest.json",
    "calculator.js",
    "parser.js",
    "sorter.js",
    "content.js",
    "sidecard.js",
    "styles.css",
    "popup.html",
    "popup.css",
    "popup.js",
    "icons/icon-16.png",
    "icons/icon-48.png",
    "icons/icon-128.png",
]


def read_png_dimensions(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a valid PNG file")
    width, height = struct.unpack(">II", data[16:24])
    return width, height


def validate_manifest(manifest: dict) -> None:
    if manifest.get("manifest_version") != 3:
        raise ValueError("manifest_version must be 3")
    desc = manifest.get("description", "")
    if not (1 <= len(desc) <= 132):
        raise ValueError(f"description length must be 1..132 (got {len(desc)})")
    name = manifest.get("name", "")
    if not (1 <= len(name) <= 75):
        raise ValueError(f"name length must be 1..75 (got {len(name)})")

    for section_name, mapping in (
        ("icons", manifest.get("icons", {})),
        ("action.default_icon", manifest.get("action", {}).get("default_icon", {})),
    ):
        for size_str, rel_path in mapping.items():
            expected = int(size_str)
            icon_path = ROOT / rel_path
            if not icon_path.is_file():
                raise FileNotFoundError(f"Missing {section_name} file: {rel_path}")
            w, h = read_png_dimensions(icon_path)
            if (w, h) != (expected, expected):
                raise ValueError(
                    f"{rel_path} dimensions {w}x{h} do not match declared {expected}x{expected}"
                )


def build_zip() -> Path:
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    validate_manifest(manifest)

    for rel in RUNTIME_FILES:
        if not (ROOT / rel).is_file():
            raise FileNotFoundError(f"Missing runtime file: {rel}")

    version = manifest["version"]
    slug = manifest["name"].lower().replace(" ", "-")
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    out_path = DIST_DIR / f"{slug}-v{version}.zip"

    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in RUNTIME_FILES:
            zf.write(ROOT / rel, arcname=rel)

    print(f"Packaged: {out_path.name} ({out_path.stat().st_size:,} bytes, {len(RUNTIME_FILES)} files)")
    return out_path


if __name__ == "__main__":
    build_zip()
