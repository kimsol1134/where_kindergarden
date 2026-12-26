#!/usr/bin/env bash
# Local simulator verification only. Never archives, signs for distribution or contacts a tester.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
for tool in xcodebuild xcodegen xcrun python3; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Use macOS with Xcode and XcodeGen." >&2; exit 2; }
done
work="$(mktemp -d "${TMPDIR:-/tmp}/kindergarten-qa.XXXXXXXX")"
results="${NATIVE_QA_OUTPUT:-$root/outputs/ios-qa-$(date +%Y%m%d-%H%M%S)}"
simulator=""
dispose_simulator() {
  # This value is only assigned from simctl create in this process.
  if [[ "$simulator" =~ ^[[:xdigit:]-]{36}$ ]]; then
    xcrun simctl shutdown "$simulator" >/dev/null 2>&1 || true
    xcrun simctl delete "$simulator"
    simulator=""
  fi
}
cleanup_qa() {
  dispose_simulator
  rm -rf "$work"
}
trap cleanup_qa EXIT
mkdir -p "$results" "$work/ios/WhereKindergartenNative"
case "$results" in /*) ;; *) results="$(cd "$results" && pwd)" ;; esac
host="$root/ios/WhereKindergartenNative"
qa="$work/ios/WhereKindergartenNative/UITests"
# Generate a test-only project in a disposable tree. Never invoke the host pre-generation command.
cp -R "$host/UITests" "$qa"
ln -s "$root/ios/App" "$work/ios/App"
ln -s "$root/ios/NativeApp" "$work/ios/NativeApp"
ln -s "$root/public" "$work/public"
(cd "$qa" && xcodegen generate --spec project.yml)
xcrun simctl list --json > "$work/list.json"
python3 - "$work/list.json" > "$work/devices" <<'PY_SIMULATORS'
import json, os, sys
info = json.load(open(sys.argv[1]))
runtime, small, large = (os.getenv(key) for key in ("IOS_RUNTIME", "SMALL_TYPE", "LARGE_TYPE"))
if runtime and small and large and small != large:
    print(runtime, small, large)
    raise SystemExit
for entry in sorted(info["runtimes"], key=lambda x: tuple(int(p) for p in x["version"].split(".")), reverse=True):
    runtime = entry["identifier"]
    if ".iOS-" not in runtime or not entry.get("isAvailable") or int(entry["version"].split(".")[0]) < 17:
        continue
    types = [item["identifier"] for item in entry.get("supportedDeviceTypes", []) if isinstance(item, dict)]
    runtime_devices = info.get("devices", {})
    types += [d.get("deviceTypeIdentifier","") for d in runtime_devices.get(runtime, []) if d.get("isAvailable")]
    phones = [t for t in dict.fromkeys(types) if ".iPhone-" in t]
    small = next((t for t in phones if "SE-" in t or "mini" in t),
                 next((t for t in phones if not any(x in t for x in ("Plus","Max","Air","Pro"))), None))
    large = next((t for t in phones if "Max" in t or "Plus" in t), None)
    if small and large and small != large:
        print(runtime, small, large)
        break
else:
    sys.exit("Install an iOS 17+ simulator runtime with two sizes or specify IOS_RUNTIME, SMALL_TYPE and LARGE_TYPE.")
PY_SIMULATORS
read -r runtime small large < "$work/devices"
cp "$work/devices" "$results/devices.txt"
xcodebuild -version > "$results/xcode.txt"
git -C "$root" rev-parse HEAD > "$results/revision.txt"
# Compile the real checked-in host (including its build script) in both configurations.
for configuration in Debug Release; do
  xcodebuild -project "$host/WhereKindergartenNative.xcodeproj" -scheme WhereKindergartenNative \
    -configuration "$configuration" -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath "$work/host" CODE_SIGNING_ALLOWED=NO build | tee "$results/build-$configuration.log"
  python3 "$root/scripts/check-ios-privacy.py" "$work/host/Build/Products/$configuration-iphonesimulator/WhereKindergartenNative.app"
done
did_run_package=false
for device in "$small" "$large"; do
  for size in large accessibility-extra-extra-extra-large; do
    simulator="$(xcrun simctl create "Kindergarten QA $$" "$device" "$runtime")"
    xcrun simctl boot "$simulator"
    xcrun simctl bootstatus "$simulator" -b
    xcrun simctl ui "$simulator" content_size "$size"
    destination="platform=iOS Simulator,id=$simulator"
    if ! $did_run_package; then
      (
        cd "$root/ios/NativeApp"
        xcodebuild -list -json > "$work/schemes.json"
        scheme="$(python3 - "$work/schemes.json" <<'PY_SCHEMES'
import json, sys
schemes = [s for item in json.load(open(sys.argv[1])).values() if isinstance(item,dict) for s in item.get("schemes",[])]
match = next((s for s in ("NativeApp-Package", "NativeApp") if s in schemes), None)
if not match: sys.exit("No aggregate package scheme in " + str(schemes))
print(match)
PY_SCHEMES
)"
        xcodebuild -scheme "$scheme" -destination "$destination" -derivedDataPath "$work/unit" \
          -parallel-testing-enabled NO -resultBundlePath "$results/Package.xcresult" test \
          | tee "$results/package-test.log"
      )
      did_run_package=true
    fi
    key="${device##*.}-$size"
    xcodebuild -project "$qa/NativeQA.xcodeproj" -scheme NativeQA -destination "$destination" \
      -derivedDataPath "$work/qa-build" -parallel-testing-enabled NO -resultBundlePath "$results/$key.xcresult" test \
      | tee "$results/$key.log"
    grep -Eq 'testFindCompareConsultAndPreviewFamilyLink.*passed' "$results/$key.log"
    dispose_simulator
  done
done
printf 'Native build, package tests and four QA journeys finished. Inspect the 20 screenshots and VoiceOver order in %s\n' "$results"
