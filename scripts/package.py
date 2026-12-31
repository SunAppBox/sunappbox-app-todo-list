"""Validate the release and package only the runnable web application."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
FILES = ("app.json", "index.html", "icon.png", "styles.css", "app.mjs", "model.mjs")
VERSION = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", help="Require the Git tag to match the manifest")
    args = parser.parse_args()
    manifest = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if not VERSION.fullmatch(version) or len(version) > 64 or (
        args.tag is not None and args.tag != f"v{version}"
    ):
        parser.error("Use a stable vMAJOR.MINOR.PATCH tag matching app.json version")
    if (
        manifest["appJsonVersion"] != "1.0"
        or manifest["author"] != "sunappbox"
        or manifest["appId"] != "sunappbox.todo-list"
        or manifest["entry"] != "index.html"
        or manifest["icon"] != "icon.png"
        or type(manifest["iconVersion"]) is not int
        or manifest["iconVersion"] < 1
        or not 1 <= len(manifest["appInfo"]["appName"].strip()) <= 64
        or len(manifest["appInfo"]["description"]) > 300
    ):
        parser.error("Invalid app identity or package manifest")
    icon = (ROOT / "icon.png").read_bytes()
    if not 24 < len(icon) <= 128 * 1024 or icon[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR":
        parser.error("The store icon must be a PNG no larger than 128 KiB")
    width, height = struct.unpack(">II", icon[16:24])
    if width != height or not 16 <= width <= 1024:
        parser.error("The store icon must be square, 16–1024 px")

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    archive = output / "sunappbox-app.zip"
    with ZipFile(archive, "w") as package:
        for name in FILES:
            source = ROOT / name
            if source.is_symlink() or not source.is_file():
                parser.error(f"Missing regular file: {name}")
            info = ZipInfo(name, date_time=(2000, 1, 1, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            package.writestr(info, source.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    if archive.stat().st_size > 64 * 1024 * 1024:
        parser.error("ZIP exceeds 64 MiB")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (output / "sunappbox-app.zip.sha256").write_text(f"{digest}  {archive.name}\n", encoding="ascii")
    print(f"Packaged {archive.relative_to(ROOT)} ({archive.stat().st_size} bytes) · SHA-256 {digest}")


if __name__ == "__main__":
    main()
