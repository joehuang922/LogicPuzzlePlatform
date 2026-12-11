"""CLI entry point: python -m puzzle_parsers.staring_arrows_2 <image> [-o output.json]"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from puzzle_parsers.staring_arrows_2.parser import StaringArrows2Parser


def _ocr():
    """EasyOCR when installed; without it every number reads as a plain black cell."""
    try:
        from puzzle_parsers.recognition import EasyOcrBackend

        return EasyOcrBackend()
    except ImportError:
        return None


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Parse a staring arrows 2 puzzle image into JSON"
    )
    parser.add_argument("image", help="Path to the puzzle image file")
    parser.add_argument(
        "-o",
        "--output",
        help="Output JSON file path (default: stdout)",
        default=None,
    )
    parser.add_argument(
        "--debug",
        help="Directory to save intermediate debug images",
        default=None,
    )
    args = parser.parse_args()

    image_path = Path(args.image)
    if not image_path.exists():
        print(f"Error: Image file not found: {image_path}", file=sys.stderr)
        sys.exit(1)

    board = StaringArrows2Parser(ocr_backend=_ocr()).parse_file(image_path, debug_dir=args.debug)

    output_json = json.dumps(board.model_dump(), indent=4)

    if args.output:
        output_path = Path(args.output)
        output_path.write_text(output_json + "\n")
        print(f"Output written to: {output_path}", file=sys.stderr)
    else:
        print(output_json)


if __name__ == "__main__":
    main()
