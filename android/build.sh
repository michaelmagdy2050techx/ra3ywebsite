#!/bin/bash
# Builds and signs the Android app (APK) for the lab website.
# Needs: android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange (apt) and a JDK.
# Usage: KEYSTORE=/path/ra3y-lab.keystore KS_PASS=... ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/obj"
aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$SDK"
javac -nowarn --release 8 -encoding UTF-8 -classpath "$SDK" -d "$OUT/obj" \
  $(find src "$OUT/gen" -name '*.java') 2>&1 | grep -v 'bootstrap classpath\|^warning\|^1 warning' || true
dalvik-exchange --dex --min-sdk-version=21 --output="$OUT/classes.dex" "$OUT/obj"
aapt package -f -M AndroidManifest.xml -S res -I "$SDK" -F "$OUT/app.unsigned.apk"
(cd "$OUT" && aapt add app.unsigned.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/app.unsigned.apk" "$OUT/app.aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "env:KS_PASS" --out "$OUT/ra3y-lab.apk" "$OUT/app.aligned.apk"
apksigner verify --print-certs "$OUT/ra3y-lab.apk" | head -3
ls -la "$OUT/ra3y-lab.apk"
