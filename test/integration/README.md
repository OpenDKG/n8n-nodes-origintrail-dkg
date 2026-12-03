# Live Integration Test

This suite is **skipped by default**. It runs writes and a SHARE, so it must point at a disposable dev/testnet DKG node and a disposable Context Graph.

## Quick start (recommended)

On a disposable dev node with a node-admin token available:

```bash
DKG_TEST_NODE_URL=http://127.0.0.1:19200 \
DKG_ADMIN_TOKEN=<node-admin token> \
npm run test:setup
```

`test:setup`:

1. calls `POST /api/agent/register` and creates a **custodial agent** (the node holds its signing key);
2. creates a curated Context Graph with that agent token;
3. writes `test/integration/.env.local` (gitignored) with the agent token, node URL, CG ID and `DKG_TEST_ALLOW_WRITES=true`.

Then run:

```bash
npm run test:integration
```

The test loads `.env.local` automatically. The agent token is never printed.

## Why this flow

The node-admin token resolves to a peer identity, not an EVM agent. `wm/finalize` needs a registered local agent signer; using the admin token produces:

```text
signAuthorAttestationAsPublisher: failed to resolve a signer for 0x...
```

Registering a custodial agent and using its `authToken` gives the node a local signing key. Do not put the admin token in the test env.

## Manual environment

If you do not use `test:setup`:

```bash
DKG_TEST_NODE_URL=http://127.0.0.1:19200
DKG_TEST_AUTH_TOKEN=<agent-scoped token>
DKG_TEST_CG_ID=<curated Context Graph ID created by that agent>
DKG_TEST_ALLOW_WRITES=true
DKG_TEST_KA_PREFIX=n8n-e2e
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
