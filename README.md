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
Run the checks before pushing. GitHub Actions runs them on pushes and pull
requests, and Netlify runs them again before publishing a deployment from `main`.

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
| Contact message (active) | `https://formspree.io/f/mvgjozzb` |
| Resource request (legacy only) | `https://formspree.io/f/mdkroayp` |

Guides now open directly as HTML or PDF, without requiring personal information.
The former resource-request endpoint `https://formspree.io/f/mdkroayp` is retained
in Formspree for its submission history but is no longer used by this release.

On December 2, 2026, Formspree showed `rita@birdsborocemetery.com` as verified.
The enabled Email actions for both forms were saved with Rita as the recipient,
replacing `ajgiannone@gmail.com`. The legacy route was also updated so older or
cached website copies that submit resource requests notify Rita.

The active contact form was reopened to confirm the setting persisted: one Email
action targeted Rita and none targeted the former address. No additional routing
rules were shown for either form. No real test submission was sent, and receipt
in Rita's mailbox was not tested.

Notification routing is configured in Formspree, not in the HTML; changing it
does not require a website deployment. Keep the existing endpoints and submission
history when making future routing changes.

Provider instructions:
https://help.formspree.io/articles/form-and-project-settings/changing-a-form-email-address/

The public `info@birdsborocemetery.com` contact links are separate from submission
notification routing.

## Deployment

The existing Netlify project is `birdsboro-cemetery`, owned by team `18N`.
Project ID: `e610b760-b53f-4b81-a0b4-159ba211e6eb`.
Dashboard: https://app.netlify.com/projects/birdsboro-cemetery/

The existing project was connected to `ajg5226/Cemetery` on December 2, 2026.
Pushes and merges to the production branch, `main`, now trigger automatic Netlify
builds. Netlify installs the npm dependencies and runs `npm test` before
publishing; a failing test prevents that deployment from publishing.

Deployment settings (the build command, publish directory, and Node version are
defined in the checked-in `netlify.toml`):

| Setting | Value |
| --- | --- |
| Base / package directory | Repository root; leave the Netlify fields blank |
| Build command | `npm test` |
| Publish directory | `birdsboro-website-production` |
| Node.js version | `22` |

Keep development dependencies available during installation because the tests
use `jsdom`. Generated guides, fonts, and versioned assets are committed; Netlify
does not regenerate the PDFs. After changing source assets, regenerate and
version them locally, run the checks, and commit the resulting production files.

Connection check: the first connected build published commit `99f7968` on
December 2, 2026 at 3:54 PM Eastern. Its log confirmed all 15 QA checks passed,
the root `netlify.toml` was used, and all nine header rules were deployed.
[Initial Git deployment](https://app.netlify.com/projects/birdsboro-cemetery/deploys/6b108591314142e807632735).
For later pushes, confirm the corresponding Netlify build passes and publishes
the expected commit; see [the QA record](docs/qa-2026-12-02.md).

After a successful deployment, confirm the published files match the commit,
the custom 404 returns HTTP 404, and hashed assets have immutable caching while
stable URLs revalidate.

### Manual recovery

If a manual deployment is needed, first run `npm run prepare:assets` and
`npm test`. Upload only the contents of `birdsboro-website-production/` through
the existing project's deploy dropzone, with `index.html` at the ZIP root.
Include all production files, including `_headers`, fonts and licenses, and
both stable and versioned PDFs. Exclude developer files and `node_modules`.

For an authenticated CLI, create a draft with:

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
