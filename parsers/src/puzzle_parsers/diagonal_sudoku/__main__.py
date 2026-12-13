"""CLI entry point: python -m puzzle_parsers.diagonal_sudoku <image> [-o output.json]"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from puzzle_parsers.diagonal_sudoku.parser import DiagonalSudokuParser


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Parse a diagonal sudoku puzzle image into JSON"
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
    parser.add_argument(
        "--ocr",
        choices=["gemini", "easyocr", "none"],
        default="easyocr",
        help="OCR backend for number recognition (default: easyocr)",
    )
    args = parser.parse_args()

    image_path = Path(args.image)
    if not image_path.exists():
        print(f"Error: Image file not found: {image_path}", file=sys.stderr)
        sys.exit(1)

    ocr_backend = None
    if args.ocr == "gemini":
        from puzzle_parsers.recognition import GeminiOcrBackend
        ocr_backend = GeminiOcrBackend()
    elif args.ocr == "easyocr":
        from puzzle_parsers.recognition import EasyOcrBackend
        ocr_backend = EasyOcrBackend()

    diagonal_sudoku_parser = DiagonalSudokuParser(ocr_backend=ocr_backend)
    board = diagonal_sudoku_parser.parse_file(image_path, debug_dir=args.debug)

    output_json = json.dumps(board.model_dump(), indent=4)

    if args.output:
        output_path = Path(args.output)
        output_path.write_text(output_json + "\n")
        print(f"Output written to: {output_path}", file=sys.stderr)
    else:
        print(output_json)


if __name__ == "__main__":
    main()
