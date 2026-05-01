/**
 * @prefig/upact-simplex — SimpleX Chat adapter for upact.
 *
 * License: Apache-2.0 (the adapter package and SimpleXClient interface).
 * Reference SimpleXClient implementations that wrap the AGPL-3 simplex-chat
 * package live in a separate sibling package; this package itself does not
 * propagate AGPL.
 */

export {
	SimpleXUpactAdapter,
	SubstrateUnavailableError,
	type SimpleXCredential,
} from './adapter.js';

export { userToIdentity } from './identity-mapper.js';
export { capabilitiesFromUser } from './capabilities.js';

export type {
	SimpleXClient,
	User,
	LocalProfile,
	DaemonError,
} from './client.js';
export { isDaemonError } from './client.js';

export type {
	UserIdentity,
	IdentityLifecycle,
	Capability,
	Session,
	AuthError,
	IdentityPort,
	IdentityDecayAware,
} from '@prefig/upact';
