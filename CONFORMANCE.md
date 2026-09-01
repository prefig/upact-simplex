# Conformance: @prefig/upact-simplex

**Spec version:** upact v0.3
**Package version:** 0.3.0
**Date:** 2026-09-01

## Substrate

SimpleX Chat daemon — a local IPC process exposing a JSON command API. Pre-conforming substrate: the SimpleX local profile carries `localDisplayName`, `agentUserId` (UUID), and a handful of status flags. There is no central directory; profiles are application-scoped and anonymous. The adapter is thin — mostly type translation.

## Threat model

Anonymous / pseudonymous coordination. The SimpleX substrate has no central directory and uses anonymous unidirectional queues. The substrate's natural shape is already aligned with upact's privacy minima. This adapter is appropriate for deployments where pseudonymity is a requirement and correlation across sessions is undesirable.

## Capabilities self-declared

`[]` — no capabilities declared for v0.1.

The SimpleX substrate affords messaging (`sendMessage`, `receiveMessage`) and peer-to-peer matching. Neither is surfaced through the upact port at v0.1: no shipped consumer gates on a `messaging` or `p2p_matching` capability check. Per the minimum-viable discipline (CONTRIBUTING.md), capabilities land when a concrete consumer surfaces them.

## AuthError mapping table

| Substrate error | AuthErrorCode |
|---|---|
| `DaemonError { kind: 'unreachable' }` | `substrate_unavailable` |
| `DaemonError { kind: 'not-found' }` | `identity_unavailable` |
| `DaemonError { kind: 'rejected' }` | `credential_rejected` |
| `DaemonError { kind: 'invalid-profile' }` | `credential_invalid` |
| `DaemonError { kind: 'unknown' }` | `auth_failed` |
| Unknown error | `auth_failed` |
| Malformed substrate User (no `agentUserId`) | `auth_failed` |

## Session opacity

This adapter uses `createOpaqueSession` from `@prefig/upact/internal` for Session construction. The session carries no stored association to substrate state: this adapter never recovers state from a session, so it keeps no session-to-value map. Substrate state lives on the daemon connection (`SimpleXClient`) held in factory closure. A foreign or fabricated session is meaningless to any adapter instance and behaves as unknown.

## Adapter back-channel closure

This adapter passes a sixteen-vector reflection test at `tests/back-channel.test.ts`. Sentinel values for `__internalToken`, `__socketPath`, and `__profileData` on a mock `SimpleXClient` are verified unreachable through all standard reflection vectors and cast access to `client`, `simpleXClient`, `_client`.

## Deviations from SHOULD clauses

None.

## Identifier derivation

`Upactor.id` is derived from `user.agentUserId` (a UUID string) via `SHA-256(agentUserId).slice(0, 32)` — the first 32 hex characters of the SHA-256 digest. The derivation is deterministic per `agentUserId` (stable across sessions for the same profile) and not reversible from the application layer. The hash is implemented with the Web Crypto API (`crypto.subtle.digest`).
