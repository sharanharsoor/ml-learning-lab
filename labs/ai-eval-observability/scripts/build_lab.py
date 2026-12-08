"""Build the standalone lesson with links into the supplied course notebook."""

import argparse
import json
from html import escape
from pathlib import Path


LAB = Path(__file__).resolve().parents[1]
COLAB = "https://colab.research.google.com/drive/1_vde-rT5CU1Yty6henpJX0m-d37daKv3?usp=sharing"
COLAB_SECTIONS = {
    "METHODS": "dyDxOW0KjZ4W",
    "SETUP": "fe9lmTGN5GJL",
    "SENTIMENT": "OTsQH6yZ6NZo",
    "SENTIMENT_PROMPT": "vFvFdD1M6gcc",
    "SENTIMENT_DATASET": "Xuq0c-gB6qRu",
    "SENTIMENT_INFERENCE": "h1cfJ_xyAbeG",
    "SENTIMENT_METRICS": "jR5-ifyAAvYP",
    "SQUAD": "EERvv48H5vF5",
    "QA_PROMPT": "YpbUzsOu51E2",
    "QA_INFERENCE": "G4KF1C2756CP",
    "BLEU": "zx7MmpHN6QqF",
    "ROUGE": "fBQVZn3KKGKN",
    "BERTSCORE": "USQmQigCwLSZ",
    "BERTSCORE_CODE": "YcPSBsCrTHrj",
    "JUDGE_GUIDE": "ansgf5HqtwND",
    "JUDGE_RUN": "wH0rC6y6w1OX",
    "ONLINE": "uAOQ_Nl0YBMT",
}


def render_quiz(quiz, number):
    section = quiz["section"]
    options = quiz["options"]
    answer = quiz["answer"]
    if not 0 < len(quiz["question"]) <= 256 or len(options) != 4 or not 0 <= answer < len(options):
        raise ValueError(f"Invalid question or options for {section}.")
    choices = "".join(f"<li>{escape(option)}</li>" for option in options)
    return f"""<section class="quiz" aria-labelledby="quiz-{section}">
          <p class="eyebrow">Quiz {number} · {escape(quiz['title'])}</p>
          <h2 id="quiz-{section}">{escape(quiz['question'])}</h2>
          <details><summary>Show options</summary>
            <ol type="A">{choices}</ol>
            <details><summary>What is the right answer?</summary>
              <p class="quiz-answer"><strong>{"ABCD"[answer]}. {escape(options[answer])}</strong></p>
              <details><summary>Show explanation</summary>
                <p>{escape(quiz['explanation'])}</p>
              </details>
            </details>
          </details>
        </section>"""


def render_lesson():
    template = (LAB / "src/index.html").read_text(encoding="utf-8")
    quizzes = json.loads((LAB / "data/quizzes.json").read_text(encoding="utf-8"))
    for number, quiz in enumerate(quizzes, start=1):
        marker = "{{QUIZ:" + quiz["section"] + "}}"
        if template.count(marker) != 1:
            raise ValueError(f"Expected one placement for {marker}.")
        template = template.replace(marker, render_quiz(quiz, number))
    if "{{QUIZ:" in template:
        raise ValueError("Unfilled quiz placement.")

    data = json.loads((LAB / "data/scenarios.json").read_text(encoding="utf-8"))
    replacements = {
        "{{COLAB_NOTEBOOK}}": COLAB,
        "{{SCENARIOS}}": json.dumps(data, ensure_ascii=False).replace("<", r"\u003c"),
        "{{STYLES}}": (LAB / "src/lesson.css").read_text(encoding="utf-8"),
        "{{SCRIPT}}": (LAB / "src/lesson.js").read_text(encoding="utf-8"),
    }
    replacements.update({
        "{{COLAB_" + topic + "}}": f"{COLAB}#scrollTo={anchor}"
        for topic, anchor in COLAB_SECTIONS.items()
    })
    for marker, value in replacements.items():
        template = template.replace(marker, value)
    if "{{COLAB_" in template:
        raise ValueError("Unfilled Colab link.")
    return template.encode("utf-8")


def write_or_check(path, content, check):
    if check:
        if not path.is_file() or path.read_bytes() != content:
            raise SystemExit(f"Generated file is out of date: {path}")
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    write_or_check(args.output, render_lesson(), args.check)


if __name__ == "__main__":
    main()
