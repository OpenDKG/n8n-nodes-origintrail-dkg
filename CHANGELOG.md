# Changelog

All notable changes to this project will be documented in this file.

## [0.1.2] - 2026-12-03

### Fixed

- `Default Context Graph ID` from credentials now actually applies when the node's Context Graph ID field is left empty.
- `Stage Finding` now passes `agentAddress` when inspecting existing Working Memory drafts.
- `Recall Memory` now honors `Simplify: false` by returning the raw DKG response alongside `hits`, and aligns its default `limit` fallback (`50`) with the node parameter default.
- `Write Quads` now rejects empty quad lists and quads with an empty or whitespace-only `object`.
- `Execute Query` only sends `includeSharedMemory` for `working-memory` views.
- Shipped starter workflows (`examples/stage-finding.json` and `examples/working-memory-to-shared-memory.json`) now use the published community node type `n8n-nodes-origintrail-dkg.originTrailDkg` and omit local dev-instance export metadata.
- Codex metadata (`OriginTrailDkg.node.json`) now uses the full `n8n-nodes-origintrail-dkg.originTrailDkg` identifier.

### Changed

- Narrowed npm package `files` to `dist/credentials` and `dist/nodes`, reducing the published tarball from ~3.1 MB to ~31.5 kB.
- Replaced the placeholder monochrome circle SVG with a high-contrast OriginTrail knowledge-graph node icon (light and dark variants).
- Added unit tests covering credential fallback, `agentAddress` on stage inspect, `simplify: false`, and quad validation (60 unit tests total).

## [0.1.1] - 2026-12-03

### Added

- Demo walkthrough video and screenshots for the Working Memory → Shared Working Memory → recall flow.

### Fixed

- Recall and Graph Query now preserve flat string bindings returned by the DKG SPARQL endpoint; previously they appeared as empty objects.
- Free-text recall tokenizes the query and matches any keyword instead of the whole phrase.

### Changed

- Release workflow is OIDC-ready and falls back to `NPM_TOKEN` until Trusted Publishing is configured.
- Publish step skips an already-published version, and the package scan retries while npm propagates a new release.
- README status and package repository metadata updated for the public npm release.

## [0.1.0] - 2026-12-03

### Added

- Initial standalone scaffold for the OriginTrail DKG v10 n8n community node.
- Credential type `originTrailDkgApi` with base URL, bearer token and default Context Graph.
- Agent-first surfaces: Stage Finding, Recall Memory, Share to Team.
- Advanced Knowledge Asset lifecycle operations.
- Zero-dependency DKG HTTP client, lifecycle state machine, share recovery matrix, quad builder and provenance envelope.
- Unit tests for quads, lifecycle planning, share classification and provenance.
- Discovery script for `/.well-known/skill.md`.
- Share to Team now polls existing/recovery jobs, retries only retryable failures, reconciles unknown outcomes, and treats post-commit repair as a committed handoff.
- Live lifecycle integration harness and `test:setup` custodial-agent bootstrap.
- Verified live against DKG 10.0.27 (mock chain, managed Oxigraph, curated Context Graph).
- Registry entry draft and bounty documentation skeleton.
