# Baxri CMS GitHub OAuth Worker

This Worker is a separate, small authentication service for the existing Decap CMS. It is not part of the Baxri Pages site and does not change the live site by itself.

## Free-tier setup

1. In Cloudflare, open **Workers & Pages → Create → Worker** and create `baxri-cms-oauth`.
2. Deploy the contents of `worker.js` as the Worker entry point. The included `wrangler.toml` is optional if using the dashboard editor.
3. In Worker **Settings → Variables and Secrets**, add these as **Secrets** (never paste secrets into the website repository):
   - `GITHUB_OAUTH_ID` — GitHub OAuth App Client ID.
   - `GITHUB_OAUTH_SECRET` — GitHub OAuth App Client Secret.
   - `STATE_SECRET` — a long random secret (at least 32 random characters).
4. If `cp11studio/stack-pulse` is private, add a plain-text Worker variable `GITHUB_REPO_PRIVATE` with value `1`. If it is public, leave this unset (the Worker requests `public_repo,read:user,user:email` scope).
5. Deploy the Worker and copy its exact `workers.dev` URL. It should look like `https://baxri-cms-oauth.<your-account-subdomain>.workers.dev`.
6. Create a GitHub OAuth App at https://github.com/settings/developers. Set:
   - Application name: `Baxri CMS`
   - Homepage URL: `https://baxri.com`
   - Authorization callback URL: `https://baxri-cms-oauth.cp11studio.workers.dev/callback`
7. Add the resulting Client ID and Client Secret to the Worker Secrets above, then redeploy if needed.
8. `admin/config.yml` in this corrected package already contains the verified Worker URL `https://baxri-cms-oauth.cp11studio.workers.dev`. Do not add `/auth` to `base_url`; Decap appends the `auth_endpoint` itself.
9. Test the CMS on a preview deployment before merging this configuration into the production branch.

## Security notes

- The Worker uses a signed, short-lived OAuth state value and a Secure/HttpOnly/SameSite=None cookie to bind the callback to the browser session. The callback must return to the same Worker hostname so the browser can send that cookie.
- The token is returned only to the fixed `https://baxri.com` opener origin. Do not change this origin unless the CMS hostname changes.
- Never commit GitHub OAuth secrets, access tokens, Cloudflare API tokens, or the `STATE_SECRET` to GitHub.
- Keep this Worker separate from the Pages site's `wrangler.jsonc`; it is deployed independently.
- The Worker has no database, paid API, or persistent storage dependency.


## OAuth permissions

For the private `cp11studio/stack-pulse` repository, the Worker requests `repo,read:user,user:email`. GitHub OAuth Apps do not offer per-repository restriction for the `repo` scope; it can grant access to other repositories available to the authorizing account. The profile/email scopes are read-only. Keep this broader repository-access limitation in mind when authorizing the existing account.


## Private-repository permission limitation

The private-repository configuration requests `repo,read:user,user:email`. GitHub OAuth App `repo` scope is account-wide for repositories the authorizing user can access; it cannot be restricted to only `cp11studio/stack-pulse` by this OAuth App. Only authorize if you accept that scope. The profile and email scopes are read-only.
