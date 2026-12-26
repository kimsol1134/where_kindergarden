#!/usr/bin/env bash
# Exercise the shipping model/search code on Swift 6 hosts without fetching iOS SDKs.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d "${TMPDIR:-/tmp}/where-kindergarten-domain.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/Sources" "$work/Tests"
for target in Sources/Models Sources/Domain Tests/DomainTests; do
  cp -R "$root/ios/NativeApp/$target" "$work/$target"
done
cat >"$work/Package.swift" <<'SWIFT'
// swift-tools-version: 5.10
import PackageDescription
let package = Package(name: "DomainChecks", platforms: [.macOS(.v14)], targets: [
    .target(name: "Models"),
    .target(name: "Domain", dependencies: ["Models"]),
    .testTarget(name: "DomainTests", dependencies: ["Models", "Domain"])
])
SWIFT
export SCHOOL_REGRESSION_ROOT="$root"
swift test --package-path "$work" -c release "$@"
