# Publishing & Release Checklist

Last updated: **2026-12-03**

This file records the npm bootstrap, the first release, and the migration to Trusted Publishing. It exists so the release does not depend on anyone remembering a chat.

## Current state

- Package: `n8n-nodes-origintrail-dkg`.
- **`0.1.2` is the current live release**, published `2026-12-03` via GitHub Actions (`47196255208`).
  - provenance source: `github.com/a-51-50/n8n-nodes-origintrail-dkg@c7508ba`
  - `npx @n8n/scan-community-package n8n-nodes-origintrail-dkg@0.1.2` → passed all security checks.
- `0.1.1` was published `2026-12-03T19:18:27Z` (`shasum: 2a1702e1f47ca1d2ce2d21ccdaead988be09d7b7`, provenance `619b973`).
- `0.1.0` was the first live release (`2026-12-03T16:48:53Z`, provenance `4c0e94b`).
- npm holds each new version for a few minutes before it appears in `dist-tags`. The publish workflow retries the scan for up to 6 minutes, so the tag run finishes green once the package is visible.
- GitHub repo: `https://github.com/a-51-50/n8n-nodes-origintrail-dkg`.
- Workflow: `.github/workflows/publish.yml`, triggered by tags matching `*.*.*` and by manual dispatch.
- The workflow is **OIDC-ready** but currently falls back to the `NPM_TOKEN` GitHub Actions secret: if no trusted publisher exists, npm uses the token; once OIDC is configured, npm prefers OIDC automatically.
- It is idempotent: if the version is already on npm it skips publishing and only runs the scanner.
- Tag `0.1.0` points at `4c0e94b`; tag `0.1.1` points at `619b973`; tag `0.1.2` points at `c7508ba`.
- First release notes: npm created the public `0.0.0-stage` placeholder and released `0.1.0` a few minutes later, after the new-package review. The original publish run (`47150692366`) failed only in its post-publish scan because the package was still unavailable at that moment. The scan passes now; the workflow retries it for future releases.
- **Trusted Publishing is deferred (2026-12-03).** npm requires a security key / Windows Hello for 2FA, and this PC has Windows Hello disabled (`NgcSet: NO`), so device registration failed with `Device registration failed`. The temporary token stays valid until OIDC is set up.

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

## Remaining: switch to Trusted Publishing (OIDC) — deferred

**Status: deferred on 2026-12-03.** The package is live and the token still publishes. Resume this section when a security key is available.

Why it is blocked:

- npm 2FA uses WebAuthn security keys (Windows Hello, passkey, or a hardware key), not authenticator-app codes.
- `dsregcmd /status` reports `NgcSet: NO` on this PC, so registering a security key fails with `Device registration failed`.
- To resume: set a Windows Hello PIN (Settings → Accounts → Sign-in options → PIN), use a phone passkey, or plug in a hardware security key. Then continue below.

The package now exists, so a Trusted Publisher can be configured. This step **requires interactive 2FA on npmjs.com**; a bypass-2FA token is explicitly forbidden from changing trust settings (`E403`), which is why it cannot be automated with the token.

1. Open **https://www.npmjs.com/package/n8n-nodes-origintrail-dkg/access** (Package → Settings → **Trusted Publisher** → **GitHub Actions**) and sign in with 2FA.
2. Configure exactly:
   - Organization or user: `a-51-50`
   - Repository: `n8n-nodes-origintrail-dkg`
   - Workflow filename: `publish.yml`
   - Environment name: leave blank
   - Allowed actions: enable **`npm publish`** (leave `npm stage publish` enabled if shown)
3. Publish a new patch version (e.g. `0.1.2`) within **2 days**. A new trusted publisher expires if its first successful publish is not completed in that window. The first OIDC publish validates the configuration.
4. Confirm provenance came from the new tag, then delete the GitHub secret:

```bash
gh secret delete NPM_TOKEN --repo a-51-50/n8n-nodes-origintrail-dkg
```

5. Delete the temporary bypass-2FA token on npmjs.com → Access Tokens.
6. Recommended hardening: Package → Settings → **Publishing access** → **Require two-factor authentication and disallow tokens** → Update Package Settings.

The workflow is already prepared for this:

- `permissions.id-token: write` and `contents: read`.
- `npm publish --provenance --access public`; npm automatically uses OIDC when a trusted publisher exists.
- Until OIDC is validated, the step falls back to `NODE_AUTH_TOKEN` from the `NPM_TOKEN` secret.
- Node 24, which satisfies npm CLI `11.5.1+` / Node `22.14+`.
- The publish step skips an already-published version, so a re-run cannot fail on a duplicate.
- The scan step retries for up to six minutes, avoiding npm's new-version propagation delay.

After the first successful OIDC publish, remove the `NODE_AUTH_TOKEN` environment variable and the `npm config set` fallback from the workflow.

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
