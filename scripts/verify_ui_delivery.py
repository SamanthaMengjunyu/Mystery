"""Bind the UI review to the actual EXE/APK, without claiming native UI success."""
from pathlib import Path
import hashlib
import json
import sys
import zipfile

from PyInstaller.archive.readers import CArchiveReader

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'Android/tools'))
from desktop import VERSION
from release_config import APK as apk, CONFIG, VALIDATION_DIR
from package_mobile import overrides


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


build = read('output/release/build-manifest.json')
exe = ROOT / 'output/release' / build['filename']
assert build['version'] == VERSION and sha(exe) == build['sha256']
installer = read('output/release/installer-manifest.json')
assert installer['version'] == VERSION and installer['installed_exe_sha256'] == sha(exe)
assert sha(ROOT / 'output/release' / installer['filename']) == installer['sha256']
archive = CArchiveReader(str(exe))
web = ROOT / 'desktop/web'
assets = []
for source in web.rglob('*'):
    if not source.is_file():
        continue
    key = str(source.relative_to(ROOT))
    assert archive.extract(key) == source.read_bytes(), key
    assets.append(source.relative_to(web).as_posix())

android = json.loads((VALIDATION_DIR/'release-report.json').read_text(encoding='utf-8'))
assert sha(apk) == android['sha256'] and android['versionCode'] == CONFIG['versionCode']
with zipfile.ZipFile(apk) as signed:
    for name, content in overrides().items():
        assert signed.read(name) == content, name

ui = read('docs/validation/ui-ux-2026-10-26/report.json')
mobile = read('docs/validation/ui-ux-2026-10-26/mobile-regression/report.json')
exports = json.loads((VALIDATION_DIR/'exports/export-report.json').read_text(encoding='utf-8'))
algorithms = read('.cache/ui-ux-audit/verified-exe-selftest.json')
assert ui['ok'] and ui['desktopVersion'] == VERSION and not ui['errors']
assert not mobile['errors'] and not exports['errors']
assert len(algorithms) == 14 and all(item['ok'] for item in algorithms.values())
for theme in ui['mobileContrast'].values():
    assert all(ratio >= 4.5 for ratio in theme.values())
python_log = (ROOT / '.cache/ui-ux-audit/python-tests.log').read_text(errors='replace')
native_log = (ROOT / '.cache/ui-ux-audit/android-tests.log').read_text(errors='replace')
assert 'Ran 134 tests' in python_log and '\nOK' in python_log
assert 'Ran 16 tests' in native_log and '\nOK' in native_log

report = {
    'version': VERSION, 'ok': True,
    'exe': str(exe.relative_to(ROOT)), 'exe_sha256': sha(exe),
    'apk': str(apk.relative_to(ROOT)), 'apk_sha256': sha(apk),
    'apk_version_code': CONFIG['versionCode'], 'apk_signer_matches_pinned_certificate': android['signer_matches_pinned_certificate'],
    'all_desktop_web_assets_match_sources': True, 'desktop_web_asset_count': len(assets),
    'all_mobile_overrides_match_sources': True,
    'frozen_backend_checks': len(algorithms), 'python_tests': 134, 'android_tests': 16,
    'browser_ui_checks': len(ui['checks']), 'mobile_flow_checks': len(mobile['checks']),
    'export_checks': len(exports['checks']), 'mobile_contrast': ui['mobileContrast'],
    'windows_native_webview': read('.cache/ui-ux-audit/final-native-ui.json'),
    'windows_previous_version_control': read('.cache/ui-ux-audit/previous-exe-ui.json'),
    'windows_ui_method': 'Chromium connected to the actual frozen EXE HTTP server',
    'windows_installer': installer,
    'windows_installer_lifecycle_verified': False,
    'windows_installer_test_error': 'RegCreateKeyEx error 5 (access denied); isolated installation rolled back',
    'android_device_tested': False, 'macos_tested': False,
    'limits': 'Native WebView startup failed in this environment for both current and previous versions; Android system UI and sensors are not device-tested.',
}
for destination in ['docs/validation/ui-ux-2026-10-26/delivery.json', 'output/release/validation-ui-ux.json']:
    (ROOT / destination).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({key: report[key] for key in ['ok', 'version', 'desktop_web_asset_count', 'browser_ui_checks', 'mobile_flow_checks', 'export_checks']}, indent=2))
