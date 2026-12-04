/*
	Build-time metadata from the host and loaded microfrontends (webpack MANIFEST_*).
	Microfrontends call app.registerManifest when their module loads; About lists entries here.

	Example entry:
		{
			id: 'lmio_observability_webui',
			displayName: 'LogMan.io Observability WebUI',
			version: 'v1.0.0',
			created_at: '2025-01-01T00:00:00.000Z',
		}
*/

import MOCK_MANIFEST_ENTRIES from './manifestRegistryMockData.js';

export class ManifestRegistry {
	constructor() {
		this.manifests = new Map();
	}

	register(entry) {
		if (entry == null || typeof entry !== 'object') {
			console.warn('Application: manifest entry must be an object');
			return;
		}

		const manifestId = String(entry.id ?? '').trim();
		if (!manifestId) {
			console.warn('Application: manifest entry requires a non-empty id');
			return;
		}

		this.manifests.set(manifestId, {
			...entry,
			id: manifestId,
			displayName: entry.displayName ?? manifestId,
		});
	}

	list() {
		return [...this.manifests.values()].sort((a, b) => String(a.displayName).localeCompare(String(b.displayName)));
	}

	/** Development-only sample apps for About / DataTable UI testing. */
	registerMockManifests() {
		for (const entry of MOCK_MANIFEST_ENTRIES) {
			this.register(entry);
		}
	}
}
