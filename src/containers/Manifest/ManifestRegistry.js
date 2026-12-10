/*
	Build-time metadata from the host and loaded microfrontends (webpack MANIFEST_*).

	Example entry:
		{
			id: 'lmio_observability_webui',
			displayName: 'LogMan.io Observability WebUI',
			version: 'v1.0.0',
			created_at: '2025-01-01T00:00:00.000Z',
		}
*/

export class ManifestRegistry {
	constructor(app) {
		this.App = app;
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
}
