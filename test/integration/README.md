# Live Integration Test

This suite is **skipped by default**. It runs writes and a SHARE, so it must point at a disposable dev/testnet DKG node and a disposable Context Graph.

## Required environment

```bash
DKG_TEST_NODE_URL=http://127.0.0.1:19200
DKG_TEST_AUTH_TOKEN=<agent-scoped token>
DKG_TEST_CG_ID=<disposable Context Graph ID>
DKG_TEST_ALLOW_WRITES=true
```

Optional:

```bash
DKG_TEST_KA_PREFIX=n8n-e2e
```

`DKG_AUTH_TOKEN` is accepted as a fallback for `DKG_TEST_AUTH_TOKEN`.

## Run

```bash
npm run test:integration
```

## What it covers

1. `GET /api/agent/identity`
2. Create WM draft
3. Write schema.org/PROV-O quads
4. Finalize / seal and verify a merkle root
5. Share WM to SWM and verify `swmShared: true`
6. Inspect the lifecycle descriptor
7. Query Shared Working Memory
8. Pull the shared asset into a new WM draft
9. Write an update, finalize, discard

## Safety

- Never set `DKG_TEST_ALLOW_WRITES=true` against mainnet or a shared production node.
- The test attempts to discard its WM draft, but a SHARE leaves a gossip-replicated SWM copy until the Context Graph TTL expires.
- Use a dedicated Context Graph and a dedicated agent token.
- The local node on port 9320 is mainnet-base; it is not a valid target for this suite.
