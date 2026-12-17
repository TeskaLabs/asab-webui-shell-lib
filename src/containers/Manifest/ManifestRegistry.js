/*
	Build-time metadata from the host and loaded microfrontends (webpack MANIFEST_*).

	Expected entry shape (string fields only):
		{
			id: 'lmio_observability_webui',           // required, non-empty string
			displayName: 'LogMan.io Observability WebUI', // optional string; defaults to id
			version: 'v1.0.0',                        // optional string; omitted when missing/invalid
			created_at: '2025-01-01T00:00:00.000Z',   // optional string (ISO timestamp)
		}

	Missing optional fields are silent; wrong types log a warning. displayName falls back to id;
	version and 	created_at are stored as undefined when not a valid string. Entries without a
	valid non-empty id are not registered.
*/

import MOCK_MANIFEST_ENTRIES from './manifestRegistryMockData.js';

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
	}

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

		this.manifests.set(manifestId, {
			id: manifestId,
			displayName,
			version,
			created_at,
		});
	}

	list() {
		return [...this.manifests.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
	}

	/** Development-only sample apps for About / DataTable UI testing. */
	registerMockManifests() {
		for (const entry of MOCK_MANIFEST_ENTRIES) {
			this.register(entry);
		}
	}
}
