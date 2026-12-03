# Changelog

All notable changes to this project will be documented in this file.

## [0.1.1] - 2026-12-03

### Changed

- Release workflow publishes with npm Trusted Publishing (OIDC) instead of a long-lived token.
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
