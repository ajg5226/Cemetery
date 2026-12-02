# Birdsboro Cemetery website

Production URL: https://birdsborocemetery.com/

The maintained site is in `birdsboro-website-production/`. The repository root and
`birdsboro-website-landing/` contain older landing pages; do not publish those
directories. `netlify.toml` explicitly selects the production directory.

The December 2026 QA update includes responsive navigation, direct online guides
and printable PDFs, privacy and website-information pages, a branded 404, locally
hosted fonts, and versioned assets. The production directory is self-contained.

## Local preview and checks

Use Node.js 22 or later:

```sh
npm ci
npm run prepare:assets
npm test
python3 -m http.server 8765 --bind 127.0.0.1 --directory birdsboro-website-production
```

Open http://127.0.0.1:8765/. Tests mock form requests and do not send email.
GitHub Actions runs the same checks. Run them locally before a manual Netlify upload; the Netlify build configuration also runs them if continuous deployment is enabled later.

## Guides and assets

The four guide articles and PDFs are generated from `resource-src/guides.json`.
See [resource-src/README.md](resource-src/README.md) for the reproducible HTML and
tagged PDF build. Generated files are committed, so Netlify needs only Node.js
and the regression checks; it does not install PDF-rendering dependencies.

After changing a guide or the logo, run `npm run prepare:assets`. This copies the
logo/PDFs to content-hashed filenames, rewrites published HTML references, and
updates exact immutable-cache entries in `_headers`. Stable original filenames
remain available for existing links. HTML and CSS use Netlify's default cache
revalidation. Font binaries and licenses are documented in
[docs/font-assets.md](docs/font-assets.md).

## Form delivery

The contact form uses Formspree, independently of Netlify hosting:

| Form | Endpoint |
| --- | --- |
| Contact message | `https://formspree.io/f/mvgjozzb` |

Guides now open directly as HTML or PDF, without requiring personal information.
The former resource-request endpoint `https://formspree.io/f/mdkroayp` is retained
in Formspree for its submission history but is no longer used by this release.

The notification recipient is configured in Formspree, not in the HTML. The
requested recipient is `rita@birdsborocemetery.com`, replacing
`ajgiannone@gmail.com`. A source deployment alone does **not** change delivery.

Rita's address was checked again on December 2, 2026 and was still **Pending**.
After she verifies it, update the Email action in the contact form's Workflow.
Also update the historical resource form if older website copies may still use
it. Check for additional routing rules so the old recipient is not kept by
another action. Keep the existing form endpoints and submission history.

Provider instructions:
https://help.formspree.io/articles/form-and-project-settings/changing-a-form-email-address/

The public `info@birdsborocemetery.com` contact links are separate from submission
notification routing.

## Deployment

The existing Netlify project is `birdsboro-cemetery`, owned by team `18N`.
Project ID: `e610b760-b53f-4b81-a0b4-159ba211e6eb`.
Dashboard: https://app.netlify.com/projects/birdsboro-cemetery/

As verified on December 2, 2026, this project uses manual Netlify Drop deployments.
GitHub is the source repository; merging a change does not automatically publish
it. The GitHub connection was inspected but requires a separately authorized
GitHub browser sign-in. Keep the repository and published files synchronized
until continuous deployment is connected to `ajg5226/Cemetery`, branch `main`.

Run `npm run prepare:assets` and `npm test`, then upload the contents of `birdsboro-website-production/` as a
ZIP through the existing project's deploy dropzone. `index.html` must be at the
ZIP root. Include `_headers`, all HTML/CSS, manifest, sitemap, robots.txt, images,
fonts and their license files, and both stable and versioned PDFs. Exclude
developer documentation, tests, Git metadata, and `node_modules`. Confirm the
published files match the release, the custom 404 returns HTTP 404, and hashed
assets have immutable caching while stable URLs revalidate.

For an authenticated CLI, the equivalent command is:

```sh
npx netlify-cli deploy --site e610b760-b53f-4b81-a0b4-159ba211e6eb
```

That creates a draft; add `--prod` after review to publish. Do not create a new
Netlify project or upload the workspace parent directory.

## QA and content

See [docs/qa-2026-12-02.md](docs/qa-2026-12-02.md) for coverage and remaining
verification limits. Use the published site's confirmed phone/address/hours when
updating guides. Payment terms are questions for the office rather than unverified
guarantees. The former empty grounds collage is a practical visitor-information
card; add authentic cemetery photographs only when approved originals are available.
