# profile-card

Cloudflare Worker (Hono + TypeScript) that renders a **single** dark minimal SVG GitHub profile card for embedding in a profile README.

**Production URL (after deploy):** `https://profile-card.hato810424.workers.dev/`

## Embed in README

```markdown
![Profile card](https://profile-card.hato810424.workers.dev/)
```

Optional timezone for the hourly chart (default `9` = UTC+9):

```markdown
![Profile card](https://profile-card.hato810424.workers.dev/?utcOffset=9)
```

Endpoints: `/` and `/api/card` (both return `image/svg+xml`).

## Setup & deploy

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create a GitHub token and store it as a Worker secret (never commit it):

   **Classic PAT (recommended for simplicity)**

   - Scopes: `read:user` and `repo` (the `repo` scope is required so private commits/events are visible to the token; the card masks private repo names and messages in the SVG).

   **Fine-grained PAT (equivalent)**

   - Repository access: include private repos you care about (or all repositories on your account).
   - Permissions: **Metadata** (read), **Contents** (read), **Pull requests** (read), **Events** (read) as needed for commits, PRs, and the events feed.

   The Worker **does not** query `user.email` or other unnecessary profile fields (avoids `Resource not accessible by personal access token` on fine-grained tokens).

   ```bash
   pnpm wrangler secret put GITHUB_TOKEN
   ```

3. Log in to Cloudflare and deploy:

   ```bash
   pnpm wrangler login
   pnpm deploy
   ```

   `wrangler.jsonc` sets `USERNAME` to `hato810424` by default. Override in the dashboard or in `vars` if needed.

## Local development

```bash
# optional: .dev.vars
# GITHUB_TOKEN=ghp_...
pnpm dev
```

Render the card from fixture data (no GitHub API):

```bash
pnpm render:fixture
# writes cards/card-data.svg
```

## Tests

```bash
pnpm test
```

Includes tests that private repository names and commit/PR titles never appear in the SVG output.

## Caching

Responses use the Workers Cache API plus headers:

`Cache-Control: public, max-age=3600, s-maxage=21600`

GitHub is queried in a small number of batched GraphQL calls (core profile + per-year contribution totals + productive time) plus one REST call for recent commit/PR events.

## Card contents

- Header: login, name, total contributions (sum of all `contributionYears`), owned non-fork repos, join year/tenure, location
- Monthly contribution area chart (last 12 months)
- Commits-by-hour bar chart (UTC offset query param)
- Top 5 languages by commit (Linguist colors)
- Five most recent rows after grouping: consecutive commits to the same repo become one line (`repo · 3 commits · latest message`); pull requests stay separate. Private rows use neutral labels and slightly dimmer text.