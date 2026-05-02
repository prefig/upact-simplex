# @prefig/upact-simplex

A SimpleX Chat adapter for the [upact](https://github.com/prefig/upact) identity port. Wraps a SimpleX local daemon connection behind upact's `Upactor` contract. SimpleX is a pre-conforming substrate (anonymous unidirectional queues, no centralised user records, no email, no recovery), so the adapter is mostly type translation rather than active enforcement.

## Install

```sh
npm install @prefig/upact-simplex @prefig/upact
```

The adapter package is Apache-2.0. It depends only on the `SimpleXClient` interface defined here, not on the [`simplex-chat`](https://www.npmjs.com/package/simplex-chat) package directly. Concrete `SimpleXClient` implementations that wrap `simplex-chat` are the consumer's responsibility; their AGPL-3 obligation does not propagate to this package.

## Usage

```ts
import { createSimpleXAdapter } from '@prefig/upact-simplex';

// `client` implements the SimpleXClient interface exported from this
// package — typically a thin wrapper around the simplex-chat package.
const port = createSimpleXAdapter(client);

const upactor = await port.currentUpactor(request);
if (upactor) {
  // The active SimpleX profile is loaded.
}
```

The adapter is **per-instance**, not per-request: the consumer establishes the daemon connection once and passes the `SimpleXClient` to the factory. The SimpleX daemon is single-tenant per process — only one active user at a time — so applications should run at most one adapter per daemon.

`userToUpactor` and `capabilitiesFromUser` are also exported for consumers that want to derive an `Upactor` from a `User` without going through the port surface.

## Conformance statement

Per upact §10:

| Item | Value |
|---|---|
| Spec version | upact v0.1 |
| Substrate | SimpleX Chat (local daemon, anonymous unidirectional queues) |
| Self-declared capabilities | `[]` (empty set, unconditional) — the substrate's `messaging` and `p2p_matching` affordances are real but live outside the port for v0.1 (no shipped consumer branches on them; see SPEC.md §5 and CONTRIBUTING.md audit). Applications that want those affordances reach the SimpleX SDK directly, which is a transparent substrate coupling visible in `package.json`. |
| Threat model | Anonymous / pseudonymous coordination. The substrate has no centralised user records; queues are anonymous and per-direction-keyed. Suitable for deployments where the absence of substrate-side identity material is the load-bearing privacy property. |
| Channel-bound operations | Deferred to v0.2 per upact §5.3 (channel operations are explicitly outside the spec's scope). |
| `currentUpactor` substrate behaviour | Throws `SubstrateUnavailableError` (imported from `@prefig/upact`) on daemon-down rather than returning `null`. Returning `null` would conflate "no active user" (logged-out) with "daemon unreachable" (infrastructure outage). Consumers that don't distinguish let the error propagate; consumers that want an outage-specific UI catch the type. Permitted at the port level: `currentUpactor`'s normal-flow return type remains `Promise<Upactor \| null>`, and the typed error class is the channel for substrate-availability failures. |
| `issueRenewal` substrate behaviour | Detects id rotation. If the freshly-read user has a derived `id` different from `identity.id` (because the user re-imported a profile or re-keyed), returns `null` (renewal-refused). Diverges from `@prefig/upact-supabase`, which always renews the cookie holder regardless of the passed identity. Application code that assumes parity must handle the divergence. |
| `display_hint` provenance | `User.localDisplayName`, trimmed. **Rejected** when matches an email pattern (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`) per upact §4.2 MUST NOT — display hints must not be email addresses. The petname is client-local in SimpleX (never propagated through the substrate), so an email-shaped value here would be self-imposed. |
| `Session` opacity | Sessions are produced by `createSession` from `@prefig/upact`. Opacity is centralised in the upact runtime kernel and verified by sixteen-vector reflection test at `tests/back-channel.test.ts`. |
| `AuthError` vocabulary | Port-level codes, unified with the other v0.1 adapters: `credential_invalid`, `credential_rejected`, `substrate_unavailable`, `identity_unavailable`, `rate_limited`, `auth_failed`. Substrate detail is not propagated verbatim into `AuthError.message`. |
| Single-profile-loaded daemon | Single-tenant per process. Two adapter instances against one daemon share state — the second `authenticate` stomps the first. Applications must not run two adapters per daemon. |
| Identifier source | `User.agentUserId` (UUID local to the agent DB), hashed with SHA-256 to a 32-character hex prefix. Per upact §7.3 — the `id` is opaque to the application and not reversible to substrate identifiers without daemon-DB access. |
| Adapter pattern caveat | The `SimpleXClient` interface is SimpleX-substrate-specific; it is **not** a generalisable cross-adapter pattern. Each adapter takes substrate state in whatever shape its substrate's read interface requires. See [`upact/docs/adapter-shapes.md`](https://github.com/prefig/upact/blob/main/docs/adapter-shapes.md). |
| SHOULD-clause deviations | None at the port level. `currentUpactor`'s typed-error throw is permitted (see row above); `issueRenewal`'s id-rotation refusal is substrate-specific behaviour, not a port-level deviation. |

The deprecated alias `userToIdentity` is retained for v0.1.x backwards compatibility and will be removed in v0.2. New code should use `userToUpactor`.

## Status

v0.1.0. Breaking changes between v0.x revisions are permitted; v1.0 marks the first stable version.

## Licence

Apache-2.0.
