"""Local development tools; no global installation or credential storage."""

import base64
import hashlib
import io
import json
from pathlib import Path
import platform
import shutil
import tarfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
WASM_VERSION = "0.2.130"


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "trams-development/0.1"})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read(64 * 1024 * 1024 + 1)
    if len(data) > 64 * 1024 * 1024:
        raise ValueError("Development tool download exceeds 64 MiB")
    return data


def unpack(data, destination):
    destination.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        archive.extractall(destination, filter="data")


def npm():
    existing = shutil.which("npm.cmd" if platform.system() == "Windows" else "npm")
    if existing:
        return [existing]
    directory = ROOT / "build/tools/npm"
    cli = directory / "package/bin/npm-cli.js"
    if not cli.exists():
        metadata = json.loads(get("https://registry.npmjs.org/npm/latest"))
        data = get(metadata["dist"]["tarball"])
        algorithm, digest = metadata["dist"]["integrity"].split("-", 1)
        if algorithm != "sha512" or hashlib.sha512(data).digest() != base64.b64decode(digest):
            raise ValueError("npm archive integrity check failed")
        unpack(data, directory)
    return [shutil.which("node") or "node", str(cli)]


def wasm_bindgen():
    existing = shutil.which("wasm-bindgen")
    if existing:
        return existing
    system, machine = platform.system(), platform.machine().lower()
    target = {("Windows", "amd64"): "x86_64-pc-windows-msvc",
              ("Linux", "x86_64"): "x86_64-unknown-linux-musl",
              ("Darwin", "arm64"): "aarch64-apple-darwin",
              ("Darwin", "x86_64"): "x86_64-apple-darwin"}.get((system, machine))
    if not target:
        raise ValueError("Install wasm-bindgen-cli " + WASM_VERSION + " for this platform")
    directory = ROOT / "build/tools/wasm-bindgen"
    executable = directory / ("wasm-bindgen.exe" if system == "Windows" else "wasm-bindgen")
    if not executable.exists():
        release = json.loads(get("https://api.github.com/repos/wasm-bindgen/wasm-bindgen/releases/tags/" + WASM_VERSION))
        name = f"wasm-bindgen-{WASM_VERSION}-{target}.tar.gz"
        asset = next(a for a in release["assets"] if a["name"] == name)
        data = get(asset["browser_download_url"])
        if asset.get("digest") and asset["digest"] != "sha256:" + hashlib.sha256(data).hexdigest():
            raise ValueError("wasm-bindgen release digest does not match")
        unpack(data, directory)
        original = next(p for p in directory.rglob(executable.name) if p != executable)
        shutil.copy2(original, executable)
    return str(executable)


if __name__ == "__main__":
    print("npm:", npm())
    print("wasm-bindgen:", wasm_bindgen())
