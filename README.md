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
GitHub Actions and Netlify run the same checks before publication.

## Form delivery

Both forms use Formspree, independently of Netlify hosting:

| Form | Endpoint |
| --- | --- |
| Contact message | `https://formspree.io/f/mvgjozzb` |
| Resource download request | `https://formspree.io/f/mdkroayp` |

The notification recipient is configured in Formspree, not in the HTML. The
requested recipient is `rita@birdsborocemetery.com`, replacing
`ajgiannone@gmail.com`. A source deployment alone does **not** change delivery.

In the existing Formspree account, link and verify Rita's address if necessary,
then update the Email action in each form's Workflow (or Target Email in legacy
settings). Check for additional routing rules so the old recipient is not kept
by another action. Keep the existing form endpoints and submission history.

Provider instructions:
https://help.formspree.io/articles/form-and-project-settings/changing-a-form-email-address/

The public `info@birdsborocemetery.com` contact links are separate from submission
notification routing.

## Deployment

Use the existing Netlify project for `birdsborocemetery.com`; do not create a new
project. After authentication, confirm the project and its repository connection.
Preview first, using the project ID copied from its settings:

```sh
npx netlify-cli deploy --site <existing-project-id>
```

Check the preview, then publish the reviewed version with `--prod`. If the project
is connected to GitHub, merge only after confirming its production branch and
publish directory. Never upload the workspace parent directory or `node_modules`.

## Content follow-up

The original page contains placeholder Privacy Policy and Terms of Service links.
They need owner-approved destination pages. No legal policy has been invented as
part of the technical QA update. The grounds collage uses its existing decorative
backgrounds until authentic cemetery photographs are supplied.
