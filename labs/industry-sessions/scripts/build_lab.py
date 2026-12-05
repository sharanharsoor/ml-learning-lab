"""Build the self-contained Industry Sessions page."""

import argparse
import json
from html import escape
from pathlib import Path


LAB = Path(__file__).resolve().parents[1]


def render_quizzes(template):
    quizzes = json.loads((LAB / "data/quizzes.json").read_text(encoding="utf-8"))
    if [quiz["id"] for quiz in quizzes] != list(range(1, len(quizzes) + 1)):
        raise ValueError("Expected consecutive quiz numbers starting at 1.")

    for quiz in quizzes:
        number = quiz["id"]
        question = quiz["question"]
        options = quiz["options"]
        answer = quiz["answer"]
        if not 0 < len(question) <= 256 or len(options) != 4 or type(answer) is not int or not 0 <= answer < len(options):
            raise ValueError(f"Invalid question or answers for quiz {number}.")
        marker = "{{QUIZ:" + quiz["after"] + "}}"
        if template.count(marker) != 1:
            raise ValueError(f"Expected one placement for quiz {number}.")

        choices = "".join(f"<li>{escape(option)}</li>" for option in options)
        correct = f"{'ABCD'[answer]}. {escape(options[answer])}"
        markup = f"""<section class="lab-quiz" id="quiz-{number}" aria-labelledby="quiz-{number}-title">
          <p class="eyebrow">Quiz <span class="quiz-number">{number}</span> · {escape(quiz["title"])}</p>
          <h2 id="quiz-{number}-title">{escape(question)}</h2>
          <details><summary>Show options</summary>
            <ol type="A">{choices}</ol>
            <details><summary>What is the right answer?</summary>
              <p class="quiz-answer"><strong>{correct}</strong></p>
              <details><summary>Show explanation</summary>
                <p>{escape(quiz["explanation"])}</p>
              </details>
            </details>
          </details>
        </section>"""
        template = template.replace(marker, markup)

    if "{{QUIZ:" in template:
        raise ValueError("Unfilled quiz placement in the lesson.")
    return template


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    template = render_quizzes((LAB / "src/index.html").read_text(encoding="utf-8"))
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
