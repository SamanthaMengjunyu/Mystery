"""macOS release notices must never collect code as a license document."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_macos import is_license_document
sys.path.pop(0)


class MacLicenseCollectionTest(unittest.TestCase):
    def test_license_documents_are_collected(self):
        for name in ('LICENSE', 'LICENSE.txt', 'LICENSE.APACHE', 'LICENSE.BSD',
                     'LICENSE_APACHE', 'COPYING.LESSER', 'NOTICE.md', 'copyright'):
            with self.subTest(name=name):
                self.assertTrue(is_license_document(Path(name)))

    def test_binaries_and_debug_data_are_not_license_documents(self):
        for name in ('copying.cpython-312-darwin.so', 'copying.cpython-312-darwin.so.yml',
                     'copying.py', 'license.dll', 'notice.exe', 'test_license.py',
                     'copying.cpython-312-darwin.so.dSYM'):
            with self.subTest(name=name):
                self.assertFalse(is_license_document(Path(name)))


if __name__ == '__main__':
    unittest.main()
