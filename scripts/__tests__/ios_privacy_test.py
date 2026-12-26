"""python3 -B scripts/__tests__/ios_privacy_test.py"""
import copy
from pathlib import Path
import plistlib
import runpy
import tempfile
import unittest


module = runpy.run_path(str(Path(__file__).resolve().parents[1] / "check-ios-privacy.py"))
manifest = module["parse"](module["HOST"] / "Resources/PrivacyInfo.xcprivacy")


class PrivacyManifestTests(unittest.TestCase):
    def test_project_and_host_resource_declarations(self):
        module["check"]()

    def test_missing_required_reason_or_linked_category(self):
        for key in ["NSPrivacyCollectedDataTypes", "NSPrivacyAccessedAPITypes"]:
            invalid = copy.deepcopy(manifest)
            invalid[key].pop()
            with self.assertRaises(ValueError):
                module["validate"](invalid)

    def test_unreviewed_tracking_change(self):
        invalid = copy.deepcopy(manifest)
        invalid["NSPrivacyTracking"] = True
        with self.assertRaises(ValueError):
            module["validate"](invalid)
        invalid = copy.deepcopy(manifest)
        invalid["NSPrivacyCollectedDataTypes"][0]["NSPrivacyCollectedDataTypeLinked"] = False
        with self.assertRaises(ValueError):
            module["validate"](invalid)

    def test_missing_bundle_resource_or_wrong_target(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            info = module["parse"](module["ROOT"] / "ios/NativeApp/Config/NativeAppInfo.plist")
            info["CFBundleIdentifier"] = "com.solkim.kindergarden"
            (path / "Info.plist").write_bytes(plistlib.dumps(info))
            (path / "PrivacyInfo.xcprivacy").write_bytes(plistlib.dumps(manifest, fmt=plistlib.FMT_BINARY))
            with self.assertRaises(ValueError):
                module["check"](path)
            for name in ("kindergartens", "freshness", "reviews", "vacancy"):
                (path / (name + ".json")).write_text("{}", encoding="utf-8")
            module["check"](path)
            info["CFBundleIdentifier"] = "test.unexpected"
            (path / "Info.plist").write_bytes(plistlib.dumps(info))
            with self.assertRaises(ValueError):
                module["check"](path)


if __name__ == "__main__":
    unittest.main()
