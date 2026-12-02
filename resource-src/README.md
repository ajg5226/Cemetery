# Birdsboro resource guides

`guides.json` is the content source for the four online guides and printable PDFs. `guides.css` controls responsive reading and print layouts. The generator writes only to `birdsboro-website-production/grief-resources/`; existing PDF filenames remain stable.

Build HTML/CSS with Python's standard library:

```sh
python3 scripts/build-guides.py --html-only
npm run prepare:assets
```

## Full PDF build

Use Python 3.10+ and an isolated virtual environment for the pinned Python dependencies. WeasyPrint also needs the native Pango library and its dependencies (including HarfBuzz and Fontconfig).

On macOS, install Pango with Homebrew; on Debian/Ubuntu install `libpango-1.0-0`, `libpangoft2-1.0-0`, and `libharfbuzz-subset0` using your system package manager. See the [WeasyPrint installation guide](https://doc.courtbouillon.org/weasyprint/v66.0/first_steps.html#installation) for other platforms.

```sh
brew install pango
python3 -m venv /tmp/birdsboro-guides-venv
/tmp/birdsboro-guides-venv/bin/pip install -r resource-src/requirements.txt
DYLD_FALLBACK_LIBRARY_PATH="$(brew --prefix)/lib" /tmp/birdsboro-guides-venv/bin/python scripts/build-guides.py
npm run prepare:assets
```

The `DYLD_FALLBACK_LIBRARY_PATH` setting is for macOS/Homebrew. On Linux, run the virtual environment's Python command directly after installing the native packages. HTML generation requires neither native libraries nor third-party Python packages.

Always regenerate guides **before** running `npm run prepare:assets`, which versions the published PDF links. Stable original PDF filenames remain available for compatibility.

The PDF generator uses WeasyPrint's `pdf/ua-1` mode on semantic HTML with an English language attribute, meaningful title, headings, lists, and contact links. WeasyPrint creates the structure tree, embedded fonts, and heading bookmarks. `pypdf` then checks these outputs without rewriting them. This is not a claim of independently validated PDF/UA conformance. Review reading order with assistive technology when making substantial structure changes.

No browser process or sign-in session is used. The PDF renderer rejects external resource requests; rendering needs no web fonts, JavaScript, images, or network access. Public HTML uses one lightweight shared stylesheet and works without JavaScript.

After editing, rebuild both formats. Check every PDF page visually with `pdftoppm` or another PDF renderer, inspect metadata/bookmarks/link annotations, and check the HTML at phone and tablet widths. Print CSS keeps headings with their content, avoids splitting short lists, and includes page numbers. Fonts and platform versions can change exact line wrapping or binary hashes; use the documented tool versions and review output after rebuilding.

Contact information is shared through the generator: `(610) 582-8627`, `info@birdsborocemetery.com`, `1018 E Main St, Birdsboro, PA 19508`; office Monday-Friday 9 am-2 pm, weekends by appointment; grounds dawn to dusk. Business terms are questions for the office instead of unverified guarantees.
