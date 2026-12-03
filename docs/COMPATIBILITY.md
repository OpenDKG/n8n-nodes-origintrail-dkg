# Compatibility

## Runtime and toolchain

- **Node.js: 24+** (current n8n node development requirement).
- **n8n:** the exact version pulled by `npm create @n8n/node@latest` / `n8n-node dev` in Step 1. Record it here after the first successful `npm run dev`:
  - n8n version: `<fill in>`
  - Node version: `<fill in>`
  - Docker/Podman or external n8n: `<fill in>`
- n8n 3.0 no longer supports npm installations for the n8n server itself; `n8n-node dev` uses Docker/Podman. Use `--external-n8n` if you run n8n yourself.

## DKG

- Basic lifecycle: tested against a v10.0.x node (local discovery was 10.0.26).
- Advanced share recovery (`catalogHandoff`, `PROMOTE_POST_COMMIT_FAILURE`, `KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE`): documented in 10.1.x. The client handles them when present and degrades to a clear error on older nodes.
- `requiresDkgNodeVersion` in the registry entry is `>=10.0.0`. If you require the advanced recovery fields, bump it to `>=10.1.0`.
- No Verifiable Memory writes in v0.1.0.

## Test node

The local node on port 9320 is a mainnet-base edge node with the publisher disabled. Use a **dev/testnet** node and a test Context Graph for integration tests. Do not run write/share tests against mainnet.

The live suite is `test/integration/live.test.ts`; it is skipped unless `DKG_TEST_NODE_URL`, `DKG_TEST_AUTH_TOKEN`, `DKG_TEST_CG_ID` and `DKG_TEST_ALLOW_WRITES=true` are set. Run it with `npm run test:integration`.
