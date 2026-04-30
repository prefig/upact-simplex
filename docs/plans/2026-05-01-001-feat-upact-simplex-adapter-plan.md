---
title: 'feat: ship @prefig/upact-simplex — SimpleX-backed reference adapter for upact'
type: feat
status: active
date: 2026-05-01
deepened: 2026-05-01
---

# feat: ship @prefig/upact-simplex — SimpleX-backed reference adapter for upact

**Target repo:** `prefig/upact-simplex` (new local repo, sibling to `prefig/upact` and `prefig/upact-supabase`).

## Overview

Implement a SimpleX-backed adapter that conforms to the upact `IdentityPort`. SimpleX is a pre-conforming substrate per `~/prefig/upact/docs/adapter-shapes.md`: no user identifiers exposed, anonymous unidirectional queues, profile-local identity. The adapter is mostly type translation, not architectural enforcement — exactly the thinner-adapter case the substrate-conformance distinction predicts.

This is the second concrete instance of the upact contract, after `@prefig/upact-supabase`. Three purposes:

1. **Stress-test the abstraction** with a substrate fundamentally different from Supabase (no email, no recovery, async identity, profile-based credentials, no service-role admin, single-tenant daemon). Surfaces decisions the Supabase adapter made implicitly that don't generalise.
2. **Set up the agnosticism test**: the user's articulated test is "spin up Dyad on upact-supabase, spin up Dyad on upact-something-else, prove the agnosticism." This adapter is the second substrate.
3. **Establish the cross-adapter conventions** that the upact spec v0.2 should canonicalise. The plan's deepening pass (five parallel research agents) surfaced ~30 findings; the load-bearing ones — port-level `AuthError.code` vocabulary, async-only port semantics, "branch on capability not provider," substrate-conformance-camp privacy assertions, capability-staleness handling — feed back into spec v0.2 and into this plan's "Cross-adapter pattern findings" list (System-Wide Impact section).

The plan includes a companion change to `@prefig/upact-supabase` (Companion Unit C1 below) to rename its `AuthError.code` vocabulary to the unified port-level set. Acceptable because neither adapter has been pushed publicly to a stable URL.

## Problem Frame

A spec with one adapter is one observation; the abstraction's shape is whatever that one adapter happened to be. SimpleX is the lowest-effort meaningful second observation:

- It's a mature production protocol, not vapourware.
- Its substrate is already aligned with upact's privacy minima (per the substrate-conformance distinction in `~/prefig/rebuild/docs/2026-04-30-identity-port-pattern.md`). The adapter is mostly type translation.
- The simplex-chat daemon exposes a language-agnostic control protocol, so a TypeScript adapter doesn't need a Python or Haskell bridge.
- The narrative is strong: "we built a port for an existing privacy-first protocol that already realises the disposition," rather than "we made up a contract and wrote one adapter for it."

The substrate's properties differ from Supabase across every axis the adapter-shapes sketch identifies:

| Property | Supabase | SimpleX |
|---|---|---|
| Identity-id source | `auth.users.id` UUID | Hash of local profile cryptographic key |
| Lifecycle.expires_at | Never set | Never set (cryptographic root doesn't expire) |
| Lifecycle.renewable | `'reauth'` | `'reauth'` (load profile from disk) |
| Substrate "user object" | Synchronous `User` record | Async daemon round-trip |
| Capabilities | `email`, `recovery` | `messaging`, `p2p_matching` |
| Service-role lookup | Available | Not available; SimpleX has no admin concept |
| Recovery semantics | Email-based | None — losing the profile = new identity |

(Companion document with full comparison: `~/prefig/upact/docs/adapter-shapes.md`.)

## Requirements Trace

- **R1.** `@prefig/upact-simplex` exports a `SimpleXUpactAdapter` class implementing upact `IdentityPort` per SPEC §6.
- **R2.** Adapter strips substrate fields per upact §7. SimpleX is pre-conforming; type-translation discipline rather than active stripping. The `User` shape is never surfaced; only the four port-defined fields appear on the returned `UserIdentity`.
- **R3.** Adapter returns capability set `{ messaging, p2p_matching }` when an active user is set; empty set otherwise. No `email`, no `recovery`.
- **R4.** Adapter declares `lifecycle.renewable: 'reauth'`, no `expires_at`.
- **R5.** Adapter is unit-tested with a mocked `SimpleXClient`. All four port operations covered. Privacy assertion: structural allowlist (`Object.keys` exact match) as the load-bearing test for this pre-conforming-camp adapter; `JSON.stringify` denylist as defence-in-depth.
- **R6.** `prefig/upact-simplex/README.md` includes a conformance statement per upact §10, documenting the `currentIdentity`-throws SHOULD-clause deviation, the `issueRenewal`-detects-rotation behaviour, and the single-profile-loaded daemon constraint.
- **R7.** A `SimpleXClient` interface is defined that the adapter takes at construction. Per-substrate, not generic. SimpleX-specific shape; not a cross-adapter convention.
- **R8.** The repo is initialised locally with an initial commit. No public push in v0.1; held for the joint code review.
- **R9.** Identifier (`UserIdentity.id`) is derived by hashing `agentUserId` (UUID); not the raw substrate id. Asserted by tests.
- **R10.** `display_hint` is sanitised: trimmed, omitted on empty, omitted when matches an email pattern (per upact §4.2 MUST NOT). Asserted by tests.
- **R11.** **Companion change to `@prefig/upact-supabase`:** rename `AuthError.code` values to the unified port-level vocabulary (`credential_invalid`, `credential_rejected`, `substrate_unavailable`, `identity_unavailable`, `rate_limited`, `auth_failed`). Both adapters land on the same vocabulary before either is pushed publicly. Tracked under "Companion changes" below.

## Scope Boundaries

**In scope:**
- Implementing all four `IdentityPort` operations on the adapter, even where no current consumer exercises them.
- Defining the `SimpleXClient` interface (the substrate-side seam).
- A reference implementation note for the `SimpleXClient` (or stub) — the actual daemon protocol details are deferred to implementation.
- Adapter unit tests with a mocked client.
- README with conformance statement.

**Out of scope:**
- Wiring the adapter into a Dyad deployment (separate plan; contingent on Dyad's capability-aware refactor surfaced by the substrate-assumption audit).
- Implementing or distributing the simplex-chat daemon. Consumers run their own.
- Channel-bound operations (e.g. a `MessagingChannel`). Deferred to v0.2 per upact §5.3.
- Public push to GitHub. Held until the joint `/ce:review` with upact-supabase + the spec passes.
- Convene-style `presence_renewal` capability. Different adapter; out of scope here.

## Context & Research

### Relevant Code and Patterns

**Pattern to mirror — `prefig/upact-supabase`:**
- Repo layout (`package.json`, `README.md`, `LICENSE`, `.gitignore`, `tsconfig.json`, `src/`, `tests/fixtures/`, `docs/plans/`)
- Source structure (`adapter.ts`, `capabilities.ts`, `identity-mapper.ts`, `index.ts`)
- Test structure (`tests/adapter.test.ts`, `tests/capabilities.test.ts`, `tests/identity-mapper.test.ts`, `tests/fixtures/*.ts`)
- Public surface (class + mappers + types re-exported from `@prefig/upact`)
- Conformance statement format in README
- Apache-2.0 licence
- vitest as test runner; TypeScript strict, ES2022, `noUncheckedIndexedAccess`

**Substrate model — `prefig/upact/docs/adapter-shapes.md`:**
- SimpleX adapter constructor takes a daemon client and a session store; identity is opaque app-scoped, derived from the local profile public-key hash; display_hint is the chosen petname (entirely client-local).
- Capabilities `{ messaging, p2p_matching }`; lifecycle `'reauth'` for the profile-preserved case.

**Spec — `prefig/upact/SPEC.md`:**
- §3 conformance, §4 UserIdentity shape, §5 capabilities, §6 operations, §7 privacy minima, §10 conformance statement.

### Institutional Learnings

- **Substrate-assumption audit** (`~/dyad.berlin/docs/research/2026-04-30-substrate-assumption-audit.md`): "a port is necessary but not sufficient for application portability." This adapter is the design-side test; the application-side capability-aware refactor is downstream and lives in a separate Dyad plan.
- **upact-supabase deepening pass** (`~/prefig/upact-supabase/docs/plans/2026-04-30-001-feat-upact-supabase-adapter-plan.md`): identified runtime Session opacity, `JSON.stringify` privacy assertion, normalised `AuthError` vocabulary, credential discriminator pattern. These should carry over but will need substrate-specific adjustments — that *is* the stress test.

### External References

- SimpleX Chat: https://simplex.chat — overview and rationale.
- The SimpleX whitepaper (linked from the project site) — substrate threat model and queue-based architecture.
- `simplex-chat` Node.js package (npm): the current TS client that embeds the core via N-API binding. AGPL-3 licensed.
- `@simplex-chat/types` (npm): auto-generated types from the bot API spec; usable as a peerDep without pulling in the AGPL core.
- SimpleX Chat CLI docs at `simplex-chat/docs/CLI.md`: the canonical reference for daemon control flags and commands.

### Substrate-side findings from research

- The SimpleX `User` shape is `{ userId: number; agentUserId: string; userContactId: number; localDisplayName: string; profile: LocalProfile; activeUser: boolean; activeOrder: number; ... }`. There is **no `publicKeyHash` field** at the user level — SimpleX deliberately has no global identity. The closest stable identifier is `agentUserId` (UUID local to the agent DB).
- Profile lifecycle commands over the daemon's WebSocket JSON-RPC: `apiListUsers`, `apiSetActiveUser(userId, viewPwd?)`, `apiCreateActiveUser(profile)`, `apiHideUser`. There is no first-class `unloadProfile` — closing the WS connection or hiding the user is the equivalent.
- Profile import/export is **not** exposed over WebSocket. It happens at the SQLite-DB-file level (`-d <prefix>` flag selects the DB pair). This affects the `import` credential kind: it can't be a daemon command at all, only a pre-connect file operation.
- The daemon is single-tenant: only one user (`activeUser`) is set at a time. Two `SimpleXUpactAdapter` instances against the same daemon share state — second `authenticate` stomps the first.
- AGPL-3 licensing on the daemon and on the Node.js client (`simplex-chat`) is non-trivial for downstream library consumers. The `@simplex-chat/types` package is the smaller surface and may avoid the AGPL footprint depending on how the adapter consumes it.

### Pattern reference: Convex's verb-shaped substrate seam

Convex (https://convex.dev) abstracts identity providers behind a verb-shaped contract rather than a noun-shaped client:

```ts
client.setAuth(
  fetchToken: () => Promise<string | null>,
  onChange: (isAuthenticated: boolean) => void,
): void;
```

The Convex client knows nothing about the auth provider. All it knows is: "give me a JWT when I ask, tell me when auth state changes." Provider-specific code lives in tiny per-provider hooks (`useAuthFromClerk`, `useAuthFromAuth0`) that translate provider APIs into the three-field interface. **Token issuance is provider-specific; token consumption is uniform.**

Lesson for the SimpleX adapter: the analogous boundary is daemon connection (host-specific) vs profile-as-identity (uniform). The plan adopts a hybrid: the constructor takes a connected `ChatClient` (mirrors upact-supabase's noun-shape), but lifecycle ownership stays with the consumer (Convex-pattern at the lifecycle layer).

### Cross-adapter best-practice findings (Passport.js, DID/VC, hexagonal-arch literature)

- **Don't standardise substrate-specific error codes across adapters.** Passport.js's 12-year precedent (~500 strategies) explicitly distinguishes *expected* failures (`fail(info, status)`) from *abnormal* errors (`error(err)`); each strategy passes substrate-shaped `info`. Lesson: standardise the failure-vs-error *category*, not substrate codes.
- **Async-only port semantics are non-negotiable for cross-substrate ports.** DID/VC ecosystem (DIF did-resolver, Universal Resolver) ships no sync convenience even when caching makes sync-mappable adapters locally available. Sync mappers are a private optimisation, never a public capability.
- **Substrate-client interfaces are per-substrate, not generic.** Universal Resolver, OCapN both reject generic substrate interfaces (they collapse to `request(method, params): Promise<unknown>` — type-erased and useless).
- **Privacy-assertion idioms differ by substrate-conformance camp.** Enforcement-camp adapters (Supabase) need `JSON.stringify` denylist tests (catches non-enumerable / getter / Symbol-keyed leaks). Pre-conforming-camp adapters (SimpleX) need structural-key allowlist tests (the substrate has nothing to leak; what matters is *not adding* upact-forbidden fields). Different invariants for different camps.
- **"Branch on capability presence, never on provider identity"** is the application-side rule. Currently in the upact `Capability` JSDoc; promote to normative SPEC text in v0.2 with worked examples now that two adapters exist.

## Key Technical Decisions

All decisions in /ce:plan 2026-05-01, deepened from research findings.

- **Apache-2.0 licence**, matching upact-supabase. Adapters are permissively licensed so any application (proprietary or copyleft) can adopt them. **Caveat:** the `simplex-chat` Node.js package is AGPL-3. If the reference `SimpleXClient` implementation depends on it, AGPL may propagate to consumers who bundle that implementation. Mitigation: the `SimpleXClient` interface is published Apache-2.0; the AGPL-3 reference implementation lives in a separate sibling package (or is documented as an optional dependency consumers can swap).
- **Adapter constructor takes a connected `ChatClient`-like client.** Mirrors upact-supabase's noun-shape (`SupabaseClient`). The adapter does not own the daemon connection lifecycle — the consumer establishes the connection and passes it in, mirroring Convex's "lifecycle is consumer's responsibility" boundary even though the surface is client-shaped not callback-shaped. The `SimpleXClient` interface is the substrate-side seam; a reference implementation (separate package) wraps `simplex-chat`'s native API.
- **`SimpleXClient` is per-substrate, not generic.** Adapter-shapes documents this; the research confirmed the precedent (Universal Resolver, OCapN both reject generic substrate-client interfaces — they collapse to type-erased lowest-common-denominator). Documented as a SimpleX-specific shape, NOT a cross-adapter convention.
- **Capability set: `{ messaging, p2p_matching }`** when a profile is loaded; empty otherwise. No `email`, no `recovery`. Per substrate semantics.
- **Capability staleness is substrate-specific.** SimpleX capabilities disappear the instant the profile unloads (a `messaging`-claimed identity becomes immediately unusable when the daemon's active-user changes). Supabase capabilities persist across logout. The conformance statement and adapter-shapes.md surface this as a Cross-adapter pattern finding: applications consuming the SimpleX adapter MUST re-check capability presence at use site, not snapshot at identity-load.
- **Lifecycle: `renewable: 'reauth'`, no `expires_at`.** Profiles are loaded from local disk on demand; the cryptographic root doesn't expire. Deployments that rotate queue addresses per cycle would emit `renewable: 'represence'` — a future variant; v0.1 ships only the `'reauth'` shape.
- **Credential type: `SimpleXCredential`** as a tagged union: `{ kind: 'load-profile'; userId: number; viewPwd?: string } | { kind: 'create-profile'; profile: LocalProfile }`. The kinds reflect what the SimpleX daemon actually exposes (`apiSetActiveUser(userId, viewPwd?)` and `apiCreateActiveUser(profile)`). A `kind: 'import'` shape was considered but **rejected**: SimpleX profile import is not a WebSocket command — it operates at the SQLite-DB-file level before the daemon connects. Import is a pre-connect concern, not an authenticate-call concern. Document this in the conformance statement.
- **Identifier source: `agentUserId` (UUID), hashed.** SimpleX deliberately has no global identity; there is no `publicKeyHash` field on `User`. The closest stable identifier is `agentUserId` (UUID local to the agent DB). The adapter derives upact's opaque `id` by hashing `agentUserId` with a deterministic prefix (e.g. `sha-256(agentUserId)`-hex-prefix-16). Per upact §7.3, the derivation is documented in the conformance statement and is not reversible to substrate identifiers without the daemon's local DB.
- **`display_hint` from local petname**, sourced from `profile.localDisplayName`. Trimmed; omitted when absent or empty. **Email-shape rejection:** if `localDisplayName` matches a basic email pattern (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), the adapter omits `display_hint` rather than passing it through. Per upact §4.2 MUST NOT — display hints must not be email addresses. Document the rejection rule in the conformance statement.
- **Async-only mapper**, no sync convenience export. Unlike upact-supabase, no synchronously-available substrate User equivalent — every identity construction requires a daemon round-trip. Documented in conformance statement. Confirms the cross-adapter finding from research: sync mappers are a private optimisation per substrate, never a public port-level pattern.
- **Same `OpaqueSubstrateSession` runtime opacity wrapper** as upact-supabase. The opacity token in `toJSON()` is `'[upact:simplex:session]'` (substrate-tagged) so serialisation diagnostics show which adapter produced the value, while still leaking nothing.
- **`AuthError` code vocabulary: port-level categories, not substrate codes.** Following the Passport.js precedent surfaced by best-practices research: standardise the failure *category*, not substrate-shaped codes. The unified vocabulary across all upact adapters (this plan introduces it; upact-supabase migrates in a companion change — see "Companion changes" below):
  - `credential_invalid` — credential shape was malformed (was `invalid_credential` on Supabase).
  - `credential_rejected` — credential reached the substrate but was rejected (was `invalid_grant` on Supabase; on SimpleX, profile keys validation failure or `apiSetActiveUser` rejection).
  - `substrate_unavailable` — substrate is unreachable or process-down (replaces SimpleX-specific `daemon_unavailable`; also replaces Supabase's `network` for the unreachable case).
  - `identity_unavailable` — substrate is reachable but the named identity doesn't exist (replaces SimpleX-specific `profile_not_found`).
  - `rate_limited` — substrate rate-limited the operation. SimpleX has no rate-limit semantics; emits this only if a downstream service (relay) returns a rate-limit response.
  - `auth_failed` — catch-all for unexpected substrate failure.
  Substrate detail goes in `AuthError.message` (free-form, may include substrate text if substrate text isn't sensitive) or in an opaque `cause` field. **Companion change:** upact-supabase's existing codes (`invalid_credential`, `invalid_grant`, `network`) need to be renamed before either adapter is pushed publicly. Tracked under "Companion changes to upact-supabase" below.
- **`currentIdentity` on daemon-down: throws a typed `DaemonError`.** Returning `null` would conflate "no profile loaded" (a logged-out user) with "infrastructure down" (an outage), hiding outages from consumers. The adapter throws a typed error so consumers can distinguish. **SHOULD-clause deviation** documented in conformance statement: per upact §6.2 the operation returns `UserIdentity | null`, but throws are a permitted substrate-specific quirk if documented.
- **`issueRenewal` detects id rotation.** If the freshly-read profile has a derived `id` different from `identity.id` (because the user re-imported a profile or re-keyed), the operation returns `null` (renewal-refused). Diverges from upact-supabase, which returns the cookie-holder regardless. Rationale: SimpleX's `'reauth'` semantics make id stability a real contract; surfacing rotation as renewal-refusal is more honest than silently rebinding to a different identity. Document as substrate-specific behaviour.
- **Single-profile-loaded daemon: documented constraint.** SimpleX is single-tenant per daemon process. Two `SimpleXUpactAdapter` instances against the same daemon share state — the second `authenticate` stomps the first. Document in JSDoc on the constructor and in the conformance statement: applications must not run two adapters against one daemon.
- **MessagingChannel deferred to v0.2.** Channel-bound operations are outside upact §5.3 scope. v0.1 declares the `messaging` capability; channel implementation follows when a real consumer drives the design. Parallel to the EmailChannel deferral on upact-supabase.
- **Privacy assertion idiom: structural allowlist (pre-conforming camp).** Best-practices research surfaced that enforcement-camp adapters (Supabase) and pre-conforming-camp adapters (SimpleX) have different privacy-test invariants. SimpleX's substrate has nothing to leak; the test that matters is `Object.keys(identity)` matches the four port-defined fields exactly. The Supabase-style `JSON.stringify` denylist still applies for defence-in-depth, but the load-bearing assertion shifts. Document as a port-level test convention.

## Open Questions

### Resolved During Planning

- **Substrate communication mechanism** → WebSocket JSON-RPC, via the `simplex-chat` Node.js package (which embeds the core via N-API). The `SimpleXClient` interface insulates the adapter from this choice; the reference implementation wraps `simplex-chat`.
- **Profile import semantics** → Not a `kind: 'import'` credential. SimpleX import is a SQLite-DB-file operation, pre-connect; not exposed over WebSocket. The credential discriminator covers `'load-profile'` (set active user) and `'create-profile'` (create + activate); import is the consumer's responsibility before constructing the adapter.
- **Identifier source** → `agentUserId` (UUID), hashed. SimpleX has no `publicKeyHash` field at the user level.
- **Capability set** → `{ messaging, p2p_matching }`. No email, no recovery.
- **Lifecycle mode** → `'reauth'`, no `expires_at`. v0.1 case; `'represence'` for rotation-aware deployments is a future variant.
- **Sync vs async mapper** → Async only. Confirmed by best-practices research (DID/VC ecosystem precedent).
- **Credential discriminator** → Tagged union, kinds `'load-profile'` and `'create-profile'`.
- **Display hint source** → `localDisplayName`, trimmed; omitted when empty; rejected when matches email pattern (per upact §4.2).
- **`AuthError` vocabulary** → Port-level categories, not substrate-specific codes. Companion rename of upact-supabase's codes is in scope for this plan.
- **`currentIdentity` on daemon-down** → Throws a typed `DaemonError`. SHOULD-clause deviation from §6.2's `null`-on-no-identity contract; documented in conformance statement.
- **`issueRenewal` id-rotation** → Detects rotation, returns `null`. Diverges from upact-supabase; documented as substrate-specific.
- **Single-profile-loaded constraint** → Documented in JSDoc and conformance statement. Two adapters against one daemon are not supported.
- **Privacy-assertion idiom** → Structural allowlist (`Object.keys` exact match) as the load-bearing assertion for pre-conforming substrates; `JSON.stringify` denylist as defence-in-depth.
- **Licence** → Apache-2.0 for the adapter package + interface; AGPL-3 for the reference `SimpleXClient` implementation that wraps `simplex-chat`. The two ship in separate packages so consumers can swap the implementation.
- **Repo namespace** → `prefig/upact-simplex` under the prefig GitHub org.
- **Public push** → Held until joint /ce:review with upact-supabase + spec passes. Companion AuthError rename to upact-supabase happens before either pushes publicly.

### Deferred to Implementation

- **Reference `SimpleXClient` implementation packaging.** Whether the AGPL-3 reference implementation lives in `prefig/upact-simplex/src/reference-client/` (same package, separate import path) or in a sibling `prefig/upact-simplex-reference-client` package. Deferred because it depends on whether mixed Apache-2.0 + AGPL-3 in one published package is acceptable.
- **Concurrency contract on `SimpleXClient`.** Whether the interface requires implementers to serialise access internally (simpler caller-side) or documents that callers must serialise (lighter implementations). Decided in Unit 2 JSDoc; one Unit 5 race-test scenario verifies the chosen behaviour holds.
- **Integration smoke test against a live daemon.** Whether to ship a CI test that exercises a real `simplex-chat` daemon (requires daemon installed in CI environment) or stop at unit tests with a mocked client. Decided in Unit 5 based on CI feasibility.
- **Exact `LocalProfile` field shape used by the credential `'create-profile'` kind.** `simplex-chat`'s `Profile` type has fields like `displayName`, `fullName`, `image?`. The adapter passes through whatever the consumer provides; the implementer verifies the schema against the current `@simplex-chat/types` distribution at Unit 4 implementation time.

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification.*

### Cross-repo position

```mermaid
graph TD
  upact[/"prefig/upact<br/>spec + types + adapter-shapes"/]
  supabase[/"prefig/upact-supabase<br/>shipped"/]
  simplex[/"prefig/upact-simplex<br/>this plan"/]
  upact -->|peerDep| supabase
  upact -->|peerDep| simplex
  daemon[("simplex-chat daemon<br/>(external process)")]
  simplex -.->|WebSocket / CLI<br/>via SimpleXClient| daemon
```

### Adapter shape (sketch)

```ts
// directional guidance — not implementation spec

type SimpleXCredential =
  | { kind: 'load-profile'; userId: number; viewPwd?: string }
  | { kind: 'create-profile'; profile: LocalProfile };

// LocalProfile is from @simplex-chat/types — substrate-defined shape.
// The adapter passes through to apiCreateActiveUser without inspection.

interface SimpleXClient {
  // Mirrors apiSetActiveUser
  setActiveUser(userId: number, viewPwd?: string): Promise<User | DaemonError>;
  // Mirrors apiCreateActiveUser
  createActiveUser(profile: LocalProfile): Promise<User | DaemonError>;
  // Mirrors apiListUsers + active-user filter
  currentUser(): Promise<User | null>;
  // Mirrors apiHideUser or close-connection (substrate has no first-class unload)
  hideActiveUser(): Promise<void>;
}

// `User` is the SimpleX substrate shape — has agentUserId (UUID), userId (int),
// localDisplayName, etc. The adapter never surfaces this whole object.

class SimpleXUpactAdapter implements IdentityPort {
  constructor(private client: SimpleXClient) {}

  async authenticate(credential): Promise<Session | AuthError> { ... }
  async currentIdentity(_request): Promise<UserIdentity | null> { ... }  // throws DaemonError on substrate-down
  async invalidate(_session): Promise<void> { ... }
  async issueRenewal(identity, _evidence): Promise<UserIdentity | null> { ... }  // returns null on id-rotation
}

// Async only — no synchronous mapper exposed.
async function userToIdentity(user: User): Promise<UserIdentity> {
  const id = await deriveOpaqueId(user.agentUserId);  // hash of UUID, not substrate UUID directly
  return {
    id,
    display_hint: sanitiseDisplayHint(user.localDisplayName),  // trimmed; omitted on empty or email-pattern
    lifecycle: {
      issued_at: deriveIssuedAt(user),  // see Deferred — exact field TBD when reading @simplex-chat/types
      renewable: 'reauth',
    },
    capabilities: capabilitiesFromUser(user),  // {messaging, p2p_matching} when active, else {}
  };
}
```

### Capability decision matrix

| Substrate state | Capabilities returned |
|---|---|
| Active user with `activeUser: true` | `{ 'messaging', 'p2p_matching' }` |
| No active user | `currentIdentity` returns `null` (no capability set surfaced) |
| Daemon unreachable | `currentIdentity` THROWS `DaemonError` (SHOULD-clause deviation from §6.2) |

## Implementation Units

**Prerequisite:** none. The repo doesn't exist yet — Unit 1 scaffolds it.

Six units in this repo (1–6), plus one companion unit (C1) in `prefig/upact-supabase/` to land alongside Unit 5 (see "Companion changes to `@prefig/upact-supabase`" below). Sequencing within this repo is roughly linear; C1 is independent and can land any time before either adapter is pushed publicly.

- [ ] **Unit 1: Scaffold the repo**

**Target repo:** `prefig/upact-simplex` (local: `~/prefig/upact-simplex/`)

**Goal:** Initialise the repo with the prefig adapter conventions: `package.json`, `README.md` skeleton, `LICENSE` (Apache-2.0), `.gitignore`, `tsconfig.json`, `src/index.ts` placeholder, `docs/plans/` (already created to host this plan). Initial git commit on `main`.

**Requirements:** R8.

**Dependencies:** None.

**Files:**
- Create: `package.json`
- Create: `README.md` (placeholder; Unit 6 fills the conformance statement)
- Create: `LICENSE` (Apache-2.0 full text — copy from upact-supabase)
- Create: `.gitignore`
- Create: `tsconfig.json`
- Create: `src/index.ts` (placeholder)

**Approach:**
- Copy `package.json`, `tsconfig.json`, `.gitignore` from `prefig/upact-supabase` as starting points; rename and adjust.
- `package.json`: name `@prefig/upact-simplex`, version `0.1.0-draft`, license `Apache-2.0`, peerDeps `@prefig/upact ^0.1.0-draft`. Devdeps land in Unit 6.
- LICENSE: full Apache-2.0 text.
- `git init -b main`, initial commit `chore: scaffold @prefig/upact-simplex v0.1-draft`.

**Patterns to follow:**
- `prefig/upact-supabase/` — repo layout, `package.json` shape, `tsconfig.json`.

**Test scenarios:**
- Test expectation: none — scaffolding has no behavioural change.

**Verification:**
- Repo has a clean working tree on `main` after the initial commit.
- `npx tsc --noEmit` succeeds (trivially; no source yet beyond the placeholder).

---

- [ ] **Unit 2: Define the `SimpleXClient` interface**

**Target repo:** `prefig/upact-simplex`

**Goal:** Declare the substrate-side seam — a TypeScript interface that the adapter takes at construction. Lets the adapter be tested with a mock client, and lets consumers ship their own daemon-talking implementation (or use the AGPL-3 reference one).

**Requirements:** R7.

**Dependencies:** Unit 1.

**Files:**
- Create: `src/client.ts` — `SimpleXClient` interface, `User` and `LocalProfile` types (re-exported from `@simplex-chat/types` if available, or defined minimally if pulling that dep is not preferred), `DaemonError` discriminated union.

**Approach:**
- Surface (v0.1): four methods mirroring the daemon's actual command surface:
  - `setActiveUser(userId: number, viewPwd?: string): Promise<User | DaemonError>` — wraps `apiSetActiveUser`.
  - `createActiveUser(profile: LocalProfile): Promise<User | DaemonError>` — wraps `apiCreateActiveUser`.
  - `currentUser(): Promise<User | null>` — wraps `apiListUsers` + active-user filter.
  - `hideActiveUser(): Promise<void>` — wraps `apiHideUser` (or close-WS-connection equivalent; SimpleX has no first-class "unload" command).
- No `importUser` method — SimpleX profile import is a SQLite-DB-file operation, not a WebSocket command. Document this in JSDoc on the interface.
- All methods async. Success/failure as discriminated unions for the three operations that can fail; `currentUser` returns `null` for "no active user" but throws (or rejects with `DaemonError`) on substrate-down.
- `User` shape (substrate-defined; the adapter never surfaces it whole): `{ userId: number; agentUserId: string; userContactId: number; localDisplayName: string; profile: LocalProfile; activeUser: boolean; activeOrder: number }`. The adapter reads only `agentUserId` (for id derivation), `localDisplayName` (for display_hint), and `activeUser` (for capability check).
- `DaemonError` discriminated union: `{ kind: 'unreachable' } | { kind: 'rejected'; reason?: string } | { kind: 'not-found' } | { kind: 'invalid-profile' } | { kind: 'unknown' }`.
- **Concurrency contract:** document in JSDoc that `SimpleXClient` implementations MAY assume serialised access from the adapter — the adapter does not call multiple methods concurrently. Document also that the daemon itself is single-tenant: only one active user at a time. Two adapter instances against the same daemon share state.
- JSDoc explicitly notes this interface is SimpleX-substrate-specific and not a generalisable cross-adapter pattern. Reference `prefig/upact/docs/adapter-shapes.md`.

**Test scenarios:**
- Test expectation: none — types only. Mock implementations land in Unit 5.

**Verification:**
- `tsc --noEmit` passes.
- The interface is exported from `src/index.ts` (Unit 6) so consumers can implement their own client.

---

- [ ] **Unit 3: Identity + capability mappers**

**Target repo:** `prefig/upact-simplex`

**Goal:** Async functions converting a substrate `User` into upact's `UserIdentity` and deriving the capability set. Async-only — no sync convenience export.

**Requirements:** R2, R3, R4, R9, R10.

**Dependencies:** Unit 2.

**Files:**
- Create: `src/capabilities.ts` — `capabilitiesFromUser(user: User): ReadonlySet<Capability>`.
- Create: `src/identity-mapper.ts` — `userToIdentity(user: User): Promise<UserIdentity>`.

**Approach:**
- `capabilitiesFromUser`: returns a frozen `Set('messaging', 'p2p_matching')` when `user.activeUser === true`. Empty frozen set when not active. No conditional logic on profile shape — capabilities are substrate-uniform.
- `userToIdentity`: async (returns `Promise<UserIdentity>`). Builds `{ id, display_hint?, lifecycle, capabilities }`. Construction-not-deletion discipline.
  - `id`: opaque hash of `user.agentUserId` (the UUID local to the agent DB, the closest stable identifier in SimpleX). Implementation: `await crypto.subtle.digest('SHA-256', utf8(user.agentUserId))` → hex-encode → take first 32 chars (or full hex; the constraint is stable per `agentUserId` and not reversible). Per upact §7.3 — derivation documented in conformance statement.
  - `display_hint`: see sanitisation below.
  - `lifecycle: { issued_at: deriveIssuedAt(user), renewable: 'reauth' }`. No `expires_at`. The `deriveIssuedAt` function reads from whichever field on `User` carries creation time (likely `user.profile.createdAt` or similar — implementer verifies against `@simplex-chat/types` at write time; if no creation timestamp is exposed, fall back to "issued_at: <process boot time>" with a comment, since SimpleX local profiles don't surface creation timestamps as part of the user object).
- `display_hint` sanitisation:
  - If `user.localDisplayName` is not a string, omit `display_hint`.
  - Trim. If empty after trim, omit.
  - If matches the email pattern `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, omit. Per upact §4.2 — display hints MUST NOT be email addresses.
  - Otherwise, set `display_hint` to the trimmed value.

**Patterns to follow:**
- `prefig/upact-supabase/src/identity-mapper.ts` — construction-not-deletion, display-hint trimming rules. (Note: this adapter adds the email-pattern rejection that Supabase's mapper does not need, since `user_metadata.display_name` is in a different threat model.)
- `prefig/upact-supabase/src/capabilities.ts` — `Object.freeze` discipline.

**Test scenarios:** Covered in Unit 5.

**Verification:**
- `tsc --noEmit` passes.
- Mappers produce only the four port-defined fields on `UserIdentity`.

---

- [ ] **Unit 4: `SimpleXUpactAdapter` — port operations**

**Target repo:** `prefig/upact-simplex`

**Goal:** Implement upact `IdentityPort` against a `SimpleXClient`. All four operations.

**Requirements:** R1, R2, R3, R4.

**Dependencies:** Units 2, 3.

**Files:**
- Create: `src/adapter.ts` — `SimpleXUpactAdapter` class, `SimpleXCredential` tagged-union type, `OpaqueSubstrateSession` runtime opacity wrapper, AuthError normalisation helper, `DaemonError` thrown-value class for `currentIdentity` substrate-down case.

**Approach:**
- **Constructor:** `constructor(private client: SimpleXClient) {}`. Per-instance, not per-request — SimpleX is not request-bound (no SSR cookies). The consumer establishes the daemon connection and passes the resulting `SimpleXClient` in. JSDoc explicitly notes the single-profile-loaded daemon constraint and the difference from upact-supabase's request-bound model.
- **`authenticate(credential)`:**
  - Type-guard `isSimpleXCredential` rejects malformed input → `AuthError({ code: 'credential_invalid' })` without calling the daemon. Tabled malformed inputs: null, undefined, string, empty object, missing `kind`, unknown `kind`, missing `userId` for `'load-profile'`, missing `profile` for `'create-profile'`.
  - Dispatch on `credential.kind`:
    - `'load-profile'` → `client.setActiveUser(userId, viewPwd)`
    - `'create-profile'` → `client.createActiveUser(profile)`
  - Wrap success in `OpaqueSubstrateSession`. The wrapper holds a reference to the loaded `User` for `invalidate` plumbing but exposes nothing through `toJSON` or property access.
  - Daemon errors → `AuthError` with port-level codes per the unified vocabulary:
    - `DaemonError({kind: 'unreachable'})` → `AuthError({code: 'substrate_unavailable'})`
    - `DaemonError({kind: 'not-found'})` → `AuthError({code: 'identity_unavailable'})`
    - `DaemonError({kind: 'rejected'})` → `AuthError({code: 'credential_rejected'})`
    - `DaemonError({kind: 'invalid-profile'})` → `AuthError({code: 'credential_invalid'})`
    - `DaemonError({kind: 'unknown'})` → `AuthError({code: 'auth_failed'})`
  - Substrate detail (the `reason` from rejected errors, etc.) goes in `AuthError.message` if it doesn't leak substrate identifiers, otherwise discarded.
- **`currentIdentity(request)`:** `request` parameter is unused (substrate-allowed by §6.2). Calls `client.currentUser()`. If a user is returned, maps via `userToIdentity`. If `null`, returns `null` (no active user). **If `currentUser()` rejects with `DaemonError({kind: 'unreachable'})`, the adapter throws** (re-raises a typed adapter error). This is a SHOULD-clause deviation from §6.2 documented in the conformance statement: returning `null` would conflate "logged-out user" with "infrastructure outage."
- **`invalidate(session)`:** calls `client.hideActiveUser()`. Session opacity preserved.
- **`issueRenewal(identity, evidence)`:** `evidence` ignored. Re-reads via `client.currentUser()`. **Detects id rotation:** if the freshly-derived `id` from the current user differs from `identity.id`, returns `null` (renewal-refused). If they match, returns the freshly-mapped `UserIdentity`. If `currentUser()` returns `null`, returns `null`. If `currentUser()` rejects with `DaemonError`, returns `null` (does not throw — `issueRenewal`'s contract permits `null` for any failure). Documented as a divergence from upact-supabase's "always renews the cookie holder" behaviour.
- **`OpaqueSubstrateSession`** wrapper class with `toJSON()` returning `'[upact:simplex:session]'`. Same shape as upact-supabase's wrapper.

**Patterns to follow:**
- `prefig/upact-supabase/src/adapter.ts` — credential discriminator + type-guard pattern, `OpaqueSubstrateSession` class shape, JSDoc framing.

**Test scenarios:** Covered in Unit 5.

**Verification:**
- `tsc --noEmit` passes.
- All four `IdentityPort` methods present with correct signatures.

---

- [ ] **Unit 5: Adapter unit tests (vitest)**

**Target repo:** `prefig/upact-simplex`

**Goal:** Conformance + correctness coverage with a mocked `SimpleXClient`. Same shape as upact-supabase's suite (~30-40 tests, ~500ms runtime, no real network).

**Requirements:** R5.

**Dependencies:** Units 2, 3, 4.

**Files:**
- Create: `tests/fixtures/profile.ts` — `makeProfile(overrides)` helper.
- Create: `tests/fixtures/client.ts` — typed mock `SimpleXClient` factory using `vi.fn`.
- Create: `tests/capabilities.test.ts`.
- Create: `tests/identity-mapper.test.ts`.
- Create: `tests/adapter.test.ts`.

**Approach:**
- Mock `SimpleXClient` via `vi.fn`-based test doubles (same pattern as upact-supabase's adapter tests).
- Privacy assertion discipline on every `UserIdentity`-returning path: `Object.keys` allowlist + `JSON.stringify` substrate-field check.
- Substrate-error normalisation table: 4-6 daemon errors → adapter codes.
- Malformed-credential rejection table: ~6 cases (null, undefined, string, empty object, missing `kind`, unknown `kind`, missing required field for each `kind`).
- Session-opacity assertion: `JSON.stringify(session)` yields `'"[upact:simplex:session]"'`, no profile data exposed.

**Patterns to follow:**
- `prefig/upact-supabase/tests/adapter.test.ts` — full structure including `it.each` tables, integration scenarios, privacy assertions.
- `prefig/upact-supabase/tests/identity-mapper.test.ts` — Object.keys + JSON.stringify discipline.
- `prefig/upact-supabase/tests/fixtures/user.ts` — fixture-helper conventions.

**Test scenarios:**

For `capabilitiesFromUser` (`tests/capabilities.test.ts`):
- *Happy path:* user with `activeUser: true` → `Set('messaging', 'p2p_matching')`.
- *Edge case:* user with `activeUser: false` → empty `Set`.
- *Privacy assertion:* unrelated capabilities (`email`, `recovery`, `push`, `webauthn`, `presence_renewal`) are absent from the returned set under all inputs.

For `userToIdentity` (`tests/identity-mapper.test.ts`):
- *Happy path:* user with `agentUserId`, `localDisplayName`, `activeUser: true` → `UserIdentity` with `id` (derived hash of agentUserId), `display_hint` (trimmed localDisplayName), `lifecycle: {issued_at, renewable: 'reauth'}`, capabilities `{messaging, p2p_matching}`.
- *Edge case (display_hint absent):* `localDisplayName` is empty string → `display_hint` absent from the result object.
- *Edge case (display_hint trim):* `localDisplayName` is `'  Alice  '` → `display_hint` is `'Alice'`.
- *Edge case (display_hint email pattern, M1):* `localDisplayName` is `'me@example.com'` → `display_hint` absent. Per upact §4.2 MUST NOT clause, an email-shaped display hint is rejected. Tabled across `me@x.com`, `a@b.io`, `user.name@example.org`.
- *Edge case (display_hint not-quite-email):* `localDisplayName` is `'just text'`, `'hello@'`, `'@there'`, `'no.dots@here'` → all pass through (basic email pattern requires `name@domain.tld`).
- *Privacy keys (allowlist — load-bearing for pre-conforming-camp adapter):* `Object.keys(identity).sort()` is exactly `['capabilities', 'display_hint', 'id', 'lifecycle']` when display_hint set; or `['capabilities', 'id', 'lifecycle']` when omitted.
- *Privacy lifecycle keys:* `lifecycle` has only `issued_at` and `renewable`; no `expires_at` for SimpleX's `'reauth'` mode.
- *Privacy serialisation (defence-in-depth):* `JSON.stringify(identity)` does not contain the raw `agentUserId`, the `userId` int, `userContactId`, the `profile` object, or any `activeUser`/`activeOrder` fields.
- *Identity opacity (R9):* `id` is not the raw `agentUserId` — assert `identity.id !== user.agentUserId`. Verify the derivation is non-trivial (e.g. length differs, contains hex characters not in the source UUID).
- *Identity determinism (M2):* `userToIdentity(user)` called twice with the same `User` returns the same `id`. Two users with different `agentUserId` produce different `id`s.
- *Privacy — direct property access:* `(identity as any).agentUserId`, `(identity as any).profile`, `(identity as any).activeUser`, etc. all return `undefined`.

For `SimpleXUpactAdapter` (`tests/adapter.test.ts`):

`currentIdentity`:
- *Happy path:* mocked client returns a `User` with `activeUser: true` → adapter returns `UserIdentity` matching the mapper's output.
- *Happy path (no active user):* mocked client returns `null` → adapter returns `null`.
- *Error path (substrate down, I2):* mocked client `currentUser()` rejects with `DaemonError({kind:'unreachable'})` → adapter throws (the typed `DaemonError` propagates). Verify the throw is observable to the consumer; not silently mapped to `null`.
- *Privacy:* `JSON.stringify(identity)` does not contain raw substrate fields; `Object.keys` allowlist matches.

`authenticate`:
- *Happy path (load-profile):* `{kind:'load-profile', userId: 1}` → adapter calls `client.setActiveUser(1, undefined)`, returns Session-shaped value.
- *Happy path (load-profile with viewPwd):* `{kind:'load-profile', userId: 1, viewPwd: 'secret'}` → adapter passes the `viewPwd` through.
- *Happy path (create-profile):* `{kind:'create-profile', profile: {displayName: 'Alice', ...}}` → adapter calls `client.createActiveUser(profile)`, returns Session-shaped value.
- *Error path (malformed credential):* tabled — `null`, `undefined`, `'string'`, `{}`, missing `kind`, unknown `kind`, `{kind:'load-profile'}` (missing `userId`), `{kind:'load-profile', userId: 'not-a-number'}`, `{kind:'create-profile'}` (missing `profile`) → all return `AuthError({code:'credential_invalid'})`; client methods NOT called (verified via spy).
- *Error path (substrate codes, R11):* tabled — `DaemonError({kind:'unreachable'})` → `AuthError({code:'substrate_unavailable'})`; `DaemonError({kind:'not-found'})` → `AuthError({code:'identity_unavailable'})`; `DaemonError({kind:'rejected'})` → `AuthError({code:'credential_rejected'})`; `DaemonError({kind:'invalid-profile'})` → `AuthError({code:'credential_invalid'})`; `DaemonError({kind:'unknown'})` → `AuthError({code:'auth_failed'})`. Verify substrate text is NOT propagated verbatim into `AuthError.message`.
- *Error path (malformed daemon response, C2):* `client.setActiveUser` resolves with a `User` shape missing `agentUserId`, or with non-UUID `agentUserId`, or with non-string `localDisplayName` → adapter returns `AuthError({code:'auth_failed'})` rather than throwing or producing a corrupt identity.
- *Privacy — Session opacity:* after authentication, `JSON.stringify(session)` returns exactly `'"[upact:simplex:session]"'`. Casts via `as any` and property iteration expose nothing substrate-shaped. The wrapped `User` is not reachable through any public surface.

`invalidate`:
- *Happy path:* adapter calls `client.hideActiveUser()`; resolves to `void`.

`issueRenewal`:
- *Happy path (profile still loaded, same id):* `client.currentUser()` returns the same user as the passed identity was derived from → adapter returns a freshly-mapped `UserIdentity` with the same `id`.
- *Edge case (no active user):* `client.currentUser()` returns `null` → adapter returns `null`.
- *Substrate-specific (I1) — id rotation detection:* `client.currentUser()` returns a `User` with a different `agentUserId` than the passed identity was derived from → adapter returns `null` (renewal-refused). Document the divergence from upact-supabase's behaviour in this assertion's comment.
- *Edge case (substrate down mid-renewal, M3):* `client.currentUser()` rejects with `DaemonError` → adapter returns `null`. (Does not throw — `issueRenewal`'s contract per §6.4 permits `null` for any failure; the operation is best-effort.)
- *Substrate-specific (evidence ignored):* arbitrary `evidence` argument — adapter ignores it.

Cross-cutting (concurrency / state, I3, I4):
- *Race scenario (I3):* call `currentIdentity()` and `invalidate(session)` without awaiting the first. Mocked client serialises internally. Verify no crash; final state is consistent (no active user). Document whether the mocked client's serialisation is a contract assumption (matches Unit 2 JSDoc) or a test-mode-only behaviour.
- *Capability staleness (I4 — informational, not enforceable):* mock the sequence `currentIdentity()` returns identity with `messaging` capability, then external state changes (mocked `client.currentUser()` next call returns null), then a hypothetical `MessagingChannel.send(identity, msg)` is attempted. Verify (in a comment / docstring assertion, since v0.1 has no MessagingChannel) that the staleness is observable. Captured as a finding for spec v0.2.
- *Single-profile-loaded constraint (C1):* construct two `SimpleXUpactAdapter` instances against the same mocked client; first authenticate as user 1, second authenticate as user 2; first adapter's `currentIdentity` now returns user 2 (the daemon's new active user). Document the failure mode in the test comment — applications must not run two adapters per daemon.

**Verification:**
- `npm test` passes; ~45-55 tests, all green, runtime well under a second.
- `tsc --noEmit` passes.

---

- [ ] **Unit 6: Wire the adapter package + conformance README**

**Target repo:** `prefig/upact-simplex`

**Goal:** Make the package buildable, testable, and importable. Add the conformance statement per upact §10, including all the SHOULD-clause deviations and substrate-specific quirks the deepening pass surfaced.

**Requirements:** R5, R6, R7.

**Dependencies:** Units 2, 3, 4, 5.

**Files:**
- Modify: `package.json` — add `scripts.test`, `scripts.test:watch`, `scripts.typecheck`. Add devDeps `vitest ^1.0.0`, `@types/node ^20.0.0`, `typescript ^5.0.0`, `@prefig/upact` (file: `../upact` for local dev). Optionally `@simplex-chat/types` (peerDep) if the implementer chooses to import substrate types directly rather than redefine them.
- Modify: `src/index.ts` — re-export `SimpleXUpactAdapter`, the `SimpleXCredential` type, the `SimpleXClient` interface and supporting types (`User`, `LocalProfile`, `DaemonError`), the async `userToIdentity` and `capabilitiesFromUser` helpers, and the upact types (`UserIdentity`, `IdentityLifecycle`, `Capability`, `Session`, `AuthError`, `IdentityPort`).
- Modify: `README.md` — full conformance statement per upact §10. Mirror upact-supabase's structure with the SimpleX-specific entries. Required rows:
  - Spec version (upact v0.1-draft)
  - Substrate (SimpleX Chat — local daemon, anonymous unidirectional queues)
  - Self-declared capabilities (`messaging`, `p2p_matching`; absent: `email`, `recovery`)
  - Capability staleness (capabilities disappear when the daemon's active user changes; consumers MUST re-check at use site, not snapshot at identity-load)
  - Threat model (per the synthesis: anonymous / pseudonymous coordination; substrate has no centralised user records; daemon is single-tenant per process)
  - Channel-bound operations (deferred to v0.2 per upact §5.3; `messaging` capability declared but no channel implementation in v0.1)
  - `currentIdentity` substrate behaviour (throws on substrate-down — SHOULD-clause deviation from §6.2's `null`-on-no-identity contract; consumers must distinguish "logged-out" from "infrastructure outage" via try-catch)
  - `issueRenewal` substrate behaviour (detects id rotation; returns `null` if `agentUserId` has changed; diverges from upact-supabase's "always renews cookie holder" — application code that assumes parity needs adapter-specific handling)
  - `display_hint` provenance (`localDisplayName`, trimmed; rejected when matches email pattern per upact §4.2)
  - `Session` opacity (runtime wrapper; `JSON.stringify` returns `'[upact:simplex:session]'`)
  - `AuthError` vocabulary (port-level: `credential_invalid`, `credential_rejected`, `substrate_unavailable`, `identity_unavailable`, `rate_limited`, `auth_failed`)
  - Single-profile-loaded daemon constraint (one adapter per daemon; two adapters share state)
  - SHOULD-clause deviations (`currentIdentity` throws on substrate-down — listed)
- Optional: `vitest.config.ts` if needed (upact-supabase gets by without one).

**Approach:**
- Mirror upact-supabase's `package.json` shape and `index.ts` exports structure.
- README install instructions show SHA-pinned URLs (same supply-chain hygiene as upact-supabase).
- Conformance statement explicitly lists the substrate-specific divergences from upact-supabase as an aid to application authors writing capability-aware code that supports both substrates.

**Patterns to follow:**
- `prefig/upact-supabase/README.md` — full conformance statement structure, install instructions, `Status`, `Licence`. (Note: upact-supabase's conformance row for `AuthError vocabulary` updates as part of Companion Unit C1 to use the unified vocabulary; both adapters' READMEs will list the same code set.)
- `prefig/upact-supabase/package.json` — scripts and devDep shapes.
- `prefig/upact-supabase/src/index.ts` — re-export pattern.

**Test scenarios:**
- *Smoke:* `npm install` succeeds with the new devDeps.
- *Smoke:* `npm test` passes.
- *Smoke:* `tsc --noEmit` passes.
- *Pre-flight peerDep check (BEFORE any push):* in a scratch project elsewhere, run `npm install file:../upact-simplex` with `@prefig/upact` peerDep set to `file:../upact`. Confirm the peerDep resolves and `import { SimpleXUpactAdapter } from '@prefig/upact-simplex'` type-checks. Catches the same `github:`-URL peerDep gotcha upact-supabase's plan flagged.

**Verification:**
- `npm install && npm test && npx tsc --noEmit` all succeed.
- The pre-flight peerDep check above passes.
- README conformance section matches upact §10's checklist with all SimpleX-specific rows present.
- `import { SimpleXUpactAdapter, userToIdentity, capabilitiesFromUser } from '@prefig/upact-simplex'` type-checks.

## System-Wide Impact

This plan ships a new public package + makes a coordinated rename to upact-supabase. No existing consumers, no production data touched.

- **Interaction graph (new):** `@prefig/upact-simplex` exports `SimpleXUpactAdapter` and the `SimpleXClient` interface. The interface is a new contract surface that consumers implement (or a separate reference-implementation package provides — the AGPL-3 `simplex-chat`-wrapping client lives outside this plan's package).
- **Error propagation:** adapter exposes `AuthError` per upact §6 with the unified port-level vocabulary. `currentIdentity` *throws* a typed adapter error on substrate-down (SHOULD-clause deviation from §6.2's `null`-on-no-identity contract); `issueRenewal` returns `null` on substrate-down or id-rotation.
- **API surface (new):** `SimpleXUpactAdapter` class, `SimpleXClient` interface, `SimpleXCredential` type (`'load-profile'` and `'create-profile'` kinds), async mappers, re-exported upact types. Brand-new; no parity concerns within this package.
- **API surface (changed) on upact-supabase:** `AuthError.code` values rename. See "Companion changes" below.
- **Cross-adapter pattern findings (the load-bearing output of this plan):** building this second adapter forces choices that the Supabase adapter made implicitly. Where the choices diverge, the divergence is a finding for the upact spec v0.2 or for cross-adapter conventions documented in `adapter-shapes.md`:
  - **Async-only adapter pattern is the port norm; sync mappers are Supabase-specific.** Confirmed by best-practices research (DID/VC ecosystem ships no sync mappers as a port-level convention).
  - **Constructor signatures are per-substrate and don't generalise.** Supabase: request-bound client. SimpleX: per-instance client + lifecycle owned by consumer. Convex pattern (callback-shaped): viable third axis. Documented in adapter-shapes.md, NOT promoted to a port-level convention.
  - **Lifecycle without `expires_at` for different reasons.** Both adapters omit `expires_at`, but Supabase because account-bound, SimpleX because cryptographic-root. Application authors handling the general case (e.g. a Convene adapter with `expires_at` always set) need this distinction surfaced.
  - **Capability set divergence: `{email, recovery}` vs `{messaging, p2p_matching}`.** Tests exercise the consumer-side implication: capability gating must work when capabilities expected on one substrate are absent on another.
  - **Capability staleness differs.** Supabase capabilities persist across logout (the `email` field is a property of the account, not the session). SimpleX capabilities disappear when the daemon's active user changes. Application convention: re-check capability presence at use site, not at identity-load. Surfaced for spec v0.2.
  - **`AuthError` vocabulary unified at the port layer (companion change).** Both adapters land on `credential_invalid` / `credential_rejected` / `substrate_unavailable` / `identity_unavailable` / `rate_limited` / `auth_failed`. Codes describe failure *category*, not substrate. Substrate detail goes in `message`. Documented as a port-level convention in adapter-shapes.md and in both READMEs' conformance statements.
  - **`currentIdentity`-throws vs `currentIdentity`-null on substrate-down.** SimpleX throws (substrate distinguishes "no user" from "daemon down"); Supabase returns `null` (substrate's session check is local cookie validation, no infrastructure dependency). Documented as a SHOULD-clause deviation.
  - **`issueRenewal` semantics: detect-id-rotation (SimpleX) vs always-renew-cookie-holder (Supabase).** Different operational meanings of "renew." A finding: the spec §6.4 doesn't currently constrain this; v0.2 should clarify whether id-rotation across renewal is permitted, refused, or per-substrate.
  - **Privacy-assertion idiom: structural allowlist (pre-conforming camp) vs serialisation denylist (enforcement camp).** Different invariants for the two substrate-conformance camps documented in adapter-shapes.md. New port-level test convention.
  - **"Branch on capability presence, never on provider identity"** — promote to normative SPEC text in v0.2 with worked examples now that two adapters exist.
- **Unchanged invariants:** upact spec doesn't change in this plan (findings feed v0.2). `UserIdentity` and `IdentityPort` shapes are stable. Supabase adapter's `currentIdentity` / `issueRenewal` semantics are unchanged; only its `AuthError.code` vocabulary changes.

## Companion changes to `@prefig/upact-supabase`

This plan introduces a unified port-level `AuthError.code` vocabulary. Adopting it requires renaming the existing codes in `@prefig/upact-supabase`:

| Old code (upact-supabase) | New code (port-level) |
|---|---|
| `invalid_credential` | `credential_invalid` |
| `invalid_grant` | `credential_rejected` |
| `network` | `substrate_unavailable` |
| `rate_limited` | `rate_limited` (unchanged) |
| `auth_failed` | `auth_failed` (unchanged) |

**Tracked as a separate small unit, executed alongside this plan's Unit 5 (tests):**

- [ ] **Companion Unit C1: Rename `AuthError.code` values in `@prefig/upact-supabase`**

**Target repo:** `prefig/upact-supabase`

**Goal:** Migrate `@prefig/upact-supabase` to the unified port-level `AuthError.code` vocabulary so both adapters land on the same surface before either is pushed publicly.

**Files:**
- Modify: `prefig/upact-supabase/src/adapter.ts` — `normaliseAuthError` returns the new codes.
- Modify: `prefig/upact-supabase/tests/adapter.test.ts` — the `it.each` table for substrate-error normalisation updates to assert the new codes.
- Modify: `prefig/upact-supabase/README.md` — `AuthError vocabulary` row of the conformance statement updates to list the new codes.

**Verification:**
- `npm test` passes in `prefig/upact-supabase/`.
- `npx tsc --noEmit` passes.
- The README conformance statement matches the simplex adapter's vocabulary table.

This is a breaking change to upact-supabase's public API. Acceptable because upact-supabase is v0.1.0-draft and has not been pushed publicly to a stable repository (the earlier public push was unwound). After the companion change, both adapters' `AuthError.code` values agree.

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Adapter design choices diverge enough from upact-supabase to suggest the upact spec is under-specified. | This is the *intended outcome* of the stress test. Findings surface in the conformance statement and in the joint `/ce:review` after Unit 6 lands. The "Cross-adapter pattern findings" section of System-Wide Impact enumerates them. |
| AGPL-3 licensing on `simplex-chat` propagates to consumers who bundle the reference `SimpleXClient` implementation, conflicting with this package's Apache-2.0 licence. | The adapter package itself depends only on the `SimpleXClient` interface (Apache-2.0). The reference implementation that wraps `simplex-chat` lives in a separate sibling package (or is documented as an optional dependency). Consumers who can't accept AGPL bring their own client implementation. |
| The simplex-chat daemon protocol changes between distributions, breaking any reference `SimpleXClient` implementation. | The adapter depends on the abstract `SimpleXClient` interface, not the daemon directly. A reference implementation can be versioned and updated independently. Pin daemon-version-per-adapter-version in the reference package's README. |
| Daemon dependency adds operational complexity for adopters (they must run `simplex-chat` alongside their app). | Documented honestly in the conformance statement. Substrate's reality, not an adapter shortcoming. |
| Single-profile-loaded daemon constraint surprises adopters who assume per-instance isolation. | Documented in JSDoc on the constructor and in the conformance statement. Tests in Unit 5 assert the failure mode (two adapters share state). |
| Companion `AuthError` rename to upact-supabase introduces a public-API break. | Acceptable: upact-supabase is v0.1.0-draft and has not been pushed publicly to any stable URL. The earlier public push was unwound. The companion rename happens before either adapter is pushed publicly, so consumers never see the old vocabulary. |
| `currentIdentity` throwing on substrate-down (vs the spec's `null`-on-no-identity) catches consumers off guard. | Document as a SHOULD-clause deviation in the conformance statement. Surface as a v0.2 spec finding: `currentIdentity` should distinguish "no identity" from "substrate failure" — possibly by adding a result type `Result<UserIdentity \| null, SubstrateError>` or by formally permitting throws. |
| `issueRenewal` returning `null` on id-rotation diverges from upact-supabase's "always-renews" behaviour, breaking application code that assumes parity. | Documented in both adapters' conformance statements, in `adapter-shapes.md`, and as a finding for spec §6.4. Application authors choosing Dyad for the agnosticism test will exercise this divergence and surface real-world consequences. |
| Implementer discovers the SimpleX daemon protocol is harder to integrate cleanly than expected. | The plan accommodates this — `SimpleXClient` is an abstraction; a thin reference implementation is sufficient for v0.1. |
| `User` shape in `@simplex-chat/types` differs from what this plan assumes. | Deferred to implementation; the implementer reads the actual schema during Unit 4 and adjusts field names. v0.1 is draft — schema-shape changes between v0.x revisions are permitted. |
| Privacy-assertion idiom split (allowlist vs denylist) confuses adapter authors writing a third adapter. | Documented in `adapter-shapes.md` with the substrate-conformance camp distinction. The third adapter's plan can pick the right idiom by classifying the substrate first. |

## Documentation / Operational Notes

- The conformance statement in `prefig/upact-simplex/README.md` (Unit 6) is the artefact upact §10 requires from any conforming provider.
- After Unit 6 (and Companion Unit C1) land, update `prefig/upact/docs/adapter-shapes.md` to:
  - Mark the SimpleX adapter section as "implemented" with a link to this repo.
  - Add the cross-adapter pattern findings list (privacy-assertion camps, capability-staleness convention, port-level AuthError vocabulary, branch-on-capability rule).
  - Document the substrate-conformance-camp distinction's testing implications.
- After Unit 6 lands, update `prefig/rebuild/docs/plans/2026-04-30-osa-and-convene-implementation-plan.md` Phase 1b/Phase 1c to reflect the second adapter shipping (informs the OSA narrative — "two reference adapters with substantively different substrate semantics; the port pattern is validated, not aspirational").
- Findings to feed back to `prefig/upact/SPEC.md` for v0.2:
  - `AuthError.code` vocabulary should be normative at the port layer (not per-adapter).
  - `currentIdentity` should formally distinguish "no identity" from "substrate failure" — either via result type or explicit permission for throws.
  - `issueRenewal` should clarify id-rotation semantics across `'reauth'` substrates.
  - Async-only port semantics should be normative; sync mappers explicitly substrate-specific.
  - "Branch on capability presence, never on provider identity" should be normative spec text with worked examples.
  - Privacy-assertion test conventions should be normative, with the substrate-conformance camp distinction.
- No production data is touched. Rollback: revert the local commits in both `prefig/upact-simplex/` and `prefig/upact-supabase/`. No public push in v0.1, so no public commitment to revoke.
- Joint `/ce:review` against `@prefig/upact-supabase`, `@prefig/upact-simplex`, and `prefig/upact/SPEC.md` runs after Unit 6 + Companion Unit C1 land. The review's findings inform whether/what to push publicly.

## Sources & References

- **Companion spec:** `~/prefig/upact/SPEC.md` v0.1-draft
- **Adapter-shapes sketch (the SimpleX section):** `~/prefig/upact/docs/adapter-shapes.md`
- **First reference adapter (pattern repo):** `~/prefig/upact-supabase/`
- **Substrate-assumption audit (application-side counterpart):** `~/dyad.berlin/docs/research/2026-04-30-substrate-assumption-audit.md`
- **Synthesis:** `~/prefig/rebuild/docs/2026-04-30-identity-port-pattern.md` — substrate-conformance distinction (SimpleX as pre-conforming) and threat-model framing
- **Parent OSA implementation plan:** `~/prefig/rebuild/docs/plans/2026-04-30-osa-and-convene-implementation-plan.md`
- **External — SimpleX:** project at https://simplex.chat/; Node.js client `simplex-chat` (npm, AGPL-3); types-only `@simplex-chat/types` (npm); CLI docs at `simplex-chat/docs/CLI.md`.
- **External — Convex (verb-shaped substrate seam pattern):** `ConvexProviderWithAuth` + `AuthTokenFetcher` at https://docs.convex.dev/auth/advanced/custom-auth.
- **External — port + adapter best practices:** Passport.js Strategy contract (https://github.com/jaredhanson/passport-strategy) for the failure-vs-error distinction; DIF did-resolver and Universal Resolver for async-only port conventions; OCapN / Spritely for capability discovery patterns; Microsoft's Anti-corruption Layer pattern reference; W3C graceful-degradation guidance.
- **Research findings (this plan's deepening pass):** integrated from five parallel agents — repo-research-analyst (prefig conventions), learnings-researcher (carry-overs from upact-supabase + audit + synthesis), framework-docs-researcher (SimpleX daemon protocol + Convex patterns), best-practices-researcher (hexagonal-architecture + identity-port literature), spec-flow-analyzer (flow gaps + edge cases). The "Cross-adapter pattern findings" list and the Risks table both encode the agents' findings.
