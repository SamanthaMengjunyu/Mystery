"""Delivery checks must reject damaged attachments and unfinished Mac builds."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import package_submission as package
sys.path.pop(0)


class SubmissionPackageTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def release(self):
        attachment = self.root / 'example.apk'
        attachment.write_bytes(b'original release')
        (self.root / 'SHA256SUMS.txt').write_text(
            f'{package.digest(attachment)}  example.apk\n', encoding='utf-8')
        return attachment

    def mac(self):
        record = {'version': package.VERSION, 'architecture': 'arm64',
                  'frozen_self_test': {'algorithm': {'ok': True}},
                  'filename': f'Mystery-{package.VERSION}-macos-arm64.dmg'}
        (self.root / 'build-manifest.json').write_text(json.dumps(record), encoding='utf-8')
        return record

    def test_release_all_files_are_verified(self):
        self.release()
        self.assertEqual(set(package.verified_release(self.root)), {'example.apk', 'SHA256SUMS.txt'})

    def test_damaged_release_is_rejected(self):
        attachment = self.release()
        attachment.write_bytes(b'damaged')
        with self.assertRaisesRegex(ValueError, 'checksum mismatch'):
            package.verified_release(self.root)

    def test_unlisted_file_cannot_enter_release(self):
        self.release()
        (self.root / 'private-data.txt').write_text('must not be included')
        with self.assertRaisesRegex(ValueError, 'Unlisted release files'):
            package.verified_release(self.root)

    def test_attachment_paths_cannot_escape(self):
        for name in ('../outside', '/absolute', 'C:/absolute', '..\\outside'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                package.inside(self.root, name)

    def test_release_wrapper_is_verified_against_loose_attachments(self):
        self.release()
        wrapper = self.root / 'release.zip'
        with zipfile.ZipFile(wrapper, 'w') as archive:
            for name in ('example.apk', 'SHA256SUMS.txt'):
                archive.write(self.root / name, name)
        self.assertEqual(len(package.verified_release(self.root, wrapper.name)), 3)
        with zipfile.ZipFile(wrapper, 'w') as archive:
            archive.writestr('example.apk', b'tampered wrapper')
            archive.write(self.root / 'SHA256SUMS.txt', 'SHA256SUMS.txt')
        with self.assertRaisesRegex(ValueError, 'wrapper ZIP checksum mismatch'):
            package.verified_release(self.root, wrapper.name)

    def test_mac_needs_successful_frozen_test(self):
        record = self.mac()
        record['frozen_self_test']['algorithm']['ok'] = False
        (self.root / 'build-manifest.json').write_text(json.dumps(record), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'frozen self-test'):
            package.mac_attachments(self.root, {})

    def test_mac_needs_native_ui_report(self):
        self.mac()
        with self.assertRaisesRegex(ValueError, 'ui-report.json'):
            package.mac_attachments(self.root, {})
        (self.root / 'ui-report.json').write_text('{"ok": false}', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'native UI startup'):
            package.mac_attachments(self.root, {})

    def test_mac_corresponding_source_cannot_be_stale(self):
        self.mac()
        (self.root / 'ui-report.json').write_text('{"ok": true}', encoding='utf-8')
        (self.root / f'Mystery-{package.VERSION}-macos-arm64.dmg').write_bytes(b'test fixture only')
        (self.root / 'sources').mkdir()
        with zipfile.ZipFile(self.root / f'sources/Mystery-{package.VERSION}-source.zip', 'w') as archive:
            archive.writestr('module.py', b'old source')
        with self.assertRaisesRegex(ValueError, 'corresponding source differs'):
            package.mac_attachments(self.root, {'module.py': hashlib.sha256(b'new source').hexdigest()})

    def test_zip_roundtrip_includes_all_checksums_and_no_unlisted_files(self):
        source = self.root / 'source.txt'
        source.write_text('中文 example', encoding='utf-8')
        (self.root / 'private-data.txt').write_text('excluded')
        out = self.root / 'delivery.zip'
        count = package.write_archive(out, 'Delivery', {'github/source.txt': source},
                                      {'README.md': b'instructions'}, {'kind': 'test-fixture'})
        self.assertEqual(count, 4)
        with zipfile.ZipFile(out) as archive:
            self.assertIsNone(archive.testzip())
            sums = archive.read('Delivery/SHA256SUMS.txt').decode('utf-8')
            for line in sums.splitlines():
                checksum, name = line.split('  ', 1)
                self.assertEqual(hashlib.sha256(archive.read('Delivery/' + name)).hexdigest(), checksum)
            self.assertFalse(any('private' in n for n in archive.namelist()))
        self.assertEqual(out.with_suffix('.zip.sha256').read_text().split()[0], package.digest(out))
        with self.assertRaises(FileExistsError):
            package.write_archive(out, 'Delivery', {}, {}, {})


if __name__ == '__main__':
    unittest.main()
