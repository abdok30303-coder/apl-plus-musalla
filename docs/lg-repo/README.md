# LG webOS homebrew repository

This folder is the [webOS Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel)
repository for Salah Launcher. The channel reads one JSON file per repository:

    https://abdok30303-coder.github.io/apl-plus-musalla/lg-repo/apps.json

Add that URL in Homebrew Channel → Settings → Add repository. Nothing else is needed; the channel then
lists the app, installs the `.ipk` from the GitHub release and offers updates when the version changes.

## Files

| file | what it is |
| --- | --- |
| `apps.json` | the repository index: `paging` + `packages[]`, each with `id`, `title`, `iconUri`, `manifestUrl` and the manifest itself |
| `manifest.json` | the current package's manifest: `id`, `version`, `ipkUrl`, `ipkHash.sha256`, `ipkSize`, `rootRequired` |
| `icons/com.abdok.salahlauncher.png` | 160×160 icon |
| `description.html` | the long description the channel opens |

## Building it

    python tools/make-lg-repo.py --ipk dist/salah-launcher-lg-v0.1.0.ipk

That writes the manifest with the real sha256 and size, and puts the package in `apps.json`. Without
`--ipk` it writes an empty index (the repository exists and lists nothing yet).

**Update this folder in place, never replace it.** The script writes `apps.json`, `manifest.json` and
`icons/` and nothing else: `description.html` and `README.md` are hand-written and `apps.json` points
`fullDescriptionUrl` at `description.html`, so deleting the folder and dropping the script's output in
its place publishes a live 404. The script refuses to run when either file is missing.

Where the script lives: `tools/make-lg-repo.py` is on the **`feat/lg-webos` branch**, not on `main` (main
carries Samsung's tree only). Take it from that branch before regenerating anything here.

The `.ipk` itself is a release asset on the tag `lg-v<version>`, named
`salah-launcher-lg-v<version>.ipk`, published with `make_latest: false` so the Samsung release stays the
latest one on the repository.
