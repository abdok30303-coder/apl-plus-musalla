#!/bin/sh
# Builds EzCamToTV.apk from these sources. Needs a JDK 17, an Android SDK with
# platforms/android-34 and build-tools/34.0.0, and a keystore (make one with keytool).
set -e
: "${ANDROID_HOME:?set ANDROID_HOME}"
BT="$ANDROID_HOME/build-tools/34.0.0"
AJ="$ANDROID_HOME/platforms/android-34/android.jar"
KS="${KS:-keystore.jks}"
KSPASS="${KSPASS:-ezcam123}"
rm -rf out && mkdir -p out/gen out/classes out/dex out/stage
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -o out/base.apk --manifest AndroidManifest.xml -I "$AJ" --java out/gen out/res.zip
javac -encoding UTF-8 -source 8 -target 8 -cp "$AJ" -d out/classes $(find src out/gen -name "*.java")
"$BT/d8" --lib "$AJ" --min-api 26 --output out/dex $(find out/classes -name "*.class")
cp out/base.apk out/unsigned.apk
cp out/dex/classes.dex out/stage/
(cd out/stage && zip -q -X ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 out/unsigned.apk out/aligned.apk
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KSPASS" --key-pass "pass:$KSPASS" --out EzCamToTV.apk out/aligned.apk
"$BT/apksigner" verify EzCamToTV.apk
sha256sum EzCamToTV.apk
