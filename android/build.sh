#!/bin/bash
# Builds the app with the Android SDK's own tools and nothing else: no Gradle, no libraries.
#
#   ./build.sh test   the tests of all that isn't Android's, on this computer
#   ./build.sh        the app, as out/frame14-<version>.apk
#
# Both want a JDK, 17 or later, on the PATH; the app also ANDROID_HOME, with platforms/android-35
# and build-tools/35.0.0. It is signed with the key FRAME14_KEYSTORE names, made the first time.
# Keep that file: a tablet takes an update only from the key it was installed with.
set -euo pipefail
cd "$(dirname "$0")"

OUT="${FRAME14_OUT:-$PWD/out}"
SRC=src/io/github/thefreymaster/frame14
VERSION=$(sed -n 's/.*name="version"[^>]*>\([^<]*\)<.*/\1/p' res/values/strings.xml)

if [ "${1:-}" = test ]; then
  # The three jars are Maven Central's, each held to its hash.
  LIBS="${FRAME14_TEST_LIBS:-$OUT/libs}"
  jar_of() {
    local file="$LIBS/${1##*/}"
    mkdir -p "$LIBS"
    [ -f "$file" ] || curl -fsSL -o "$file" "https://repo1.maven.org/maven2/$1"
    echo "$2  $file" | sha256sum -c --quiet
    TEST_PATH="$TEST_PATH:$file"
  }
  TEST_PATH="$OUT/test"
  jar_of junit/junit/4.13.2/junit-4.13.2.jar 8e495b634469d64fb8acfa3495a065cbacc8a0fff55ce1e31007be4c16dc57d3
  jar_of org/hamcrest/hamcrest-core/1.3/hamcrest-core-1.3.jar 66fdef91e9739348df7a096aa384a5685f4e875584cce89386a7a47251c4d8e9
  jar_of org/json/json/20240303/json-20240303.jar 3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed
  rm -rf "$OUT/test" && mkdir -p "$OUT/test"
  javac -Xlint:-options -source 8 -target 8 -cp "$TEST_PATH" -d "$OUT/test" \
    $SRC/{Address,Battery,Glide,Http,Link,Motion,ScreenKeeper,Sound,Voice,Ws}.java test/io/github/thefreymaster/frame14/*.java
  # The link is tested against the real server, over the web tests' stand-in Home Assistant. Without
  # the web app's packages (npm install in ../frame14) those tests are left out.
  if [ -z "${FRAME14_URL:-}" ] && [ -d ../frame14/node_modules ]; then
    export FRAME14_URL=http://127.0.0.1:4191 FRAME14_STUB_URL=http://127.0.0.1:8391
    mkdir -p "$OUT/data"
    pushd ../frame14 >/dev/null
    STUB_PORT=8391 node tests/stub/stub-ha.mjs >"$OUT/stub.log" 2>&1 &
    trap 'kill $(jobs -p)' EXIT
    PORT=4191 HA_URL=http://127.0.0.1:8391 HA_TOKEN=x FRAME14_CONFIG=tests/stub/frame14.test.json \
      FRAME14_DATA_DIR="$OUT/data" node index.js >"$OUT/server.log" 2>&1 &
    popd >/dev/null
    curl -fs --retry 40 --retry-delay 1 --retry-connrefused -o /dev/null "$FRAME14_URL/api" ||
      { cat "$OUT/stub.log" "$OUT/server.log" && exit 1; }
  fi
  java -cp "$TEST_PATH" org.junit.runner.JUnitCore \
    io.github.thefreymaster.frame14.{Address,Battery,Glide,Motion,ScreenKeeper,Sound,Voice,Link}Test
  exit
fi

TOOLS="${ANDROID_HOME:?wants the folder of the Android SDK}/build-tools/35.0.0"
ANDROID="$ANDROID_HOME/platforms/android-35/android.jar"
KEY="${FRAME14_KEYSTORE:-$HOME/.config/frame14-android/release.p12}"
if [ ! -f "$KEY" ]; then
  mkdir -p "$(dirname "$KEY")"
  (umask 077 && head -c 24 /dev/urandom | base64 >"$KEY.password")
  (umask 077 && keytool -genkeypair -alias frame14 -keyalg RSA -keysize 3072 -validity 18250 \
    -dname "CN=Frame14" -storetype PKCS12 -keystore "$KEY" -storepass:file "$KEY.password")
  echo "A new signing key: $KEY, its password beside it. Back both up."
fi

WORK="$OUT/work"
rm -rf "$WORK" && mkdir -p "$WORK"/{gen,classes,dex}
"$TOOLS/aapt2" compile --dir res -o "$WORK/res.zip"
"$TOOLS/aapt2" link -I "$ANDROID" --manifest AndroidManifest.xml -A assets \
  --java "$WORK/gen" -o "$WORK/app.apk" "$WORK/res.zip"
# Android's own classes to compile against, java.* too: what isn't on the tablet doesn't compile.
javac -Xlint:-options -source 8 -target 8 -bootclasspath "$ANDROID:$TOOLS/core-lambda-stubs.jar" \
  -d "$WORK/classes" \
  $(find "$WORK/gen" src -name '*.java')
java -cp "$TOOLS/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 34 --lib "$ANDROID" \
  --output "$WORK/dex" $(find "$WORK/classes" -name '*.class')
jar -ufM "$WORK/app.apk" -C "$WORK/dex" classes.dex
"$TOOLS/zipalign" -f 4 "$WORK/app.apk" "$WORK/aligned.apk"
APK="$OUT/frame14-$VERSION.apk"
java -jar "$TOOLS/lib/apksigner.jar" sign --ks "$KEY" --ks-pass "file:$KEY.password" \
  --out "$APK" "$WORK/aligned.apk"
rm -rf "$WORK" "$APK.idsig"
echo "$APK"
