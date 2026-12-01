"""Build the self-contained Industry Sessions page."""

import argparse
import json
from pathlib import Path


LAB = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    template = (LAB / "src/index.html").read_text(encoding="utf-8")
    data = json.loads((LAB / "data/housing-data.json").read_text(encoding="utf-8"))
    rendered = template.replace(
        "{{HOUSING_DATA}}",
        json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c"),
    )
    for marker, name in (
        ("{{STYLES}}", "lesson.css"),
        ("{{SCRIPT}}", "lesson.js"),
    ):
        rendered = rendered.replace(marker, (LAB / "src" / name).read_text(encoding="utf-8"))

    expected = rendered.encode("utf-8")
    if args.check:
        if not args.output.is_file() or args.output.read_bytes() != expected:
            raise SystemExit(f"Generated file is out of date: {args.output}")
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(expected)


if __name__ == "__main__":
    main()
