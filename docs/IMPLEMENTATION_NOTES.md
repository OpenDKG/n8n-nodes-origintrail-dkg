# Implementation Notes (read before coding)

These are the four subtle points from the spec review, plus the code locations that already implement the skeleton.

## 1. Identity cache is per execution, never global

`DkgClient` caches `identity()` **per client instance**. The node creates a new client inside each `execute()` call, so two n8n credentials (two nodes or two agent tokens) cannot share an identity.

- Do **not** add a module-level `let cachedAgentAddress`.
- If you later cache across executions, key it by `baseUrl + SHA-256(token)`, use a passive expiry check on read, and never use `setInterval` (the n8n scanner flags it).
- Working Memory queries must pass `agentAddress`; `Recall Memory` and `Inspect Asset` already do.

## 2. `published` is handled defensively

`nodes/OriginTrailDkg/lib/state-machine.ts` classifies a VM-published asset as `published` and `planStage()` rejects it with a clear message. There is **no VM write route** anywhere in the node.

- Do not add `vm/publish` to v0.1.0.
- If a workflow encounters a published asset, fail with guidance: use a new KA or wait for Round 2.
- The output envelope keeps `ual: null` and `round2PromotionReady: true` for the future.

## 3. `sealAfterWrite` defaults to true; E2E tests cover both

- `Stage Finding` defaults `sealAfterWrite` to **true**, so a Curator approval can bind to a `merkleRoot` immediately.
- In the E2E test, explicitly run `sealAfterWrite: false` first to exercise a separate finalize, then run `sealAfterWrite: true`.
- If a workflow approves a share, the asset must be finalized (or the approval must bind to a content hash). Do not approve an unsealed draft and call `swm/share` as if the merkle root were known.

## 4. n8n version documentation is tied to Step 1

Do not hardcode “n8n 2.x” in one place and “n8n 3.0” in another. After `npm run dev` in Step 1, record the exact version in `docs/COMPATIBILITY.md` and use that version in the README and test notes.

- Node.js 24+ is the current development requirement.
- n8n 3.0 uses Docker/Podman for `n8n-node dev`; use `--external-n8n` when running n8n yourself.
- `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE` is legacy (removed in n8n 1.85.0); current n8n uses `usableAsTool: true`.

## Extra correctness notes

### Share matrix

`nodes/OriginTrailDkg/lib/share-matrix.ts` classifies the share response. The important distinctions:

- `swmShared: true` + no nested errors = success.
- `swmShared: true` + `catalogHandoff.state: "pending"` = success, but return `handoffPending` and poll the recovery job.
- `409 existingJobId` = poll; do not resend.
- `503` with `recoveryState` / `recoveryJobId` / `recoveryStatusUrl` = poll; do not replay.
- `PROMOTE_RETRYABLE_FAILURE` = retry the same asset after the prerequisite recovers; never create a replacement.
- `PROMOTE_POST_COMMIT_FAILURE` = do not replay; observe the recovery job.
- `KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE` is **422**, not 503; configure the signer and retry the same sealed asset.

`jobCreated` is a publish field; do not use it for share. Use the share-specific fields above.

`runShare` implements the matrix: it polls `existingJobId`/`recoveryJobId`, retries only `retry_same_asset` with bounded backoff, treats `post_commit_repair` as a committed `handoffPending` result, and attempts `share-jobs/reconcile` when the HTTP outcome is unknown. It never creates a replacement KA.

### Lifecycle state machine

`nodes/OriginTrailDkg/lib/state-machine.ts` handles:

- missing/404 → create
- open WM draft → write
- sealed WM draft → reject; do not append
- shared SWM → pull-from only when `updateMode: "pull_and_update"`; otherwise fail
- published VM → reject; no VM write
- discarded → create

`create` is idempotent and can return `alreadyExists`; it is not a 409 duplicate error.

### Working Memory queries

`POST /api/query` with `view: "working-memory"` requires `agentAddress`. The client passes it from the credential identity. Do not drop it when refactoring.

### Finalize signer: use a custodial agent token

The node-admin token’s `/api/agent/identity` returns a peer identity, not an EVM agent. `wm/finalize` then falls back to the publisher and can fail with:

```text
signAuthorAttestationAsPublisher: failed to resolve a signer for 0x...
```

The working flow is:

1. With the node-admin token, `POST /api/agent/register` `{ name, framework }`.
2. Use the returned `authToken` as `DKG_TEST_AUTH_TOKEN` (or in the n8n credential).
3. Create the test Context Graph with that agent token.

`scripts/setup-test-agent.mjs` automates this and writes the gitignored `test/integration/.env.local`. Never use the node-admin token as the agent token in tests.

### `/api/memory/search`

The local 10.0.26 skill does **not** document it, but the route exists on the node. Treat it as a capability probe: try it, and fall back to the lexical SPARQL query when it returns 404 or an unexpected shape. Label the result `dkg-memory-search` or `sparql-lexical-fallback`; never call the SPARQL fallback semantic.

### SPARQL response shape

The DKG `/api/query` endpoint returns `{ "result": { "type": "bindings", "bindings": [{ "s": "...", "p": "...", "o": "..." }] } }` — cells are plain strings, not SPARQL-JSON `{ type, value }` objects. `extractBindings` accepts both shapes; keep that dual handling when changing the client.

### Recall keyword matching

`buildKeywordQuery` tokenizes free text, drops common stopwords, and ORs `CONTAINS` filters (max 8 tokens). A single keyword still works; the whole phrase is the fallback when every token is a stopword. The demo uses `Curator` to return one precise binding.
