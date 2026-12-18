/*
	Build-time metadata from the host and loaded microfrontends (webpack MANIFEST_*).

	Expected entry shape (string fields only):
		{
			id: 'lmio_observability_webui',           // required, non-empty string
			displayName: 'LogMan.io Observability WebUI', // optional string; defaults to id
			version: 'v1.0.0',                        // optional string; omitted when missing/invalid
			created_at: '2025-01-01T00:00:00.000Z',   // optional string (ISO timestamp)
			kind: 'module',                           // optional: host | container | module (default module)
		}

	Missing optional fields are silent; wrong types log a warning. displayName falls back to id;
	version and created_at are stored as undefined when not a valid string. kind defaults to module.
	Entries without a valid non-empty id are not registered.
	list() orders host first, then container, then module; each tier sorted by displayName.
*/

import MOCK_MANIFEST_ENTRIES from './manifestRegistryMockData.js';

const MANIFEST_KINDS = new Set(['host', 'container', 'module']);

const MANIFEST_KIND_SORT_ORDER = {
	host: 0,
	container: 1,
	module: 2,
};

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

function parseManifestKind(value) {
	const kind = parseManifestString(value);
	if (kind == null) {
		return 'module';
	}

	if (!MANIFEST_KINDS.has(kind)) {
		console.warn(`Application: manifest kind must be one of: ${[...MANIFEST_KINDS].join(', ')}`);
		return 'module';
	}

	return kind;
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
		const kind = parseManifestKind(entry.kind);

		this.manifests.set(manifestId, {
			id: manifestId,
			displayName,
			version,
			created_at,
			kind,
		});
	}

	list() {
		return [...this.manifests.values()].sort((a, b) => {
			const tier = MANIFEST_KIND_SORT_ORDER[a.kind] - MANIFEST_KIND_SORT_ORDER[b.kind];
			if (tier !== 0) {
				return tier;
			}

			return a.displayName.localeCompare(b.displayName);
		});
	}

	/** Development-only sample apps for About / DataTable UI testing. */
	registerMockManifests() {
		for (const entry of MOCK_MANIFEST_ENTRIES) {
			this.register(entry);
		}
	}
}
