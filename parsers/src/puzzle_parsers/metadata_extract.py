"""Best-effort title / author / difficulty extraction from the page around a board.

Magazine and book scans print a small header next to each board: an ordinal
("4", "QUESTION 30"), sometimes a short title ("ふわふわゆらり"), and often the
setter's name after a 作 marker ("作●セダム"). Locating that header with CV is
brittle — it sits above, left of, or right of the board depending on the
publication — so we hand a vision LLM a crop of the page around the board, with
the board outlined in red, and ask it to transcribe the header.

Difficulty comes in three forms, all mapped onto the platform's five levels
(1 very easy .. 5 super hard) here rather than by the model:
- Nikoli's face icon (smiling / serious / worried / agonized = easy .. super
  hard), read against a reference chart of the four faces
  (``assets/difficulty_faces.png``, built by ``tools.build_face_strip``) sent
  after the crop: described in words alone, the stern serious face read as the
  agonized one. The crop goes first: behind the chart, the model miscounted a
  page's difficulty stars;
- a k-of-n scale (stars, "Lv.7/10"), see :func:`scale_difficulty`. When the
  page shows the level but not the maximum (filled stars only), the caller's
  ``fallback_scale`` (the collection's or publisher's difficulty scale) stands
  in for it; a maximum read off the page always wins;
- a printed word ("Easy", "上級"), which the model classifies itself.
Anything else is left unset, so the client keeps its default difficulty.

The crop is generous on every side (headers live up to a board-height away, e.g.
a nonogram's "QUESTION 30" above its clue area) and the red outline is what
disambiguates when neighbouring puzzles' headers fall inside the crop.

Everything here is best effort: any failure yields empty metadata and must never
fail the parse. The result only pre-fills the editable title/author fields in
the Admin authoring flow, so a human always confirms it.
"""
from __future__ import annotations

import os
import unicodedata
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.grid_utils import find_quadrilateral_border, ink_intensity
from puzzle_parsers.recognition import CellRecognizer

# Context kept around the board's bounding box on each side, as a fraction of
# the box's longer side.
CONTEXT_MARGIN = 0.6

# Long-side cap for the crop sent to the model. Large enough that a small
# "作●みのり" stays legible, small enough to keep image tokens bounded.
MAX_CROP_SIDE = 2048

# The four Nikoli difficulty faces, labelled 1-4, sent ahead of every crop.
FACE_CHART_PATH = Path(__file__).with_name("assets") / "difficulty_faces.png"

MAX_TITLE_LEN = 60
MAX_AUTHOR_LEN = 40

_CHART_NOTE = """\
The SECOND image is a reference chart of four difficulty faces, labelled 1 to 4 \
underneath. It is not part of the page; use it only to read a difficulty face.

"""

_BOXED_INTRO = """\
The FIRST image is part of a puzzle magazine or book page. The puzzle outlined with \
a thick RED box is the target. Find the header printed next to the target \
puzzle (above it, to its left, or to its right; the box may be slightly off and \
include the header) and transcribe it.

"""

_HEADER_INTRO = """\
The FIRST image is a scan of the header of one puzzle from a puzzle magazine or \
book page: the puzzle itself is too big to fit and was scanned separately, so \
the image may show only the header, perhaps with an edge of the puzzle's grid \
or clues. Transcribe the header.

"""

_FIELDS = """\
Return JSON only, with exactly these keys:
{"number": string or null, "title_text": string or null, "author": string or null,
 "difficulty_face": integer or null, "difficulty_level": integer or null,
 "difficulty_scale": integer or null, "difficulty_word": string or null}

- "number": the puzzle's ordinal / question number, digits only \
(e.g. "4" for a black box with 4, "30" for "QUESTION 30").
- "title_text": a short title printed as the puzzle's name, if any \
(e.g. "ふわふわゆらり"). Not the number, not the puzzle genre name.
- "author": the puzzle setter's name. It usually follows a 作 marker \
("作●セダム" -> "セダム", "作●四代目久方七" -> "四代目久方七", "作・…", \
"作者 …"), 出題 ("●出題／和合智樹" -> "和合智樹") or "by …". Leave out the \
marker itself.

The target puzzle's difficulty, if printed in its header, takes one of three \
forms. Fill only the fields of the form you see; the rest are null.
- A small face icon with a "?" below it: "difficulty_face" is the label of the \
face in the reference chart it matches. Compare the eyes, brows and mouth:
  1: dot eyes, a smiling mouth.
  2: dot eyes under brows slanting down to the middle, like an angry frown, \
and a wavy closed mouth. It looks stern, but it is the second level, not the \
hardest.
  3: dot eyes under brows slanting up to the middle, a sad down-turned mouth, \
often a sweat or tear drop.
  4: no dots for eyes: they are squeezed shut, drawn as crossed or ><-shaped \
strokes, and the mouth is wide open, drawn as an outlined hole.
  Tell 2 from 4 by the eyes: dot eyes are never 4.
- A level on a scale, such as filled stars (★★☆☆☆), "Lv.7/10" or "難易度 3/5": \
"difficulty_level" is the level (number of filled marks), "difficulty_scale" \
the scale's size (filled plus empty marks, or the printed maximum). Leave \
"difficulty_scale" null if the maximum is not shown.
- A word such as "Easy", "Normal", "Hard", "初級", "中級", "上級", "やさしい", \
"むずかしい": "difficulty_word" is one of "very_easy", "easy", "normal", "hard", \
"very_hard" (e.g. "Medium" -> "normal", "Expert" -> "very_hard").

The page is Japanese: kanji, hiragana and katakana, sometimes mixed with Latin \
letters and digits (a pen name may be partly or wholly romaji). The header may be \
printed vertically (top to bottom) in the margin beside the board, e.g. a black \
box with the number, a difficulty face, then "作●<name>" running down the side.

"""

_COMMON_RULES = """\
Rules:
- Transcribe exactly as printed. Do not translate or romanize.
- Use null when a field is not printed. Never guess. Missing author is normal.
"""

_BOXED_RULES = """\
- Only use the header belonging to the RED-boxed puzzle. Neighbouring puzzles' \
headers (another number, another 作 line) are not it; a header just below the \
red box usually belongs to the next puzzle.
"""

_HEADER_RULES = """\
- If headers of more than one puzzle show, use the most complete one, the one \
the scan is centred on.
"""

_EXCLUSIONS = """\
- These are NOT the title or author: quiz questions and answer options \
(e.g. "ロジックに現れた…"), prize / PRESENT boxes, corner or section names, \
page numbers, difficulty stars or faces, and reader comment signatures such as \
"(ジサシキシンゴウ 金沢市)" at the bottom of a page.
"""

# A board found on the page, outlined in red by :func:`context_crop`.
METADATA_PROMPT = _BOXED_INTRO + _CHART_NOTE + _FIELDS + _COMMON_RULES + _BOXED_RULES + _EXCLUSIONS

# A scan of the header alone, for a board too big for one scan (big nonogram strips).
HEADER_PROMPT = _HEADER_INTRO + _CHART_NOTE + _FIELDS + _COMMON_RULES + _HEADER_RULES + _EXCLUSIONS


def locate_board(image: NDArray) -> NDArray:
    """Board corners via the shared border detector, for any puzzle type.

    Used when a parser doesn't report its own quad. The detector falls back to
    the whole image when it finds no border, which still yields a usable crop.
    """
    return find_quadrilateral_border(ink_intensity(image))


def context_crop(image: NDArray, quad: NDArray) -> NDArray:
    """Crop the page around ``quad`` and outline the board in red.

    Args:
        image: BGR (or grayscale) page image the quad's coordinates refer to.
        quad: 4x2 array of the board's corners in ``image`` pixel coordinates.

    Returns:
        BGR crop, downscaled so its long side is at most ``MAX_CROP_SIDE``.
    """
    if image.ndim == 2:
        image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    h_img, w_img = image.shape[:2]
    pts = np.asarray(quad, dtype=np.float64).reshape(-1, 2)

    x0, y0 = pts.min(axis=0)
    x1, y1 = pts.max(axis=0)
    margin = CONTEXT_MARGIN * max(x1 - x0, y1 - y0)
    cx0 = int(max(0, x0 - margin))
    cy0 = int(max(0, y0 - margin))
    cx1 = int(min(w_img, x1 + margin))
    cy1 = int(min(h_img, y1 + margin))

    crop = image[cy0:cy1, cx0:cx1].copy()
    thickness = max(3, round(max(crop.shape[:2]) / 300))
    outline = (pts - [cx0, cy0]).round().astype(np.int32)
    cv2.polylines(crop, [outline], True, (0, 0, 255), thickness)

    scale = MAX_CROP_SIDE / max(crop.shape[:2])
    if scale < 1:
        crop = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    return crop


def _clean(value: object, max_len: int) -> str | None:
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        return None
    text = " ".join(str(value).split())
    if not text or text.lower() in ("null", "none") or len(text) > max_len:
        return None
    return text


# Platform difficulty levels, as in the API: 1 very easy .. 5 super hard.
VERY_EASY, EASY, NORMAL, HARD, SUPER_HARD = 1, 2, 3, 4, 5

# Nikoli's faces: smiling, serious, scared, agonized.
_FACE_DIFFICULTY = {1: EASY, 2: NORMAL, 3: HARD, 4: SUPER_HARD}

_WORD_DIFFICULTY = {
    "very_easy": VERY_EASY,
    "easy": EASY,
    "normal": NORMAL,
    "hard": HARD,
    "very_hard": SUPER_HARD,
}

# From this many levels up, a scale's single lowest / highest level reads as
# very easy / super hard: each of easy, normal and hard still spans two levels.
SUPER_LEVELS_FROM = 8


def scale_difficulty(level: int, scale: int) -> int | None:
    """Map level ``level`` of a ``scale``-level difficulty scale to 1..5.

    Three levels read easy / normal / hard; four, easy .. super hard (like
    Nikoli's faces). Longer scales split into easy / normal / hard as evenly as
    they go, the harder buckets taking the remainder; from
    ``SUPER_LEVELS_FROM`` levels the two end levels split off as very easy and
    super hard first. So a 5-level scale reads 1 / 2-3 / 4-5 and a 10-level one
    1 / 2-3 / 4-6 / 7-9 / 10. None for a scale under 3 or a level off it.
    """
    if scale < 3 or not 1 <= level <= scale:
        return None
    if scale == 3:
        return (EASY, NORMAL, HARD)[level - 1]
    if scale == 4:
        return (EASY, NORMAL, HARD, SUPER_HARD)[level - 1]
    if scale >= SUPER_LEVELS_FROM:
        if level == 1:
            return VERY_EASY
        if level == scale:
            return SUPER_HARD
        level, scale = level - 1, scale - 2
    base, extra = divmod(scale, 3)
    upper = 0
    for bucket, size in enumerate((base, base + (extra >= 2), base + (extra >= 1))):
        upper += size
        if level <= upper:
            return EASY + bucket
    raise AssertionError("unreachable")


def _int(value: object) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        text = unicodedata.normalize("NFKC", value).strip()
        if text.isdigit():
            return int(text)
    return None


def difficulty_from_response(raw: dict, fallback_scale: int | None = None) -> int | None:
    """The 1..5 difficulty from the model's difficulty fields, or None.

    ``fallback_scale`` is the scale size to use when the model read a level but
    no maximum; the model's own maximum wins when it gave one.
    """
    face = _int(raw.get("difficulty_face"))
    if face in _FACE_DIFFICULTY:
        return _FACE_DIFFICULTY[face]
    level, scale = _int(raw.get("difficulty_level")), _int(raw.get("difficulty_scale"))
    if scale is None:
        scale = fallback_scale
    if level is not None and scale is not None:
        found = scale_difficulty(level, scale)
        if found is not None:
            return found
    word = raw.get("difficulty_word")
    if isinstance(word, str):
        return _WORD_DIFFICULTY.get(word.strip().lower())
    return None


def metadata_from_response(
    raw: object, fallback_scale: int | None = None
) -> dict[str, str | int | None]:
    """Turn the model's JSON into ``{"title", "author", "difficulty"}``, dropping junk.

    The ordinal and the title text combine into one title ("30 ふわふわゆらり");
    either may be missing. A non-numeric "number" is discarded rather than
    trusted, since the prompt asks for digits only.
    """
    if not isinstance(raw, dict):
        return {"title": None, "author": None, "difficulty": None}

    number = _clean(raw.get("number"), 8)
    if number is not None:
        number = unicodedata.normalize("NFKC", number)
        if not number.isdigit():
            number = None
    title_text = _clean(raw.get("title_text"), MAX_TITLE_LEN)
    parts = [p for p in (number, title_text) if p]
    title = " ".join(parts) if parts else None

    return {
        "title": title,
        "author": _clean(raw.get("author"), MAX_AUTHOR_LEN),
        "difficulty": difficulty_from_response(raw, fallback_scale),
    }


_face_chart: Image.Image | None = None


def face_chart() -> Image.Image:
    """The difficulty-face reference chart, loaded once."""
    global _face_chart
    if _face_chart is None:
        with Image.open(FACE_CHART_PATH) as chart:
            _face_chart = chart.convert("RGB")
    return _face_chart


class MetadataExtractor:
    """Reads a board's title / author / difficulty from the page with one vision-LLM call.

    The call carries two images: the crop, then the difficulty-face chart.
    """

    def __init__(self, recognizer: CellRecognizer) -> None:
        self._recognizer = recognizer

    def extract(
        self, crop: NDArray, fallback_scale: int | None = None
    ) -> dict[str, str | int | None]:
        """Read the header from a crop made by :func:`context_crop`.

        ``fallback_scale``: see :func:`difficulty_from_response`.
        """
        return self._read(crop, METADATA_PROMPT, fallback_scale)

    def extract_header(
        self, image: NDArray, fallback_scale: int | None = None
    ) -> dict[str, str | int | None]:
        """Read a scan of the header alone (no board outlined), BGR or grayscale."""
        if image.ndim == 2:
            image = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
        scale = MAX_CROP_SIDE / max(image.shape[:2])
        if scale < 1:
            image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        return self._read(image, HEADER_PROMPT, fallback_scale)

    def _read(
        self, crop: NDArray, prompt: str, fallback_scale: int | None
    ) -> dict[str, str | int | None]:
        rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
        raw = self._recognizer.recognize_images([Image.fromarray(rgb), face_chart()], prompt)
        return metadata_from_response(raw, fallback_scale)


_default_extractor: MetadataExtractor | None = None
_default_failed = False


def default_metadata_extractor() -> MetadataExtractor | None:
    """The shared Gemini-backed extractor, or None when it's disabled/unavailable.

    Set ``PARSER_METADATA=0`` to turn extraction off. A missing SDK or API key
    disables it for the process instead of failing parses.
    """
    global _default_extractor, _default_failed
    if os.environ.get("PARSER_METADATA", "1") == "0" or _default_failed:
        return None
    if _default_extractor is None:
        try:
            from puzzle_parsers.recognition import GeminiRecognizer

            # One short JSON reply: a tight timeout and token cap keep a slow
            # call from holding the parse response back. The cap counts the
            # model's thinking, which runs to ~500 tokens even at budget 0:
            # at 512 it cut the JSON off.
            recognizer = GeminiRecognizer(timeout=15.0, max_output_tokens=2048)
        except Exception as exc:  # noqa: BLE001 - metadata must never break a parse
            print(f"  [metadata] extractor unavailable ({type(exc).__name__}: {exc})")
            _default_failed = True
            return None
        _default_extractor = MetadataExtractor(recognizer)
    return _default_extractor
