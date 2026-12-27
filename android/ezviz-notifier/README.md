# EzCamToTV — the phone half of the camera cards

The launcher draws the card; this app is what tells it a camera fired.

- Reads notifications from one app only (default `com.ezviz`), through Android's
  notification access. No Accessibility service is used or requested.
- Never forwards a running-state notification, a service notification, or anything
  that looks like a verification code (Arabic or English).
- Sends the notification's picture centre-cropped to 16:9 at the camera's own resolution (up to
  1920 px wide), JPEG, and only shrinks it when the bytes would pass the TV's 400 KB cap (the card
  keeps the last frame that fits, at 380 KB).
- Sends it over the home network only: `POST /notify` to the TV with a bearer token,
  a timestamp, a nonce and an HMAC-SHA256 over `ts.nonce.body`. The token is issued
  once by `POST /pair` with the 6-digit code the launcher shows.
- Off by default; nothing is sent until the switch is on and the phone is paired.

## Icon

- Launcher icon: `res/mipmap-*/ic_launcher.png` (48 to 192 px) plus an adaptive icon
  (`res/mipmap-anydpi-v26/ic_launcher.xml`) on a #10141A glass panel with a gold camera.
- Notification small icon: `res/drawable/ic_stat_ezcam.xml`, one flat white silhouette,
  used by the quiet status line the app shows while it is on.
- App name: `EZVIZ to TV` in English, `إشعارات كاميرا EZVIZ` in Arabic.

## Build

    export ANDROID_HOME=/path/to/sdk
    ./build.sh          # writes EzCamToTV.apk and prints its sha256

Or let GitHub build it: `.github/workflows/apk.yml` runs on every push that touches this folder
(and on demand), on a machine that already has the SDK. It needs two repository secrets once:
`APK_KEYSTORE_B64` (`base64 -w0 keystore.jks`) and `APK_KEYSTORE_PASS`. The key must be the one the
phone already trusts - Android refuses an update signed with a different key - so the keystore is
never committed and never regenerated.

## Test off the phone

`hosttest/` compiles the real `TvClient.java` and `Filter.java` for a desktop JVM
(stubs for `org.json` and `SharedPreferences` live in `hosttest/stubs`) and drives
them against the real receiver block lifted out of `app/bridge/service.js`:

    cd hosttest
    javac -encoding UTF-8 -d out $(find stubs -name "*.java") \
        ../src/com/instinct/ezcam/Prefs.java ../src/com/instinct/ezcam/TvClient.java \
        ../src/com/instinct/ezcam/Filter.java com/instinct/ezcam/HostTest.java com/instinct/ezcam/FilterTest.java
    node run.js

37 checks: the gate's rules (package, ongoing, service, verification code, switch off,
permission parsing), pairing, wrong code, unknown token, a 5-minute-old timestamp,
corrupt and oversized pictures, the picture written as a JPEG, and the card carrying
the name and text.
