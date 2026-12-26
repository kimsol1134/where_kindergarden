#!/usr/bin/env python3
"""Check the host manifest or an optional built .app. Never print bundle secrets."""
import argparse
from pathlib import Path
import plistlib
import re
import sys


ROOT = Path(__file__).resolve().parents[1]
HOST = ROOT / "ios" / "WhereKindergartenNative"
REASONS = {
    "NSPrivacyAccessedAPICategoryUserDefaults": "CA92.1",
    "NSPrivacyAccessedAPICategorySystemBootTime": "35F9.1",
}
CATEGORIES = {"NSPrivacyCollectedDataType" + item for item in (
    "DeviceID", "CoarseLocation", "ProductInteraction", "SearchHistory", "PerformanceData",
)}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def parse(path):
    with path.open("rb") as stream:
        return plistlib.load(stream)


def validate(manifest):
    require(manifest.get("NSPrivacyTracking") is False, "Unexpected tracking flag")
    require(manifest.get("NSPrivacyTrackingDomains") == [], "Unexpected tracking domain")
    reasons = manifest.get("NSPrivacyAccessedAPITypes", [])
    require(len(reasons) == len(REASONS), "Check all required-reason API declarations")
    found = {row.get("NSPrivacyAccessedAPIType"): row.get("NSPrivacyAccessedAPITypeReasons") for row in reasons}
    require(found == {key: [code] for key, code in REASONS.items()}, "Check API purpose codes")
    collected = manifest.get("NSPrivacyCollectedDataTypes", [])
    require(len(collected) == len(CATEGORIES) and
            {row.get("NSPrivacyCollectedDataType") for row in collected} == CATEGORIES,
            "Check every analytics category")
    for row in collected:
        require(row.get("NSPrivacyCollectedDataTypeLinked") is True and
                row.get("NSPrivacyCollectedDataTypeTracking") is False and
                row.get("NSPrivacyCollectedDataTypePurposes") == ["NSPrivacyCollectedDataTypePurposeAnalytics"],
                "Check linked analytics purposes")


def check(bundle=None):
    manifest = parse(HOST / "Resources/PrivacyInfo.xcprivacy")
    validate(manifest)
    spec = (HOST / "project.yml").read_text(encoding="utf-8")
    project = (HOST / "WhereKindergartenNative.xcodeproj/project.pbxproj").read_text(encoding="utf-8")
    require(re.search(r"path: Resources\s+buildPhase: resources", spec), "Missing XcodeGen resources folder")
    phase = project.split("/* Begin PBXResourcesBuildPhase section */")[-1].split("/* End PBXResourcesBuildPhase section */")[0]
    require("PrivacyInfo.xcprivacy in Resources" in phase and "path = PrivacyInfo.xcprivacy;" in project,
            "Privacy manifest is not included in the checked-in host")
    info = parse(ROOT / "ios/NativeApp/Config/NativeAppInfo.plist")
    require(info.get("NSLocationWhenInUseUsageDescription"), "Location explanation missing")
    require(not info.get("NSLocationAlwaysAndWhenInUseUsageDescription"), "Review background location scope")
    if bundle:
        built = parse(bundle / "PrivacyInfo.xcprivacy")
        validate(built)
        require(built == manifest, "Built privacy manifest differs from source")
        built_info = parse(bundle / "Info.plist")
        require(built_info.get("CFBundleIdentifier") == "com.solkim.kindergarden", "Unexpected target")
        require(built_info.get("NSLocationWhenInUseUsageDescription") == info["NSLocationWhenInUseUsageDescription"],
                "Check bundled location explanation")
        for resource in ("kindergartens", "freshness", "reviews", "vacancy"):
            file = bundle / (resource + ".json")
            require(file.is_file() and file.stat().st_size > 0, "Bundled " + resource + " missing")
    print("Verified iOS host privacy declarations" + (" and built resources" if bundle else " in source"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bundle", type=Path, nargs="?")
    try:
        check(parser.parse_args().bundle)
    except (OSError, ValueError, TypeError, AttributeError, plistlib.InvalidFileException) as error:
        print("iOS privacy check failed: " + (str(error) if type(error) is ValueError else type(error).__name__),
              file=sys.stderr)
        sys.exit(1)
