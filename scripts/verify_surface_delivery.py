"""Verify the borderless presentation in the actual release assets."""
from pathlib import Path
import hashlib
import json
import subprocess
import sys
import zipfile
from PyInstaller.archive.readers import CArchiveReader

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
sys.path.insert(0,str(ROOT/'Android/tools'))
from desktop import VERSION
from release_config import APK as apk, CONFIG, VALIDATION_DIR
from package_mobile import overrides
from build_native import native_assets
from dex_linkage import validate_hierarchy

OUT=ROOT/'docs/validation/surfaces-2026-10-26'
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
read=lambda path:json.loads(path.read_text(encoding='utf-8'))
build=read(ROOT/'output/release/build-manifest.json')
exe=ROOT/'output/release'/build['filename']
assert build['version']==VERSION=='0.11.4' and sha(exe)==build['sha256']
archive=CArchiveReader(str(exe));count=0
for path in (ROOT/'desktop/web').rglob('*'):
    if path.is_file():
        assert archive.extract(str(path.relative_to(ROOT)))==path.read_bytes(),str(path)
        count+=1
android=read(VALIDATION_DIR/'release-report.json')
assert sha(apk)==android['sha256']
with zipfile.ZipFile(apk) as final:
    for name,content in {**overrides(),**native_assets()}.items():assert final.read(name)==content,name
    entry=final.read('assets/app/index.html')
    assert entry==final.read('assets/app/mobile/index.html')
    assert b'/surfaces.css' in entry
    hierarchy=validate_hierarchy([final.read('classes.dex'),final.read('classes2.dex')])
    preserved=android['protected_runtime_and_native_files']

tools=ROOT/'.cache/android-signing-tools'
java=next((tools/'jre').glob('*/bin/java.exe'))
sdk=tools/'build-tools/android-15'
def execute(*args):return subprocess.check_output(list(map(str,args)),encoding='utf-8')
signature=execute(java,'-jar',sdk/'lib/apksigner.jar','verify','--verbose','--print-certs',apk)
certificate='bb03d5248b297a679d4f974192bc4768af3ba8ff89651740a29707c6ecef7bb3'
assert certificate in signature and certificate==CONFIG['signer_sha256']
execute(sdk/'zipalign.exe','-c','-P','16','4',apk)
assert f"versionCode='{CONFIG['versionCode']}'" in execute(sdk/'aapt.exe','dump','badging',apk)
layout=read(OUT/'report.json');ui=read(OUT/'ui-regression/report.json')
assert layout['ok'] and ui['ok'] and not layout['errors'] and not ui['errors']
assert ui['desktopVersion']==VERSION
installer=read(ROOT/'output/release/installer-manifest.json')
assert installer['version']==VERSION and installer['installed_exe_sha256']==sha(exe)
assert sha(ROOT/'output/release'/installer['filename'])==installer['sha256']
report={'ok':True,'desktop_version':VERSION,'exe_sha256':sha(exe),'desktop_web_assets_match':count,
        'apk':str(apk.relative_to(ROOT)),'apk_sha256':sha(apk),'apk_version_code':CONFIG['versionCode'],
        'signer_matches_pinned_certificate':True,'apk_overrides_match':True,'root_entry_matches_mobile':True,
        'preserved_runtime_and_art':preserved,'dex_hierarchy':hierarchy,
        'surface_checks':len(layout['checks']),'ui_regression_checks':len(ui['checks']),
        'screenshots':len(layout['screens']),'installer':installer,
        'windows_native_ui_tested':False,'installer_lifecycle_tested':False,
        'android_device_tested':False,'macos_tested':False,
        'limits':'UI served by the actual EXE and signed APK preview; prior native WebView and registry limitations remain. No device/system UI validation.'}
for path in [OUT/'delivery.json',ROOT/'output/release/validation-surfaces.json']:
    path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:report[k] for k in ['ok','desktop_version','desktop_web_assets_match','apk_version_code','surface_checks','ui_regression_checks']},indent=2))
