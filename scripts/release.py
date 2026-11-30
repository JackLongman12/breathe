"""Build and publish a Breathe release that installed apps pick up by themselves.

    python scripts/release.py            # build + publish
    python scripts/release.py --dry-run  # build only, files land in dist/

Version numbers:
  * APP_VERSION in www/js/app.js        - the app version users see (bump for every release)
  * versionCode in android/app/build.gradle - bump ONLY when native code changes
    (Java, plugins, AndroidManifest, Capacitor upgrade). Also bump versionName to match.

If versionCode did not change, installed apps update silently in the background (web files only).
If it did, installed apps download the new APK in-app and show Android's install prompt.
"""
import hashlib, json, os, re, subprocess, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = "JackLongman12/breathe"
DIST = os.path.join(ROOT, "dist")


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def run(cmd, cwd=ROOT):
    print("+", " ".join(cmd))
    # shell=True on Windows so npx/gh resolve; quote args that contain spaces
    if os.name == "nt":
        subprocess.run(subprocess.list2cmdline(cmd), cwd=cwd, check=True, shell=True)
    else:
        subprocess.run(cmd, cwd=cwd, check=True)


def main():
    dry = "--dry-run" in sys.argv
    version = re.search(r"const APP_VERSION = '([^']+)'", read("www/js/app.js")).group(1)
    gradle = read("android/app/build.gradle")
    code = int(re.search(r"versionCode (\d+)", gradle).group(1))
    name = re.search(r'versionName "([^"]+)"', gradle).group(1)
    tag = f"v{version}"
    base = f"https://github.com/{REPO}/releases/download/{tag}"

    # 1. Build the APK (contains the same web files as the bundle)
    run(["npx", "cap", "sync", "android"])
    android = os.path.join(ROOT, "android")
    gradlew = os.path.join(android, "gradlew.bat" if os.name == "nt" else "gradlew")
    run([gradlew, "assembleDebug", "-q"], cwd=android)

    os.makedirs(DIST, exist_ok=True)
    apk = os.path.join(DIST, "Breathe.apk")
    with open(os.path.join(ROOT, "android/app/build/outputs/apk/debug/app-debug.apk"), "rb") as src, open(apk, "wb") as dst:
        dst.write(src.read())

    # 2. Zip the web files (index.html at the zip root)
    bundle = os.path.join(DIST, "www.zip")
    with zipfile.ZipFile(bundle, "w", zipfile.ZIP_DEFLATED) as z:
        for folder, _, files in os.walk(os.path.join(ROOT, "www")):
            for f in files:
                full = os.path.join(folder, f)
                z.write(full, os.path.relpath(full, os.path.join(ROOT, "www")).replace(os.sep, "/"))

    # 3. Manifest read by installed apps
    manifest = {
        "version": version,
        "minNativeCode": code,  # web files in this release expect at least this APK
        "bundle": {"url": f"{base}/www.zip", "sha256": sha256(bundle)},
        "apk": {"url": f"{base}/Breathe.apk", "sha256": sha256(apk), "versionCode": code, "versionName": name},
    }
    with open(os.path.join(DIST, "update.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(json.dumps(manifest, indent=2))

    if dry:
        print("Dry run: files are in dist/")
        return
    notes = os.environ.get("RELEASE_NOTES", f"Breathe {version}. Installed apps update themselves.")
    run(["gh", "release", "create", tag, apk, bundle, os.path.join(DIST, "update.json"),
         "--repo", REPO, "--title", f"Breathe {version}", "--notes", notes])


if __name__ == "__main__":
    main()
