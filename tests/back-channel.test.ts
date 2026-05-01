// SPDX-License-Identifier: Apache-2.0
/**
 * Decision 11 (SPEC.md §7.5) adapter back-channel closure conformance.
 *
 * Substrate state held by the adapter MUST NOT be reachable through
 * reflection on the public adapter object. The factory holds the
 * SimpleXClient in closure scope. The adapter passes sixteen
 * reflection vectors from `@prefig/upact/tests/runtime.test.ts`,
 * applied here to the adapter instance.
 */

import { describe, it, expect, vi } from 'vitest';
import util from 'node:util';
import type { SimpleXClient } from '../src/client.js';
import { createSimpleXAdapter } from '../src/adapter.js';

// Sentinel substrings that would only be reachable if the SimpleXClient
// leaked through reflection on the adapter.
const SENTINEL_DAEMON_TOKEN = 'simplex-daemon-token-DO_NOT_LEAK';
const SENTINEL_SOCKET_PATH = '/tmp/sentinel-daemon-DO_NOT_LEAK.sock';
const SENTINEL_PROFILE_DATA = 'sentinelProfileData_DO_NOT_LEAK';

function makeSentinelClient(): SimpleXClient {
	return {
		currentUser: vi.fn().mockResolvedValue(null),
		setActiveUser: vi.fn(),
		createActiveUser: vi.fn(),
		hideActiveUser: vi.fn(),
		__internalToken: SENTINEL_DAEMON_TOKEN,
		__socketPath: SENTINEL_SOCKET_PATH,
		__profileData: SENTINEL_PROFILE_DATA,
	} as unknown as SimpleXClient;
}

function assertNoLeak(adapter: object, label: string): void {
	const sentinels = [SENTINEL_DAEMON_TOKEN, SENTINEL_SOCKET_PATH, SENTINEL_PROFILE_DATA];

	// 1. JSON.stringify
	const json = JSON.stringify(adapter);
	for (const s of sentinels) {
		expect(json, `${label}: leak via JSON.stringify (${s})`).not.toContain(s);
	}

	// 2. Object.keys
	const keys = Object.keys(adapter);
	for (const k of keys) {
		const val = (adapter as Record<string, unknown>)[k];
		const valStr = JSON.stringify(val) ?? '';
		for (const s of sentinels) {
			expect(valStr, `${label}: leak via Object.keys[${k}] (${s})`).not.toContain(s);
		}
	}

	// 3. Object.getOwnPropertyNames
	const ownNames = Object.getOwnPropertyNames(adapter);
	for (const n of ownNames) {
		const val = (adapter as Record<string, unknown>)[n];
		const valStr = JSON.stringify(val) ?? '';
		for (const s of sentinels) {
			expect(valStr, `${label}: leak via getOwnPropertyNames[${n}] (${s})`).not.toContain(s);
		}
	}

	// 4. Reflect.ownKeys
	const reflectKeys = Reflect.ownKeys(adapter);
	for (const k of reflectKeys) {
		const val = (adapter as Record<string | symbol, unknown>)[k];
		const valStr = JSON.stringify(val) ?? '';
		for (const s of sentinels) {
			expect(valStr, `${label}: leak via Reflect.ownKeys[${String(k)}] (${s})`).not.toContain(s);
		}
	}

	// 5. Object.getOwnPropertySymbols
	const symbols = Object.getOwnPropertySymbols(adapter);
	for (const sym of symbols) {
		const val = (adapter as Record<symbol, unknown>)[sym];
		const valStr = JSON.stringify(val) ?? '';
		for (const s of sentinels) {
			expect(valStr, `${label}: leak via getOwnPropertySymbols[${String(sym)}] (${s})`).not.toContain(s);
		}
	}

	// 6. for-in
	const forInValues: unknown[] = [];
	for (const k in adapter) {
		forInValues.push((adapter as Record<string, unknown>)[k]);
	}
	const forInStr = JSON.stringify(forInValues);
	for (const s of sentinels) {
		expect(forInStr, `${label}: leak via for-in (${s})`).not.toContain(s);
	}

	// 7. structuredClone
	let cloned: unknown;
	try {
		cloned = structuredClone(adapter);
	} catch {
		cloned = {};
	}
	const cloneStr = JSON.stringify(cloned);
	for (const s of sentinels) {
		expect(cloneStr, `${label}: leak via structuredClone (${s})`).not.toContain(s);
	}

	// 8. util.inspect
	const inspected = util.inspect(adapter, {
		depth: null,
		showHidden: true,
		showProxy: true,
		getters: true,
	});
	for (const s of sentinels) {
		expect(inspected, `${label}: leak via util.inspect (${s})`).not.toContain(s);
	}

	// 9–11. Direct property access by name
	const probeNames = ['client', '_client', 'simpleXClient', '__internalToken', '__socketPath'];
	for (const name of probeNames) {
		const val = (adapter as Record<string, unknown>)[name];
		const valStr = JSON.stringify(val) ?? '';
		for (const s of sentinels) {
			expect(valStr, `${label}: leak via adapter.${name} (${s})`).not.toContain(s);
		}
	}

	// 12–13. Cast access — common substrate-property names
	const castAdapter = adapter as Record<string, unknown>;
	expect(castAdapter['client'], `${label}: (adapter as any).client`).toBeUndefined();
	expect(castAdapter['simpleXClient'], `${label}: (adapter as any).simpleXClient`).toBeUndefined();
	expect(castAdapter['_client'], `${label}: (adapter as any)._client`).toBeUndefined();

	// 14. JSON.stringify nested in a wrapper
	const wrapped = { kind: 'adapter-holder', adapter };
	const wrappedJson = JSON.stringify(wrapped);
	for (const s of sentinels) {
		expect(wrappedJson, `${label}: leak via wrapper JSON.stringify (${s})`).not.toContain(s);
	}

	// 15. Object spread
	const spread = { ...adapter };
	const spreadStr = JSON.stringify(spread);
	for (const s of sentinels) {
		expect(spreadStr, `${label}: leak via {...adapter} (${s})`).not.toContain(s);
	}
}

describe('Decision 11 — adapter back-channel closure', () => {
	it('createSimpleXAdapter does not leak SimpleXClient via any reflection vector', () => {
		const client = makeSentinelClient();
		const adapter = createSimpleXAdapter(client);
		assertNoLeak(adapter, 'createSimpleXAdapter');
	});

	it('cast access to common substrate-property names returns undefined', () => {
		const client = makeSentinelClient();
		const adapter = createSimpleXAdapter(client);
		expect((adapter as Record<string, unknown>)['client']).toBeUndefined();
		expect((adapter as Record<string, unknown>)['simpleXClient']).toBeUndefined();
		expect((adapter as Record<string, unknown>)['_client']).toBeUndefined();
	});
});
