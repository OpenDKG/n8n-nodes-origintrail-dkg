# Publishing & Release Checklist

Last updated: **2026-12-03**

This file records the npm bootstrap, the first release, and the migration to Trusted Publishing. It exists so the release does not depend on anyone remembering a chat.

## Current state

- Package: `n8n-nodes-origintrail-dkg`.
- **`0.1.0` is live** on npm, published `2026-12-03T16:48:53Z`.
  - shasum: `48b73a82f2deadc374e036b853b6acc43ff98a0a`
  - provenance source: `github.com/a-51-50/n8n-nodes-origintrail-dkg@4c0e94b`
  - `npx @n8n/scan-community-package n8n-nodes-origintrail-dkg@0.1.0` → passed all security checks.
- GitHub repo: `https://github.com/a-51-50/n8n-nodes-origintrail-dkg`.
- Workflow: `.github/workflows/publish.yml`, triggered by tags matching `*.*.*` and by manual dispatch.
- The workflow no longer uses a token. It relies on OIDC (`permissions.id-token: write`) and is idempotent: if the version is already on npm it skips publishing and only runs the scanner.
- Tag `0.1.0` points at `4c0e94b`.
- First release notes: npm created the public `0.0.0-stage` placeholder and released `0.1.0` a few minutes later, after the new-package review. The original publish run (`47150692366`) failed only in its post-publish scan because the package was still unavailable at that moment. The scan passes now; the workflow retries it for future releases.

## One-time first publish (completed)

1. A **Granular Access Token** was created on npmjs.com with:
   - `Read and write (publish and stage)`
   - **All Packages**
   - **Bypass two-factor authentication** enabled
   - Short expiration
2. The token was stored only in the GitHub Actions secret:

```bash
gh secret set NPM_TOKEN --repo a-51-50/n8n-nodes-origintrail-dkg
```

3. The failed publish job was re-run; `0.1.0` went live.
4. The published package and provenance were verified:

```bash
npm view n8n-nodes-origintrail-dkg@0.1.0
npx @n8n/scan-community-package n8n-nodes-origintrail-dkg@0.1.0
```

> Security: a bypass-2FA token with All Packages can publish anything under the account. Keep it short-lived, never commit it, and delete it as soon as OIDC is validated.

## Remaining: switch to Trusted Publishing (OIDC)

The package now exists, so a Trusted Publisher can be configured. This step **requires interactive 2FA on npmjs.com**; a bypass-2FA token is explicitly forbidden from changing trust settings (`E403`), which is why it cannot be automated with the token.

1. Open **https://www.npmjs.com/package/n8n-nodes-origintrail-dkg/settings** (Package → Settings → **Trusted Publisher** → **GitHub Actions**) and sign in with 2FA.
2. Configure exactly:
   - Organization or user: `a-51-50`
   - Repository: `n8n-nodes-origintrail-dkg`
   - Workflow filename: `publish.yml`
   - Environment name: leave blank
   - Allowed actions: enable **`npm publish`** (leave `npm stage publish` enabled if shown)
3. Publish a new patch version (`0.1.1`) within **2 days**. A new trusted publisher expires if its first successful publish is not completed in that window. The first OIDC publish validates the configuration.
4. Confirm provenance came from the new tag, then delete the GitHub secret:

```bash
gh secret delete NPM_TOKEN --repo a-51-50/n8n-nodes-origintrail-dkg
```

5. Delete the temporary bypass-2FA token on npmjs.com → Access Tokens.
6. Recommended hardening: Package → Settings → **Publishing access** → **Require two-factor authentication and disallow tokens** → Update Package Settings.

The workflow is already prepared for this:

- `permissions.id-token: write` and `contents: read`.
- No `NODE_AUTH_TOKEN`, no `.npmrc` auth line.
- `npm publish --provenance --access public`; npm automatically uses OIDC when a trusted publisher exists.
- Node 24, which satisfies npm CLI `11.5.1+` / Node `22.14+`.
- The publish step skips an already-published version, so a re-run cannot fail on a duplicate.
- The scan step retries for up to two minutes, avoiding the `0.1.0` race.

## If OIDC is not acceptable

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
