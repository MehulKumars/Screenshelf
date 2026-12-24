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
# A simulator does not reliably file added pictures as screenshots, and there is no command for it. A real iPhone does it as it
# takes them. So where needed, this sets the mark in the simulator's own photo library, which is what the app asks for.
library=~/Library/Developer/CoreSimulator/Devices/$phone/data/Media/PhotoData/Photos.sqlite
kinds() { sqlite3 -cmd '.timeout 20000' "$library" "select ZUNIFORMTYPEIDENTIFIER, 'kind', ZKINDSUBTYPE, count(*) from ZASSET group by 1, 3"; }
kinds
if [ "$(sqlite3 -cmd '.timeout 20000' "$library" 'select count(*) from ZASSET where ZKINDSUBTYPE = 10')" -lt 30 ]; then
  say "marking them as screenshots"
  sqlite3 -cmd '.timeout 20000' "$library" "update ZASSET set ZKINDSUBTYPE = 10 where ZUNIFORMTYPEIDENTIFIER = 'public.png'" || true
  pkill photolibraryd || true
  sleep 5
  kinds
fi
say "installing"
xcrun simctl install "$phone" "$app"

# The very first launch on a new simulator is slow. Getting it over with keeps it out of the test.
say "opening"
xcrun simctl launch "$phone" "$id"
sleep 45

# A new simulator spends its first minutes indexing itself, and on a slow Mac nothing else gets a turn until it is done.
say "waiting for the phone to settle"
calm=0
for i in $(seq 1 60); do
  busy=$(ps -A -o %cpu= | awk '{s += $1} END {print int(s)}')
  if [ "$busy" -lt 130 ]; then calm=$((calm + 1)); else calm=0; fi
  if [ $((i % 6)) -eq 1 ]; then say "$busy% busy: $(ps -A -r -o %cpu=,comm= | head -5 | awk '{n = split($2, a, "/"); printf "%s %s, ", a[n], $1}')"; fi
  if [ $calm -ge 3 ]; then break; fi
  sleep 10
done

ruby "$here/make_project.rb" "$work"
status=0
say "testing"
touch "$TEST_RUNNER_SHOTS/results.txt"
tail -F "$TEST_RUNNER_SHOTS/results.txt" 2>/dev/null &
watching=$!
(sleep 2400 && echo "stopping: this has taken 40 minutes" && pkill xcodebuild) &
limit=$!
xcodebuild test -project "$work/Try.xcodeproj" -scheme Try -destination "id=$phone" -derivedDataPath "$work/build" -retry-tests-on-failure -test-iterations 3 > "$work/log.txt" 2>&1 || status=$?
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
