# Contributing

## Setup

```bash
npm install
npm run discover          # pulls /.well-known/skill.md from DKG_TEST_NODE_URL
npm run build
npm test
npm run lint
```

Use Node.js 24+. For a live DKG node, prefer a dev/testnet node and a disposable Context Graph. Do not run write/share tests against mainnet.

## Before opening a PR

- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` passes (warnings should be understood).
- [ ] `npm run build` passes.
- [ ] `npm test` passes.
- [ ] `npm run test:setup` + `npm run test:integration` pass against a disposable dev/testnet node (or the live suite is intentionally skipped). The test uses a custodial agent token, not the node-admin token.
- [ ] `npx @n8n/scan-community-package .` passes locally.
- [ ] The registry entry validates with `OriginTrail/dkg-integrations` `scripts/validate.mjs` and `scripts/security-checks.mjs`.
- [ ] `docs/PUBLISHING.md` is current: `0.1.1` is published with provenance; Trusted Publishing (OIDC) is a tracked follow-up and does not block the registry PR.
- [ ] No token, Context Graph secret, peer ID or generated `docs/dkg-skill.md` is committed.
- [ ] The design brief and README are updated if behavior changed.

## Scope

Round 1 is Working Memory and Shared Working Memory only. Do not add `vm/publish`, `verifiable-memory` views, on-chain/TRAC flows, TrueSeal, Dify or Mem0.

`swm/share` is Curator authority. Keep it explicit, fail closed, and never auto-share.

## Code layout

- `nodes/OriginTrailDkg/OriginTrailDkg.node.ts` — one programmatic node, `usableAsTool: true`.
- `nodes/OriginTrailDkg/lib/` — zero-dependency client, quads, lifecycle, share matrix, provenance.
- `test/` — Vitest unit tests.
- `scripts/discover.mjs` — live contract discovery.
- `registry/` — the entry to copy into the registry fork.
- `docs/` — design brief, contract, registry and implementation notes.
