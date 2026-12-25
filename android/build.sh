#!/usr/bin/env bash
# Build a private test APK with Android SDK 36 and a local test certificate.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
root=$PWD
sdk=${ANDROID_HOME:-"$HOME/Android/Sdk"}
tools=${CINEMAFLOW_TOOLS:-"$sdk/build-tools/36.0.0"}
platform=${CINEMAFLOW_PLATFORM:-"$sdk/platforms/android-36"}
jar=$platform/android.jar
out=$root/build
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mkdir -p "$out" "$scratch"/{classes,tests,dex}
if [[ -n "${ECJ_JAR:-}" ]]; then
  compiler=(java -jar "$ECJ_JAR" -1.8 -proc:none)
else
  compiler=(javac -source 8 -target 8 -proc:none)
fi
compile() {
  "${compiler[@]}" -encoding UTF-8 -bootclasspath "$jar:$tools/core-lambda-stubs.jar" "$@"
}
compile -d "$scratch/tests" src/app/cinemaflow/rd/Selection.java test/SelectionTest.java
java -cp "$scratch/tests" app.cinemaflow.rd.SelectionTest
compile -d "$scratch/classes" src/app/cinemaflow/rd/*.java
"$tools/d8" --min-api 28 --lib "$jar" --output "$scratch/dex" "$scratch/classes"/app/cinemaflow/rd/*.class
"$tools/aapt2" compile --dir res -o "$scratch/res.zip"
"$tools/aapt2" link -o "$scratch/unsigned.apk" -I "$jar" --manifest AndroidManifest.xml \
    --min-sdk-version 28 --target-sdk-version 36 -A assets "$scratch/res.zip"
(cd "$scratch/dex"; zip -q -0 "$scratch/unsigned.apk" classes.dex)
"$tools/zipalign" -f -p 4 "$scratch/unsigned.apk" "$scratch/aligned.apk"
keydir=${CF_TEST_KEY_DIR:-"$HOME/.local/share/cinemaflow-build"}
mkdir -p "$keydir"
key=$keydir/development.p12
if [[ ! -f "$key" ]]; then
  head -c 40 /dev/urandom | base64 > "$keydir/pass"
  keytool -genkeypair -keystore "$key" -storepass:file "$keydir/pass" -storetype PKCS12 \
    -alias localdev -keyalg RSA -keysize 3072 -validity 3650 -dname "CN=CinemaFlow Android Development"
fi
apk="$out/CinemaFlow-0.1.0.apk"
"$tools/apksigner" sign --ks "$key" --ks-pass "file:$keydir/pass" --ks-key-alias localdev \
    --out "$apk" "$scratch/aligned.apk"
"$tools/apksigner" verify --verbose "$apk"
"$tools/zipalign" -c -p 4 "$apk"
"$tools/aapt2" dump permissions "$apk"
echo "Built $apk"
