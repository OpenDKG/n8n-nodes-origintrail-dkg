# Compatibility

## Runtime and toolchain

- **Node.js: 24+** (current n8n node development requirement).
- **n8n:** verified with n8n **2.50.6** (external npm install), Node **24.14.1**.
  - Dev mode: `n8n-node dev --external-n8n` with `N8N_DEV_RELOAD=true`.
  - Runtime check: the node appears in the n8n panel as **OriginTrail DKG** with all 12 actions (Agent Memory, Graph Query, Knowledge Asset Lifecycle).
  - GitHub Actions CI (Node 24) passes lint, typecheck, build, unit tests and the local n8n package scan.
- n8n 3.0 no longer supports npm installations for the n8n server itself; `n8n-node dev` uses Docker/Podman. Use `--external-n8n` if you run n8n yourself.

## DKG

- Basic lifecycle: verified against a v10.0.27 node (mock chain, managed Oxigraph). The installed skill discovery was 10.0.26.
- Advanced share recovery (`catalogHandoff`, `PROMOTE_POST_COMMIT_FAILURE`, `KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE`): documented in 10.1.x. The client handles them when present and degrades to a clear error on older nodes.
- `requiresDkgNodeVersion` in the registry entry is `>=10.0.0`. If you require the advanced recovery fields, bump it to `>=10.1.0`.
- No Verifiable Memory writes in v0.1.0.

## Test node

The local node on port 9320 is a mainnet-base edge node with the publisher disabled. Use a **dev/testnet** node and a test Context Graph for integration tests. Do not run write/share tests against mainnet.

The live suite is `test/integration/live.test.ts`; it is skipped unless `DKG_TEST_NODE_URL`, `DKG_TEST_AUTH_TOKEN`, `DKG_TEST_CG_ID` and `DKG_TEST_ALLOW_WRITES=true` are set.

Verified live on **DKG 10.0.27**, mock chain `31337`, managed Oxigraph on `7878`, API on `19200`:

- `npm run test:setup` registered a custodial agent and created a curated Context Graph.
- `npm run test:integration` passed the full WM → finalize → SWM → pull → update → discard lifecycle.

Use the **agent token** returned by `POST /api/agent/register`, not the node-admin token. The admin token resolves to a peer identity and cannot sign the author attestation at finalize. `test:setup` handles this and writes the gitignored `test/integration/.env.local`.

### Node UI shows “Node unavailable”

The dashboard injects the first auth token it finds. If `auth.token` still contains its comment line, or `config.auth.tokens` contains that comment, the UI injects `# DKG node API token...` and `/api/status` fails with a warning like:

```text
[dkg-ui] /api/status unreachable (timeout/5xx/network) — falling back to demo (mock) data.
```

Fix:

1. `auth.token` should contain only the token line (no `#` comment).
2. `config.auth.tokens` should be `[]` or contain only real tokens, never the comment.
3. Restart the daemon and hard-reload the UI with a cache-busting query.

`dkg auth rotate` writes the comment line again; repeat this check after a rotation.
