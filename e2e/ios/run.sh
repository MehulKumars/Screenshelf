#!/bin/bash
# Tries the finished app on an iPhone simulator. Usage: e2e/ios/run.sh Screenshelf.app
set -euo pipefail
app=$1
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
id=com.mehulkumars.screenshelf
export TEST_RUNNER_SHOTS="$PWD/ios-shots"
mkdir -p "$TEST_RUNNER_SHOTS"

phone=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
by = json.load(sys.stdin)["devices"]
new = max((r for r in by if "iOS" in r and any("iPhone" in d["name"] for d in by[r])), key=lambda r: [int(n) for n in re.findall(r"\d+", r)])
phones = [d for d in by[new] if "iPhone" in d["name"]]
pick = next((d for d in phones if re.fullmatch(r"iPhone \d+", d["name"])), phones[0])
print(pick["name"], new.split(".")[-1], file=sys.stderr)
print(pick["udid"])')
say() { echo "[$(date +%T)] $*"; }
say "starting the phone"
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone" -b | tail -1
# The test tool waits for the screen to stop moving before it does anything.
xcrun simctl spawn "$phone" defaults write com.apple.Accessibility ReduceMotionEnabled -bool true
say "adding photos"

python3 "$here/as_screenshots.py" "$here/../fixtures/images" "$work/photos"
xcrun simctl addmedia "$phone" "$work"/photos/*.png
say "installing"
xcrun simctl install "$phone" "$app"
xcrun simctl privacy "$phone" grant photos "$id"

# Opened once by hand first, to see how long it takes to get past its logo with nothing else going on.
say "opening"
xcrun simctl launch "$phone" "$id"
for s in 5 15 30 60; do
  sleep $((s / 2))
  xcrun simctl io "$phone" screenshot "$TEST_RUNNER_SHOTS/00-open-$s.png" 2> /dev/null || true
done
stuck() {
  echo "---- what the app is doing ----"
  for p in $(pgrep -x Screenshelf); do
    ps -o pid,stat,%cpu,etime -p "$p"
    sample "$p" 2 -mayDie 2> /dev/null | sed -n '/Call graph/,/Total number/p' | cut -c1-200 | grep -vE "^ +[+!:| ]*[0-9]+ (thread_start|_pthread)" | awk '/Thread_/ {n = 0} n++ < 28' | head -260
  done
}
stuck

ruby "$here/make_project.rb" "$work"
status=0
say "testing"
touch "$TEST_RUNNER_SHOTS/results.txt"
tail -F "$TEST_RUNNER_SHOTS/results.txt" 2>/dev/null &
watching=$!
(sleep 1500 && echo "stopping: this has taken 25 minutes" && pkill xcodebuild) &
limit=$!
xcodebuild test -project "$work/Try.xcodeproj" -scheme Try -destination "id=$phone" -derivedDataPath "$work/build" > "$work/log.txt" 2>&1 || status=$?
kill $watching $limit 2>/dev/null || true
say "finished with $status"

echo "---- results ----"
cat "$TEST_RUNNER_SHOTS/results.txt" || true
if [ $status -ne 0 ]; then
  echo "---- test log ----"
  grep -E "error:|Failed|crash|Restarting|failed|idle" "$work/log.txt" | head -30 || true
  tail -40 "$work/log.txt" | cut -c1-300
  echo "---- app log ----"
  xcrun simctl spawn "$phone" log show --last 20m --style compact --predicate 'process == "Screenshelf" AND (messageType == error OR messageType == fault OR subsystem CONTAINS "react" OR subsystem CONTAINS "expo")' 2>/dev/null | cut -c1-300 | head -80 || true
  for f in $(ls -t ~/Library/Logs/DiagnosticReports/Screenshelf*.ips 2>/dev/null | head -1); do
    echo "---- crash ----"
    head -c 6000 "$f"
  done
fi
exit $status
