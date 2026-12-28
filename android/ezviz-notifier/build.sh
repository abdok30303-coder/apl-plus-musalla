#!/bin/sh
# Builds EzCamToTV.apk from these sources. Needs a JDK 17, an Android SDK with
# platforms/android-34 and build-tools/34.0.0, and a keystore (make one with keytool).
set -e
: "${ANDROID_HOME:?set ANDROID_HOME}"
BT="$ANDROID_HOME/build-tools/34.0.0"
AJ="$ANDROID_HOME/platforms/android-34/android.jar"
# v8.9.373: nothing that signs has a default any more. A guessed password or a default keystore path
# either fails late - after the whole build - or signs with a key nobody expected, and a signature
# cannot be undone once the APK is out. Each one has to be given, and the file has to be there.
: "${KS:?set KS to the keystore file - there is no default}"
: "${KSPASS:?set KSPASS to the keystore password - there is no default and none is built in}"
: "${KSALIAS:?set KSALIAS to the key alias - there is no default}"
[ -f "$KS" ] || { echo "build.sh: no keystore at $KS" >&2; exit 1; }
[ -r "$KS" ] || { echo "build.sh: the keystore $KS is not readable" >&2; exit 1; }
rm -rf out && mkdir -p out/gen out/classes out/dex out/stage
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -o out/base.apk --manifest AndroidManifest.xml -I "$AJ" --java out/gen out/res.zip
javac -encoding UTF-8 -source 8 -target 8 -cp "$AJ" -d out/classes $(find src out/gen -name "*.java")
"$BT/d8" --lib "$AJ" --min-api 26 --output out/dex $(find out/classes -name "*.class")
cp out/base.apk out/unsigned.apk
cp out/dex/classes.dex out/stage/
(cd out/stage && zip -q -X ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 out/unsigned.apk out/aligned.apk
"$BT/apksigner" sign --ks "$KS" --ks-key-alias "$KSALIAS" --ks-pass "pass:$KSPASS" --key-pass "pass:$KSPASS" --out EzCamToTV.apk out/aligned.apk
"$BT/apksigner" verify EzCamToTV.apk
sha256sum EzCamToTV.apk
