#!/bin/bash
set -euo pipefail
sdk=$1
out=".local/$sdk/Payload/CourseShelf.app"
mkdir -p "$out"
cp -R .local/site "$out/site"
python3 ios/icon.py "$out"
cp ios/Info.plist "$out/"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $GITHUB_RUN_NUMBER" "$out/Info.plist"
target=arm64-apple-ios17.0
if [[ $sdk = iphonesimulator ]]; then target="$(uname -m)-apple-ios17.0-simulator"; fi
xcrun --sdk "$sdk" swiftc -parse-as-library -swift-version 5 -O -target "$target" -sdk "$(xcrun --sdk "$sdk" --show-sdk-path)" ios/*.swift -o "$out/CourseShelf"
codesign --force --sign - "$out"
if [[ $sdk = iphoneos ]]; then
 (cd ".local/$sdk" && ditto -c -k --keepParent Payload ../CourseShelf.ipa)
 unzip -tq .local/CourseShelf.ipa
fi
