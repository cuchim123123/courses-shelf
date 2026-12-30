#!/bin/bash
set -euo pipefail
bash ios/build.sh iphonesimulator
device=$(xcrun simctl list devices available -j | python3 -c 'import sys,json; print(next(d["udid"] for r,a in json.load(sys.stdin)["devices"].items() if "iOS" in r for d in a if "iPhone" in d["name"]))')
xcrun simctl boot "$device" || true
xcrun simctl bootstatus "$device" -b
app=io.github.cuchim123123.courseshelf
xcrun simctl install "$device" .local/iphonesimulator/Payload/CourseShelf.app
docs="$(xcrun simctl get_app_container "$device" "$app" data)/Documents"
dir="$docs/Fixtures/Example"
mkdir -p "$dir/02@First" "$dir/10@Last"
python3 - "$dir/02@First/01@Example.wav" <<'PY'
import sys, wave
with wave.open(sys.argv[1], 'wb') as stream:
    stream.setparams((1,2,16000,0,'NONE','silent'))
    stream.writeframes(bytes(4*16000*2))
PY
printf '1\n00:00:00,000 --> 00:00:02,000\nLocal example\n' > "$dir/02@First/01@Example.srt"
echo '<img src="a%20%22b%22.png"><script>throw Error("unsafe")</script>' > "$dir/10@Last/page.html"
echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' | base64 -D > "$dir/10@Last/a _b_.png"
xcrun simctl launch "$device" "$app" --fixture
for i in {1..80}; do
 if [[ -f "$docs/result" ]]; then cat "$docs/result"; grep -qx PASS "$docs/result"; exit $?; fi
 sleep 1
done
xcrun simctl spawn "$device" log show --last 2m --predicate 'process == "CourseShelf"' | tail -60
exit 1
