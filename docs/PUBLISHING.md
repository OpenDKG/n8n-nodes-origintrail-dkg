# Publishing & Release Checklist

Last updated: **2026-12-03**

This file records the one-time npm bootstrap and the follow-up migration to Trusted Publishing. It exists so the release does not depend on anyone remembering a chat.

## Current state

- Package: `n8n-nodes-origintrail-dkg`, version `0.1.0`.
- GitHub repo: `https://github.com/a-51-50/n8n-nodes-origintrail-dkg`.
- Workflow: `.github/workflows/publish.yml`, triggered by tags matching `*.*.*`.
- The workflow currently authenticates to npm with the `NPM_TOKEN` GitHub Actions secret and runs `npm publish --provenance --access public` on Node 24.
- Tag `0.1.0` exists. The first publish run (`47150692366`) reached the npm registry but was rejected with `E403` because the token did not have **Bypass 2FA** enabled.
- npm v12 removed classic tokens; only granular access tokens exist. Bypass-2FA direct publishing is being deprecated; plan the switch to Trusted Publishing (OIDC).

## One-time first publish (bootstrap)

1. Create a **Granular Access Token** on npmjs.com:
   - `Read and write (publish and stage)`
   - **All Packages**
   - **Bypass two-factor authentication** enabled
   - Short expiration (1 day if possible; otherwise the default short window)
2. Put it only in the GitHub Actions secret:

```bash
gh secret set NPM_TOKEN --repo a-51-50/n8n-nodes-origintrail-dkg
```

3. Re-run the failed publish job (the tag and package version are unchanged):

```bash
gh run rerun 47150692366 --repo a-51-50/n8n-nodes-origintrail-dkg --failed
```

4. Verify the published package and provenance:

```bash
npm view n8n-nodes-origintrail-dkg@0.1.0
npx @n8n/scan-community-package n8n-nodes-origintrail-dkg@0.1.0
```

5. Delete the bypass-2FA token on npmjs.com after the package is live.

> Security: a bypass-2FA token with All Packages can publish anything under the account. Keep it short-lived, never commit it, and delete it immediately after the first publish.

## After the first publish: switch to Trusted Publishing (OIDC)

npm requires the package to exist before a Trusted Publisher can be configured. That is why the first publish uses a short-lived token.

1. Open the package settings on npmjs.com → **Trusted Publisher** → **GitHub Actions**.
2. Configure:
   - Organization or user: `a-51-50`
   - Repository: `n8n-nodes-origintrail-dkg`
   - Workflow filename: `publish.yml`
   - Environment: leave blank
   - Allowed actions: enable `npm publish` (and `npm stage publish` if desired)
3. Remove the `NPM_TOKEN` secret from GitHub:

```bash
gh secret delete NPM_TOKEN --repo a-51-50/n8n-nodes-origintrail-dkg
```

4. Update `.github/workflows/publish.yml`:
   - Keep `permissions.id-token: write` and `contents: read`.
   - Remove the `npm config set //registry.npmjs.org/:_authToken ...` line.
   - Remove the `NODE_AUTH_TOKEN` environment variable from the publish step.
   - Keep `npm publish --provenance --access public`; npm automatically uses OIDC when the package has a trusted publisher.
5. Confirm the workflow uses npm `11.5.1+` and Node `22.14+`; it currently uses Node 24.
6. Push a new version tag and confirm the OIDC publish.
7. Recommended hardening after OIDC works: package Settings → Publishing access → **Require two-factor authentication and disallow tokens**.

## If a bypass token is not acceptable

Use **staged publishing** instead:

- Create a granular token with `Read and write (stage only)` (no bypass).
- Change the workflow to `npm stage publish --provenance --access public`.
- A maintainer approves the staged package with 2FA in npm’s **Staged Packages** tab or with `npm stage approve <stage-id>`.
- Staged publishing can create a new public package; npm publishes a `0.0.0-stage` placeholder until approval.
- Requires npm CLI `11.15.0+` and Node `22.14.0+`.

## References

- npm Trusted Publishing: https://docs.npmjs.com/trusted-publishers/
- npm staged publishing: https://docs.npmjs.com/staged-publishing/
- npm access tokens: https://docs.npmjs.com/creating-and-viewing-access-tokens/
- npm 2FA publishing policy: https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification/
