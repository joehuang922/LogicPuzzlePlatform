"""CLI entry point: python -m puzzle_parsers.block_kakuro <image> [-o output.json]"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from puzzle_parsers.block_kakuro.parser import BlockKakuroParser


def _ocr():
    """EasyOCR when installed; without it no block sum is read."""
    try:
        from puzzle_parsers.recognition import EasyOcrBackend

        return EasyOcrBackend()
    except ImportError:
        return None


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Parse a block kakuro puzzle image into JSON"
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

    kakuro_parser = BlockKakuroParser(ocr_backend=_ocr())
    board = kakuro_parser.parse_file(image_path, debug_dir=args.debug)

    output_json = json.dumps(board.model_dump(exclude_none=True), indent=4)

    if args.output:
        output_path = Path(args.output)
        output_path.write_text(output_json + "\n")
        print(f"Output written to: {output_path}", file=sys.stderr)
    else:
        print(output_json)


if __name__ == "__main__":
    main()
