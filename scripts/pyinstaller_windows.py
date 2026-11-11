"""Build worker; the driver finalizes PE checksums after this process releases its files."""
import os
from pathlib import Path
import struct
import sys
import time

# Keep isolated collection workers on the same project import path as python -m.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pefile
from PyInstaller.__main__ import run
from PyInstaller.utils.win32 import winutils


def update_checksum(exe_path):
    # PyInstaller normally rewrites the entire EXE with open('wb'). A mapped
    # executable can reject truncation even while allowing this header update.
    checksum = winutils.compute_exe_pe_checksum(str(exe_path))
    with pefile.PE(str(exe_path), fast_load=True) as pe:
        offset = pe.OPTIONAL_HEADER.get_field_absolute_offset("CheckSum")
    path = Path(exe_path)
    if not 0 <= offset <= path.stat().st_size - 4:
        raise RuntimeError("Invalid PE checksum offset")
    with path.open("r+b") as stream:
        stream.seek(offset)
        stream.write(struct.pack("<I", checksum))
        stream.flush()
        os.fsync(stream.fileno())
    with pefile.PE(str(path), fast_load=True) as pe:
        if pe.OPTIONAL_HEADER.CheckSum != winutils.compute_exe_pe_checksum(str(path)):
            raise RuntimeError("PE checksum verification failed")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--checksum":
        for attempt in range(60):
            try:
                update_checksum(sys.argv[2])
                break
            except PermissionError:
                if attempt == 59:
                    raise
                time.sleep(1)
    else:
        # The driver must run --checksum after this worker exits, before it
        # copies the versioned EXE or writes its release manifest.
        winutils.update_exe_pe_checksum = lambda path: None
        run()
