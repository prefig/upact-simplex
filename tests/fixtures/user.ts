import type { LocalProfile, User } from '../../src/client.js';

/**
 * Build a SimpleX substrate `User` for tests.
 *
 * Defaults are deliberately substrate-shaped — every field that exists on
 * a real SimpleX User is present here, including the ones the adapter
 * MUST NOT surface (`userId`, `userContactId`, `activeOrder`, full
 * `profile` object). Privacy-assertion tests rely on these defaults to
 * verify that the four-field UserIdentity does not leak any of them.
 */
export function makeUser(overrides: Partial<User> = {}): User {
	return {
		userId: 1,
		agentUserId: '6f3d8b8c-5a91-4e37-9aa3-a0b3a8a5a5a5',
		userContactId: 1,
		localDisplayName: 'Alice',
		profile: makeProfile(),
		activeUser: true,
		activeOrder: 0,
		...overrides,
	};
}

export function makeProfile(overrides: Partial<LocalProfile> = {}): LocalProfile {
	return {
		displayName: 'Alice',
		fullName: 'Alice Example',
		image: undefined,
		...overrides,
	};
}
