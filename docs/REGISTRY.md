# Registry Submission

The pre-filled entry is `registry/n8n-nodes-origintrail-dkg.json`.

Before opening the PR, the package must be published to npm (done: `0.1.1` with provenance). Trusted Publishing (OIDC) is a follow-up hardening item and does not block the registry PR; see [`PUBLISHING.md`](PUBLISHING.md).

## Steps

1. Fork `https://github.com/OriginTrail/dkg-integrations`.
2. Copy the entry to `integrations/n8n-nodes-origintrail-dkg.json`.
3. Confirm or update:
   - maintainer, repository, design-brief and demo URLs (already set for `a-51-50`)
   - `commit` with the full 40-character release SHA
   - the npm version in `security.notes` with the published version
4. Run the registry validators from the fork:

```bash
npm install
node scripts/validate.mjs integrations/n8n-nodes-origintrail-dkg.json
node scripts/security-checks.mjs integrations/n8n-nodes-origintrail-dkg.json
```

The entry is expected to pass with **0 errors / 0 warnings**. It was validated locally with the schema and scripts at the time of scaffolding.

5. Open a PR titled `Add OriginTrail DKG for n8n`, tagged `cfi-dkgv10-r1`.
6. Include the design brief, demo link, security notes and the 6-month maintenance commitment.

## Why `install.kind: "manual"`

n8n community nodes are installed through the n8n UI or the n8n user folder, not as a global npm binary. The registry’s `manual` kind is the honest distribution model.

`security-checks.mjs` skips npm checks for `manual` entries. Compensate by putting the npm package/version and provenance URL in `security.notes` and the PR description, and by running:

```bash
npx @n8n/scan-community-package n8n-nodes-origintrail-dkg@<version>
```

## Why `networkEgress` and `credentialsHandled` are empty

- The only endpoint is the operator-configured DKG node (local or remote). The schema treats the DKG node as the integration endpoint; the note explains the remote possibility. There is no other egress.
- The schema explicitly says not to list the DKG auth token in `credentialsHandled`; it is stored in n8n Credentials. No third-party credentials are handled.

## Why `writeAuthority` has only six entries

`writeAuthority` is for mutating endpoints. `POST /api/query`, `GET /api/agent/identity`, `GET /api/knowledge-assets/{name}` and share-job reads are read-only and are documented in `security.notes`.

The only Curator-authority operation is `POST /api/knowledge-assets/{name}/swm/share`; it is marked `[Curator SHARE]` and is gated by the approval workflow.
