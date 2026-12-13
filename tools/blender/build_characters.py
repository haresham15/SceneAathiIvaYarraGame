"""Unified Blender 5.3 character pipeline rebuilding Inbaraj, Maya, and Easwaran with full QA."""
import os
import sys

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import build_inbaraj  # noqa: E402
import build_maya_easwaran  # noqa: E402


def main():
    build_inbaraj.build()
    build_maya_easwaran.build_character("maya")
    build_maya_easwaran.build_character("easwaran")


if __name__ == "__main__":
    main()
