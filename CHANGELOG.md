# Changelog

All notable changes to this project will be documented in this file.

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
