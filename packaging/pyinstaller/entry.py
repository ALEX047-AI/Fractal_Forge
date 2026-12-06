"""PyInstaller entry point for the packaged server (see fractalforge-server.spec)."""

import multiprocessing
import sys

from backend.server import main

if __name__ == "__main__":
    multiprocessing.freeze_support()  # harmless when unused; required if a library spawns workers
    sys.exit(main())
