#!/usr/bin/env python3
"""Build public HTML guides and tagged printable PDFs from shared content.

Requires Python 3.10+, WeasyPrint, pypdf, and Pango. See resource-src/README.md.
No browser process or network access is used.
"""
from __future__ import annotations

import argparse
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "resource-src"
OUTPUT = ROOT / "birdsboro-website-production" / "grief-resources"
ORIGIN = "https://birdsborocemetery.com"


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def render_block(block: dict) -> str:
    parts = []
    if "h3" in block:
        parts.append(f'<h3>{esc(block["h3"])}</h3>')
    if "p" in block:
        parts.append(f'<p>{esc(block["p"])}</p>')
    if "list" in block:
        parts.append("<ul>" + "".join(f"<li>{esc(item)}</li>" for item in block["list"]) + "</ul>")
    if "link" in block:
        link = block["link"]
        parts.append(f'<p><a href="{esc(link["url"])}">{esc(link["text"])}</a></p>')
    return '<div class="block">' + "\n".join(parts) + "</div>"


def render(guide: dict, guides: list[dict], css: str, for_pdf: bool = False) -> str:
    name = guide["slug"]
    title = esc(guide["title"])
    sections = "\n".join(
        f'<section class="{"print-break" if section.get("print_break") else ""}" aria-labelledby="{slug(section["title"])}"><h2 id="{slug(section["title"])}">{esc(section["title"])}</h2>\n'
        + "\n".join(render_block(block) for block in section["blocks"]) + "</section>"
        for section in guide["sections"]
    )
    toc = "".join(f'<li><a href="#{slug(section["title"])}">{esc(section["title"])}</a></li>' for section in guide["sections"])
    related = "".join(f'<li><a href="/grief-resources/{esc(item["slug"])}.html">{esc(item["title"])}</a></li>' for item in guides if item["slug"] != name)
    stylesheet = f"<style>{css}</style>" if for_pdf else '<link rel="stylesheet" href="/grief-resources/guides.css">'
    return f'''<!DOCTYPE html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | Birdsboro Cemetery</title>
<meta name="description" content="{esc(guide['description'])}">
<meta name="author" content="Birdsboro Cemetery">
<meta name="theme-color" content="#405735">
<link rel="canonical" href="{ORIGIN}/grief-resources/{name}.html">
<link rel="icon" href="/images/logo-hero.png" type="image/png">
{stylesheet}
</head>
<body>
<a class="skip-link" href="#guide">Skip to guide</a>
<header class="site-header"><div class="header-inner"><a class="brand" href="/">Birdsboro Cemetery</a><a class="header-call" href="tel:+16105828627">Call (610) 582-8627</a></div></header>
<main id="guide">
<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="/#resources">Resources</a></li><li aria-current="page">{title}</li></ol></nav>
<article aria-labelledby="guide-title">
<header class="article-header"><p class="eyebrow">Birdsboro Cemetery resources</p><h1 id="guide-title">{title}</h1><p class="subtitle">{esc(guide['subtitle'])}</p><p class="intro">{esc(guide['intro'])}</p><div class="print-contact"><p><a href="tel:+16105828627">(610) 582-8627</a> | <a href="mailto:info@birdsborocemetery.com">info@birdsborocemetery.com</a> | <a href="{ORIGIN}/grief-resources/{name}.html">Read online</a></p><p>1018 E Main St, Birdsboro, PA 19508</p><p>Office: Monday-Friday, 9 am-2 pm; weekends by appointment. Grounds: dawn to dusk.</p></div><div class="actions"><a class="button" href="/grief-resources/{name}.pdf" download>Download printable PDF</a><a class="button secondary" href="/#contact">Contact our office</a></div></header>
<div class="reading-layout"><nav class="contents" aria-labelledby="contents-title"><h2 id="contents-title">In this guide</h2><ol>{toc}</ol></nav>
<div class="article-body">
{sections}
<aside class="contact-panel" aria-labelledby="contact-title"><h2 id="contact-title">Contact Birdsboro Cemetery</h2><address><p><a href="tel:+16105828627">(610) 582-8627</a> &nbsp; | &nbsp; <a href="mailto:info@birdsborocemetery.com">info@birdsborocemetery.com</a></p><p>1018 E Main St, Birdsboro, PA 19508</p></address><p><strong>Office:</strong> Monday-Friday, 9 am-2 pm; weekends by appointment.</p><p><strong>Grounds:</strong> Open daily from dawn to dusk.</p><p class="print-site"><a href="{ORIGIN}/grief-resources/{name}.html">Read this guide online at birdsborocemetery.com</a></p></aside>
</div></div>
</article>
<nav class="related" aria-labelledby="related-title"><h2 id="related-title">More guides for you and your family</h2><ul>{related}</ul><a href="/#resources">Back to all resources</a></nav>
</main>
<footer class="site-footer"><p>Birdsboro Cemetery · Where tradition meets compassion</p></footer>
</body>
</html>
'''


def build_pdf(target: Path, guide: dict, guides: list[dict], css: str) -> None:
    from pypdf import PdfReader
    from weasyprint import HTML

    def no_external_resources(url: str):
        raise ValueError(f"PDF resources must be self-contained: {url}")

    content = render(guide, guides, css, for_pdf=True)
    HTML(string=content, base_url=ORIGIN, url_fetcher=no_external_resources).write_pdf(
        target, pdf_variant="pdf/ua-1", pdf_tags=True
    )
    reader = PdfReader(target)
    root = reader.trailer["/Root"]
    assert root.get("/Lang") == "en-US", "PDF language is missing"
    assert "/StructTreeRoot" in root, "PDF structure tags are missing"
    assert root["/MarkInfo"].get("/Marked"), "PDF is not marked as tagged"
    assert reader.metadata.title == guide["title"] + " | Birdsboro Cemetery"
    assert reader.outline, "PDF section bookmarks are missing"
    assert len(reader.pages) > 0
    texts = [re.sub(r"\s+", " ", page.extract_text() or "").lower() for page in reader.pages]
    for section in guide["sections"]:
        assert any(section["title"].lower() in text for text in texts), f"Missing PDF section: {section['title']}"
    assert any(annotation.get_object().get("/A", {}).get("/URI") == "tel:+16105828627"
               for page in reader.pages for annotation in page.get("/Annots", [])), "Phone link is missing"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html-only", action="store_true", help="Build HTML/CSS with only the Python standard library")
    args = parser.parse_args()
    guides = json.loads((SOURCE / "guides.json").read_text())
    css = (SOURCE / "guides.css").read_text()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "guides.css").write_text(css)
    if not args.html_only:
        try:
            import pypdf  # noqa: F401
            import weasyprint  # noqa: F401
        except (ImportError, OSError) as exc:
            raise SystemExit("PDF dependencies are missing. Follow resource-src/README.md to install requirements and Pango.") from exc
    for guide in guides:
        name = guide["slug"]
        (OUTPUT / f"{name}.html").write_text(render(guide, guides, css))
        if not args.html_only:
            build_pdf(OUTPUT / f"{name}.pdf", guide, guides, css)
        print(f"Built {name}: HTML" + (" + tagged PDF" if not args.html_only else ""))


if __name__ == "__main__":
    main()
