# Birdsboro Cemetery website

Production URL: https://birdsborocemetery.com/

The maintained site is in `birdsboro-website-production/`. The repository root and
`birdsboro-website-landing/` contain older landing pages; do not publish those
directories. `netlify.toml` explicitly selects the production directory.

The December 2026 QA update starts from the version served by the live website,
which was newer than the previous GitHub copy. The cemetery logo and all four
resource PDFs are included in the production directory.

## Local preview and checks

Use Node.js 22 or later:

```sh
npm ci
npm test
python3 -m http.server 8765 --bind 127.0.0.1 --directory birdsboro-website-production
```

Open http://127.0.0.1:8765/. Tests mock form requests and do not send email.
GitHub Actions runs the same checks. Run them locally before a manual Netlify upload; the Netlify build configuration also runs them if continuous deployment is enabled later.

## Form delivery

Both forms use Formspree, independently of Netlify hosting:

| Form | Endpoint |
| --- | --- |
| Contact message | `https://formspree.io/f/mvgjozzb` |
| Resource download request | `https://formspree.io/f/mdkroayp` |

The notification recipient is configured in Formspree, not in the HTML. The
requested recipient is `rita@birdsborocemetery.com`, replacing
`ajgiannone@gmail.com`. A source deployment alone does **not** change delivery.

Rita's address was added on December 2, 2026 and is awaiting inbox verification.
After it is verified,
then update the Email action in each form's Workflow (or Target Email in legacy
settings). Check for additional routing rules so the old recipient is not kept
by another action. Keep the existing form endpoints and submission history.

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
it. Keep the repository and the published files synchronized.

The QA release was published on December 2, 2026 at 1:10 PM Eastern.
Deploy: https://app.netlify.com/projects/birdsboro-cemetery/deploys/6b105ef714cea3a0d43a85a0
The live HTML and eight supporting assets were verified byte-for-byte against the
release; all three response headers were confirmed active.

Run `npm test`, then upload the contents of `birdsboro-website-production/` as a
ZIP through the existing project's deploy dropzone. `index.html` must be at the
ZIP root. Include `_headers`, the manifest, sitemap, robots.txt, logo, and all four
PDFs. Exclude developer documentation, tests, Git metadata, and `node_modules`.
Confirm the published site matches the release and the response headers apply.

For an authenticated CLI, the equivalent command is:

```sh
npx netlify-cli deploy --site e610b760-b53f-4b81-a0b4-159ba211e6eb
```

That creates a draft; add `--prod` after review to publish. Do not create a new
Netlify project or upload the workspace parent directory.

## Content follow-up

The original page contains placeholder Privacy Policy and Terms of Service links.
They need owner-approved destination pages. No legal policy has been invented as
part of the technical QA update. The grounds collage uses its existing decorative
backgrounds until authentic cemetery photographs are supplied.
