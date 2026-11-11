"""Create a Mac handoff ZIP, or collect verified Mac builds into a final submission ZIP.

Run from an extracted handoff: python3 -B github/scripts/package_submission.py --final
Only allowlisted source files and verified release attachments enter the archive.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path, PurePosixPath
from runpy import run_path
import sys
import zipfile

from source_bundle import source_files

REPOSITORY = Path(__file__).resolve().parent.parent
VERSION = run_path(str(REPOSITORY / 'desktop/__init__.py'))['VERSION']
COMPRESSED = {'.zip', '.exe', '.apk', '.dmg', '.gz', '.png', '.jpg', '.webp'}


def digest(path):
    checksum = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            checksum.update(block)
    return checksum.hexdigest()


def inside(folder, name):
    relative = PurePosixPath(name)
    if (relative.is_absolute() or not relative.parts or '\\' in name or ':' in name
            or any(p in {'..', '.'} for p in relative.parts)):
        raise ValueError(f'Unsafe attachment path: {name}')
    path = folder.joinpath(*relative.parts)
    if (not path.is_file() or path.is_symlink()
            or not path.resolve().is_relative_to(folder.resolve())):
        raise ValueError(f'Missing or unsafe attachment: {name}')
    return path


def verified_release(folder, wrapper=None):
    checksums = inside(folder, 'SHA256SUMS.txt')
    files = {'SHA256SUMS.txt': checksums}
    for line in checksums.read_text(encoding='utf-8-sig').splitlines():
        if not line.strip():
            continue
        expected, name = line.split('  ', 1)
        if name in files or len(expected) != 64:
            raise ValueError(f'Invalid or duplicate checksum entry: {name}')
        path = inside(folder, name)
        if digest(path) != expected.lower():
            raise ValueError(f'Release checksum mismatch: {name}')
        files[name] = path
    actual = {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}
    if wrapper and actual - set(files) == {wrapper}:
        # A release ZIP cannot include its own hash. Verify its complete contents
        # against the already verified loose attachments instead.
        bundle = inside(folder, wrapper)
        with zipfile.ZipFile(bundle) as archive:
            names = archive.namelist()
            if len(names) != len(set(names)) or set(names) != set(files):
                raise ValueError('Release wrapper ZIP file list mismatch')
            for name, path in files.items():
                checksum = hashlib.sha256()
                with archive.open(name) as stream:
                    for block in iter(lambda: stream.read(1024 * 1024), b''):
                        checksum.update(block)
                if checksum.hexdigest() != digest(path):
                    raise ValueError(f'Release wrapper ZIP checksum mismatch: {name}')
        files[wrapper] = bundle
    if actual != set(files):
        raise ValueError(f'Unlisted release files in {folder}: {sorted(actual - set(files))}')
    return files


def mac_attachments(folder, source_hashes):
    record = json.loads(inside(folder, 'build-manifest.json').read_text(encoding='utf-8'))
    arch = record['architecture']
    if record['version'] != VERSION or arch not in {'arm64', 'x86_64'}:
        raise ValueError('Mac build has the wrong version or architecture')
    checks = record.get('frozen_self_test')
    if not checks or not all(isinstance(v, dict) and v.get('ok') is True for v in checks.values()):
        raise ValueError(f'Mac frozen self-test did not pass: {arch}')
    ui_path = inside(folder, 'ui-report.json')
    ui = json.loads(ui_path.read_text(encoding='utf-8'))
    if ui.get('ok') is not True:
        raise ValueError(f'Mac native UI startup did not pass: {arch}')
    dmg_name = f'Mystery-{VERSION}-macos-{arch}.dmg'
    if record.get('filename') != dmg_name:
        raise ValueError('Mac manifest filename does not match its architecture')
    dmg = inside(folder, dmg_name)
    # Stapling a notarization ticket changes the DMG, so hash the final file now.
    record.update(bytes=dmg.stat().st_size, sha256=digest(dmg), ui_startup_verified=True)
    source = inside(folder, f'sources/Mystery-{VERSION}-source.zip')
    with zipfile.ZipFile(source) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or set(names) != set(source_hashes):
            raise ValueError('Mac corresponding source file list differs from this repository')
        for name in names:
            if hashlib.sha256(archive.read(name)).hexdigest() != source_hashes[name]:
                raise ValueError(f'Mac corresponding source differs: {name}')
    names = [dmg_name, 'requirements-macos-resolved.txt', 'ui-report.json',
             f'Mystery-{VERSION}-macos-{arch}-licenses.zip',
             f'sources/Mystery-{VERSION}-source.zip',
             'sources/pyswisseph-2.10.3.2.tar.gz', 'sources/source-manifest.json']
    files = {name: inside(folder, name) for name in names}
    upstream = json.loads(files['sources/source-manifest.json'].read_text(encoding='utf-8'))
    swiss_hash = digest(files['sources/pyswisseph-2.10.3.2.tar.gz'])
    if swiss_hash != upstream['pyswisseph']['sha256'] or swiss_hash != 'c54c305e83dbd5d2b71e58d8a69d8ee41de24c4d3328ce09e2af860a3537624d':
        raise ValueError('Mac Swiss Ephemeris corresponding source checksum mismatch')
    return arch, record, files


def write_archive(output, prefix, files, generated, report):
    """Write only explicit inputs; verify every archived byte against its manifest."""
    if set(files) & set(generated):
        raise ValueError('Duplicate generated attachment')
    metadata = {name: {'bytes': p.stat().st_size, 'sha256': digest(p)} for name, p in files.items()}
    metadata.update({name: {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
                     for name, data in generated.items()})
    report = dict(report, files=dict(sorted(metadata.items())))
    manifest = (json.dumps(report, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    generated = dict(generated, **{'DELIVERY_MANIFEST.json': manifest})
    sums = {name: item['sha256'] for name, item in metadata.items()}
    sums['DELIVERY_MANIFEST.json'] = hashlib.sha256(manifest).hexdigest()
    generated['SHA256SUMS.txt'] = ''.join(f'{value}  {name}\n' for name, value in sorted(sums.items())).encode('utf-8')
    output = output.resolve()
    sidecar = output.with_suffix(output.suffix + '.sha256')
    if output.exists() or sidecar.exists():
        raise FileExistsError(f'Choose a new output name; refusing to overwrite {output}')
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open('xb') as target:
        with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
            for name in sorted(set(files) | set(generated)):
                info = zipfile.ZipInfo(f'{prefix}/{name}', datetime.now().timetuple()[:6])
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                info.compress_type = zipfile.ZIP_STORED if Path(name).suffix.lower() in COMPRESSED else zipfile.ZIP_DEFLATED
                if name in generated:
                    archive.writestr(info, generated[name])
                else:
                    with files[name].open('rb') as source, archive.open(info, 'w') as dest:
                        for block in iter(lambda: source.read(1024 * 1024), b''):
                            dest.write(block)
    with zipfile.ZipFile(output) as archive:
        expected_names = {f'{prefix}/{name}' for name in set(files) | set(generated)}
        if set(archive.namelist()) != expected_names or len(archive.namelist()) != len(expected_names):
            raise ValueError('ZIP entry list mismatch')
        for name, expected in sums.items():
            checksum = hashlib.sha256()
            with archive.open(f'{prefix}/{name}') as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b''):
                    checksum.update(block)
            if checksum.hexdigest() != expected:
                raise ValueError(f'ZIP verification failed: {name}')
        if archive.read(f'{prefix}/SHA256SUMS.txt') != generated['SHA256SUMS.txt']:
            raise ValueError('ZIP checksum file mismatch')
    sidecar.write_text(f'{digest(output)}  {output.name}\n', encoding='utf-8')
    return len(expected_names)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=REPOSITORY.parent,
                        help='Extracted delivery root containing github/ and release/')
    parser.add_argument('--final', action='store_true', help='Require native Mac builds and assemble final submission')
    parser.add_argument('--macos-dir', type=Path, action='append', help='Repeat for arm64 and x86_64; default: auto-detect output/macos')
    parser.add_argument('--output', type=Path, help='New ZIP filename (existing files are never overwritten)')
    args = parser.parse_args()
    root = args.root.resolve()
    repository = root / 'github'
    if run_path(str(repository / 'desktop/__init__.py'))['VERSION'] != VERSION:
        raise ValueError('Delivery repository version mismatch')
    sources = {p.relative_to(repository).as_posix(): p for p in source_files(repository)}
    source_hashes = {name: digest(p) for name, p in sources.items()}
    files = {f'github/{name}': path for name, path in sources.items()}
    for platform, version in [('windows', VERSION), ('android', '1.0.0')]:
        relative = f'release/{platform}/{version}'
        wrapper = f'Mystery-Android-{version}.zip' if platform == 'android' else None
        files.update({f'{relative}/{name}': p for name, p in verified_release(root / relative, wrapper).items()})
    generated = {}
    mac_records = []
    if args.macos_dir and not args.final:
        parser.error('--macos-dir requires --final')
    if args.final:
        folders = args.macos_dir or [p for arch in ('arm64', 'x86_64')
                                    if (p := repository / 'output/macos' / arch).is_dir()]
        if not folders:
            raise ValueError('No macOS builds. Build and run the native UI check on a Mac first; see MAC_HANDOFF.md.')
        seen = set()
        for folder in folders:
            arch, record, attachments = mac_attachments(folder.resolve(), source_hashes)
            if arch in seen:
                raise ValueError(f'Duplicate Mac architecture: {arch}')
            seen.add(arch)
            relative = f'release/macos/{VERSION}/{arch}'
            files.update({f'{relative}/{name}': p for name, p in attachments.items()})
            generated[f'{relative}/build-manifest.json'] = (json.dumps(record, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
            mac_records.append(record)
    for name in ('MAC_HANDOFF.md', 'README.md', '先读交接说明.md'):
        files[name] = inside(root, name)
    with zipfile.ZipFile(root / f'release/windows/{VERSION}/Mystery-{VERSION}-source.zip') as old:
        old_hashes = {name: hashlib.sha256(old.read(name)).hexdigest() for name in old.namelist()}
    changed = sorted(name for name in set(old_hashes) | set(source_hashes)
                     if old_hashes.get(name) != source_hashes.get(name))
    report = {'version': VERSION, 'kind': 'final-submission' if args.final else 'mac-handoff',
              'created_at_utc': datetime.now(timezone.utc).isoformat(),
              'source_file_count': len(sources), 'windows_version': VERSION, 'android_version': '1.0.0',
              'macos': mac_records or 'Pending native build and validation on a Mac.',
              'changes_from_windows_corresponding_source': changed,
              'excluded': ['.local/', '.cache/', '.venv/', '.git/', 'signing keys', 'personal data'],
              'publication': 'Prepared locally; nothing uploaded or published.'}
    status = [f'# Mystery {VERSION} ' + ('最终提交包' if args.final else 'Mac 构建交接包'), '',
              '- Windows：12.0，保留原始安装包、便携版和验证记录。',
              '- Android：1.0.0，保留原始 APK 和发布附件，真机状态见其发布清单。']
    if mac_records:
        for record in mac_records:
            status.append(f"- macOS {record['architecture']}：冻结算法和原生 UI 初始化检查通过；"
                          f"签名 {record.get('signing', '未记录')}，"
                          f"公证 {record.get('notarized', False)}，"
                          f"完整 UI 验收声明 {record.get('ui_verified', False)}。")
    else:
        status.append('- macOS：尚待在 Mac 原生构建和验收，详见 MAC_HANDOFF.md。')
    status += ['', '`github/` 是代码提交内容，`release/` 是按平台分类的发行附件。',
               '原生 UI 初始化检查不代替手动交互验收；实际状态与逐文件哈希见 DELIVERY_MANIFEST.json。',
               '此包仅在本地整理，未执行远程上传。', '']
    generated['SUBMISSION_STATUS.md'] = '\n'.join(status).encode('utf-8')
    prefix = f'Mystery-{VERSION}-' + ('Final-Submission' if args.final else 'Mac-Handoff')
    output = args.output or root / f'{prefix}.zip'
    count = write_archive(output, prefix, files, generated, report)
    print(json.dumps({'zip': str(output.resolve()), 'bytes': output.stat().st_size,
                      'verified_files': count, 'mac_architectures': [r['architecture'] for r in mac_records],
                      'sha256': digest(output)}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, FileNotFoundError, FileExistsError, KeyError, zipfile.BadZipFile) as error:
        sys.exit(f'Packaging stopped: {error}')
