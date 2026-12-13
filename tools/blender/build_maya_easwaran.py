"""Build the two unlockable characters using the shared animation/export pipeline."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_inbaraj import build as build_character


if __name__ == "__main__":
    build_character("maya")
    build_character("easwaran")