/*
	Build-time metadata from the host and loaded microfrontends (webpack MANIFEST_*).

	Expected entry shape:
		{
			id: 'lmio_observability_webui',           // required, non-empty string
			displayName: 'LogMan.io Observability WebUI', // optional string; defaults to id
			version: 'v1.0.0',                        // optional string; omitted when missing/invalid
			created_at: '2025-01-01T00:00:00.000Z',   // optional string (ISO timestamp)
			container: true,                          // optional boolean; federation page-entry capable
		}

	String fields: missing optional values are silent; wrong types log a warning.
	Entries without a valid non-empty id are not registered.

	Apps with container: true compete at runtime; the first to register becomes the active
	container (_activeContainerId). Later container-capable apps are stored like any remote.
	All other apps use register() with no container flag.
	list() puts the active container first, then sorts by displayName.
*/

// Manifest string field: trimmed string, or undefined if missing/invalid (warns on invalid type).
function parseManifestString(value) {
	if (value == null) {
		return undefined;
	}

	if (typeof value !== 'string') {
		console.warn('Application: manifest field must be a string');
		return undefined;
	}

	return value.trim();
}

export class ManifestRegistry {
	constructor(app) {
		this.App = app;
		this.manifests = new Map();
		this._activeContainerId = undefined;
	}

	/*
		Register build metadata. Container-capable entries (container: true) set _activeContainerId
		only when no active container is registered yet; otherwise they are stored like remotes.
	*/
	register(entry) {
		if (entry == null || typeof entry !== 'object' || Array.isArray(entry)) {
			console.warn('Application: manifest entry must be an object');
			return;
		}

		const manifestId = parseManifestString(entry.id);
		if (!manifestId) {
			console.warn('Application: manifest entry requires a non-empty id');
			return;
		}

		const displayName = parseManifestString(entry.displayName) ?? manifestId;
		const version = parseManifestString(entry.version);
		const created_at = parseManifestString(entry.created_at);
		const containerCapable = entry.container === true;

		// First container: true wins: matches module init order (host shell before federated remotes).
		if (containerCapable && this._activeContainerId == null) {
			this._activeContainerId = manifestId;
		}

		this.manifests.set(manifestId, {
			id: manifestId,
			displayName,
			version,
			created_at,
		});
	}

	list() {
		const activeContainerId = this._activeContainerId;
		return [...this.manifests.values()].sort((a, b) => {
			// About screen: federation host first (first container: true to register), then remotes by name.
			const aIsActiveContainer = a.id === activeContainerId;
			const bIsActiveContainer = b.id === activeContainerId;
			if (aIsActiveContainer !== bIsActiveContainer) {
				return aIsActiveContainer ? -1 : 1;
			}

			return a.displayName.localeCompare(b.displayName);
		});
	}
}
