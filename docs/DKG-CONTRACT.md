# DKG v10 Contract Used by This Node

This is the sanitized contract summary. The full installed skill is pulled with `npm run discover` and is gitignored because it contains environment-specific node data.

## Discovery result

- Local node discovered: **v10.0.26**, edge role.
- The local `/.well-known/skill.md` does **not** mention `/api/memory/search`, `catalogHandoff`, `PROMOTE_POST_COMMIT_FAILURE`, `KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE` or `finalize-guarded`.
- Those recovery fields are documented in the newer 10.1.x docs. The client therefore treats them as optional: it handles them when present and degrades to a clear error when an older node returns an unknown shape.

## Lifecycle routes

| Operation | Route | Body |
|---|---|---|
| Identity | `GET /api/agent/identity` | — |
| Register agent | `POST /api/agent/register` | `{ name, framework?, publicKey? }` (node-admin token); returns `agentAddress` + `authToken` |
| Create WM draft | `POST /api/knowledge-assets` | `{ contextGraphId, name }` |
| Write quads | `POST /api/knowledge-assets/{name}/wm/write` | `{ contextGraphId, quads: [{ subject, predicate, object }] }` |
| Finalize / seal | `POST /api/knowledge-assets/{name}/wm/finalize` | `{ contextGraphId }` |
| Share to SWM | `POST /api/knowledge-assets/{name}/swm/share` | `{ contextGraphId, entities: "all" }` |
| Share async | `POST /api/knowledge-assets/{name}/swm/share-async` | `{ contextGraphId }` |
| Share job | `GET /api/knowledge-assets/swm/share-jobs/{jobId}` | — |
| Reconcile | `GET /api/knowledge-assets/swm/share-jobs/reconcile` | — |
| Pull from SWM/VM | `POST /api/knowledge-assets/{name}/wm/pull-from` | `{ contextGraphId, layer: "swm" \| "vm", onConflict: "reject" \| "replace" }` |
| Discard | `POST /api/knowledge-assets/{name}/wm/discard` | `{ contextGraphId }` |
| Inspect | `GET /api/knowledge-assets/{name}?contextGraphId=...&agentAddress=...` | — |
| Query | `POST /api/query` | `{ contextGraphId, view, agentAddress, includeSharedMemory, sparql }` |
| Memory search | `POST /api/memory/search` | Probe; optional `{ query, limit }` |

`agentAddress` is required for `view: "working-memory"`. String literals in quads include RDF quotes, e.g. `"\"Atlas\""`.

## Share success and recovery

A share succeeds only with `swmShared: true` and no nested errors. A pending `catalogHandoff` is a success; poll the recovery job. A 200 without `swmShared: true` is not success.

| Signal | Behavior |
|---|---|
| `409` + `existingJobId` | Poll the existing job; do not resend. |
| `503` + `recoveryState: "pending"` / `recoveryJobId` / `recoveryStatusUrl` | Poll the recovery job; no replay. |
| `503` + `PROMOTE_RETRYABLE_FAILURE` / `retryable: true` | Retry the same asset after the prerequisite recovers; respect `Retry-After`. |
| `PROMOTE_POST_COMMIT_FAILURE` | Do not replay; observe the recovery job. |
| `422` + `KA_SHARE_INVENTORY_SIGNER_UNAVAILABLE` | Configure the signer; retry the same sealed asset. |
| Unknown | Inspect the KA and job; do not blind-retry. |

Do not re-write or re-finalize an empty draft to recover a share. Re-invoke `swm/share` with the same Context Graph and KA name; the route can resume.

## Limits

- 10 MB HTTP body cap.
- 4 MiB SWM gossip cap; split large Knowledge Assets.
- SWM is TTL-bounded and gossip-replicated; deleting locally does not retract copies from peers.
