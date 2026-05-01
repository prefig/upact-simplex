import { vi } from 'vitest';
import type { SimpleXClient } from '../../src/client.js';
import { makeUser } from './user.js';

export interface MockSimpleXClient {
	setActiveUser: ReturnType<typeof vi.fn>;
	createActiveUser: ReturnType<typeof vi.fn>;
	currentUser: ReturnType<typeof vi.fn>;
	hideActiveUser: ReturnType<typeof vi.fn>;
}

/**
 * Build a typed mock SimpleXClient for tests. Returns the underlying
 * mock alongside the SimpleXClient-shaped object so individual tests can
 * assert against the spies.
 */
export function makeClient(
	overrides: Partial<MockSimpleXClient> = {},
): { client: SimpleXClient; mock: MockSimpleXClient } {
	const mock: MockSimpleXClient = {
		setActiveUser: vi.fn().mockResolvedValue(makeUser()),
		createActiveUser: vi.fn().mockResolvedValue(makeUser()),
		currentUser: vi.fn().mockResolvedValue(makeUser()),
		hideActiveUser: vi.fn().mockResolvedValue(undefined),
		...overrides,
	};
	return { client: mock as unknown as SimpleXClient, mock };
}
