"""Build the reading series and copy the examples readers can run locally."""

import argparse
import ast
import keyword
import re
import tokenize
from html import escape, unescape
from io import BytesIO, StringIO
from pathlib import Path
from string import Template
from zipfile import ZipFile, ZipInfo


LAB = Path(__file__).resolve().parents[1]
SOURCE = LAB / "src"


def function_examples(script):
    """Keep the published excerpts identical to the downloadable Python."""
    code = script.decode("utf-8")
    return {
        node.name: escape(ast.get_source_segment(code, node), quote=False)
        for node in ast.parse(code).body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
    }


def render_listing(match):
    """Keep source text copyable and indent wrapped lines on narrow screens."""
    source = unescape(match.group(1))
    lines = source.split("\n")
    tokens = [[] for line in lines]
    if not source.startswith("python3 "):
        colors = {tokenize.STRING: "literal", tokenize.NUMBER: "number"}
        for token in tokenize.generate_tokens(StringIO(source).readline):
            style = "keyword" if keyword.iskeyword(token.string) else colors.get(token.type)
            row, start = token.start
            if style and row == token.end[0]:
                tokens[row - 1].append((start, token.end[1], style))

    rendered = []
    for line, highlights in zip(lines, tokens):
        indent = len(line) - len(line.lstrip())
        parts = []
        cursor = 0
        for start, end, style in highlights:
            parts.append(escape(line[cursor:start], quote=False))
            parts.append(f'<span class="{style}">{escape(line[start:end], quote=False)}</span>')
            cursor = end
        parts.append(escape(line[cursor:], quote=False))
        rendered.append(f'<span class="line" style="--hang:{indent + 2}ch">{"".join(parts)}</span>')
    return "<pre><code>" + "\n".join(rendered) + "</code></pre>"


def offline_examples(examples):
    """Use stable metadata so site verification can compare archives byte for byte."""
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        for name, body in examples.items():
            member = ZipInfo(name)
            member.create_system = 3
            member.external_attr = 0o100644 << 16
            archive.writestr(member, body)
    return output.getvalue()


CHAPTERS = [
    ("the-chatbot-said-60-days", "case-lab.py",
     "The chatbot said 60 days",
     "Four orders turn one complaint into a repeatable test. How can the chatbot have perfect recall and still approve the wrong return?"),
    ("trace-the-answer", "retrieval-lab.py",
     "Where did the 30-day rule go?",
     "Two identical answers hide different failures. We trace the policy through search, ranking and the prompt to see which change would help."),
    ("same-meaning", "generation-lab.py",
     "Same meaning, different words",
     "A wrong number earns a higher score than a correct paraphrase. We work through BLEU, ROUGE, BERTScore and the mistakes an LLM judge can make."),
    ("compare-models", "comparison-lab.py",
     "Would a different model help?",
     "A challenger wins on average. A paired comparison reveals who loses, how much the gain costs and why twelve orders leave room for doubt."),
    ("refund-agent", "agent-lab.py",
     "When the assistant can issue a refund",
     "A timeout leaves a customer wondering where the money went. We test tool calls, permissions, memory and the actual movement of money."),
    ("release-checks", "release-lab.py",
     "What should stop a release?",
     "A better average hides a risky refund. We turn the investigation into release checks and replay the same evidence with DeepEval, Ragas and Promptfoo."),
    ("after-launch", "monitoring-lab.py",
     "The first complaint after launch",
     "The policy changes again. We follow a production trace, uncover a misleading average and measure whether the repair helped customers."),
]


def chapter_navigation(current):
    """Keep the reader's chapter list in the same order as the series index."""
    items = []
    for number, (slug, _, title, _) in enumerate(CHAPTERS, 1):
        active = ' aria-current="page"' if current == number else ""
        items.append(
            f'<li><a href="../{slug}/index.html"{active}>'
            f'<span>{number:02}</span> {escape(title)}</a></li>'
        )
    return (
        '<nav class="series-nav" aria-label="Series chapters">\n'
        '      <p class="kicker">In this series</p>\n'
        '      <ol>\n        ' + "\n        ".join(items) + '\n      </ol>\n'
        '      <a class="examples" href="../headphones-evals.zip" download>'
        '<span aria-hidden="true">↓</span> Python examples <span>ZIP</span></a>\n'
        '    </nav>'
    )


def pages():
    layout = Template((SOURCE / "layout.html").read_text(encoding="utf-8"))
    styles = (SOURCE / "series.css").read_text(encoding="utf-8")

    examples = {"fixtures.json": (LAB / "data/fixtures.json").read_bytes()}
    for number, (_, filename, _, _) in enumerate(CHAPTERS, 1):
        examples[filename] = (LAB / f"labs/chapter_{number:02}.py").read_bytes()
    package = offline_examples({
        **examples,
        "test_examples.py": (LAB / "labs/test_examples.py").read_bytes(),
        "README.txt": (LAB / "labs/README.txt").read_bytes(),
    })

    def article(source, title, description, script=None, chapter=None):
        content = (SOURCE / source).read_text(encoding="utf-8").strip()
        if script:
            content = Template(content).substitute(function_examples(script))
            content = re.sub(r"<pre><code>(.*?)</code></pre>", render_listing, content, flags=re.S)
        else:
            items = []
            for number, (slug, _, name, intro) in enumerate(CHAPTERS, 1):
                rel = ' rel="next"' if number == 1 else ""
                items.append(
                    f'<li><a href="./{slug}/index.html"{rel}>'
                    f'<span class="kicker">Chapter {number}</span> '
                    f'<strong>{escape(name)}</strong> <span>{escape(intro)}</span></a></li>'
                )
            content = Template(content).substitute(chapter_list="\n        ".join(items))
        series = "../" if script else "./"
        return layout.substitute(
            title=escape(title),
            description=escape(description),
            page_class="reader" if chapter else "series-home",
            chapter_nav=chapter_navigation(chapter) if chapter else "",
            series=series,
            collection=series + "../",
            styles=styles,
            content=content,
        ).encode("utf-8")

    output = {
        "index.html": article(
            "home.html",
            "The chatbot said yes. The store said no.",
            "A seven-part series on evaluating LLMs, retrieval and agents, from the first complaint to a measured rollout.",
        ),
        **examples,
        "headphones-evals.zip": package,
    }
    for number, (slug, filename, title, description) in enumerate(CHAPTERS, 1):
        output[f"{slug}/index.html"] = article(
            f"chapter-{number}.html", title, description, examples[filename], number
        )
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for relative_path, content in pages().items():
        path = args.output if relative_path == "index.html" else args.output.parent / relative_path
        if args.check:
            if not path.is_file() or path.read_bytes() != content:
                raise SystemExit(f"Generated file is out of date: {path}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)


if __name__ == "__main__":
    main()
