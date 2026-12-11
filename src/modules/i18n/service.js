import { Service } from 'asab_webui_components';
import Axios from 'axios';
import i18n from "i18next";
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from "react-i18next";
import { escapeHtmlMinimal } from './escapeHtmlMinimal.jsx';
export default class I18nService extends Service {

	constructor(app, name="I18nService") {
		super(app, name);
		app.addSplashScreenRequestor(this);

		this.Sources = [];

		var config = this.App.Config.get('i18n');
		if (config === undefined) {
			config = {
				debug: true
			}
		}

		// config.supportedLngs is not an array but some faked array crap so we need to convert that
		var supportedLngs = []
		for (var i in config.supportedLngs) {
			supportedLngs.push(config.supportedLngs[i]);
		}
		config.supportedLngs = supportedLngs;

		// Missing keys are displayed without the namespace
		config.parseMissingKeyHandler = (key) => {
			var n = key.lastIndexOf("|");
			if (n > 0) {
				return key.slice(n+1);
			}
			return key;
		}

		// Set default key separator
		config.keySeparator = "|";

		// Keep escaping on
		config.interpolation = {
			...(config.interpolation || {}),
			escapeValue: true,
			escape: escapeHtmlMinimal,
		};

		// Re-render when Library overrides land via addResourceBundle (store "added").
		// Default bindI18nStore is empty, so languageChanged alone would leave stale app strings
		// until the next unrelated render after an async Library load.
		config.react = {
			...(config.react || {}),
			bindI18n: config.react?.bindI18n ?? 'languageChanged',
			bindI18nStore: config.react?.bindI18nStore || 'added removed',
		};

		this.Sources.push(async (language, namespace) => {
			// This will load locales from the shell application `public/locales` folder
			const response = await Axios.get(`locales/${language}/${namespace}.json`);
			return response.data;
		});

		this.Backend = {
			type: "backend",

			init: (services, backendOptions, i18nextOptions) => {
			},

			read: (language, namespace, callback) => {
				// Prepare all promises that obtain (downloads) translations for a given language and namespace
				const promises = this.Sources.flatMap((source) => source(language, namespace))

				return new Promise(async function(resolve, reject) {

					// Execute prepared promises
					const bundles = await Promise.all(promises.map(p => p.catch(err => {
						console.warn("Failed to load locales:", err);
						return {}; // Skip errors
					})));

					// Combine downloaded bundles into a one
					let combined = bundles.reduce((accumulator, currentObject) => {
						return { ...accumulator, ...currentObject };
					}, {});

					// Set the combined bundle to i18n
					resolve(callback(null, combined));
				})
			},
		};

		this.i18n = i18n
			.use(this.Backend)
			.use(initReactI18next)
			.use(LanguageDetector)
			.init(config, (err, t) => {
				if (err) {
					console.log('Failed to load localizations:', err);
				}
			});
	}


	async initialize() {
		await this.i18n
		await i18n.reloadResources();

		i18n.on('languageChanged', async (language) => {
			await this.loadLibraryLocalization(language);
		});

		this.App.removeSplashScreenRequestor(this);

		// Trigger the load of the localization after the splash not to block the app initialization
		setTimeout(() => {
			this.loadLibraryLocalization(i18n.language);
		}, 0);
	}


	addSource(promise) {
		this.Sources.push(promise);
	}

	/*
		Loads one combined localization file per language from Library

		All available translations are merged and the priority/precedence (when there are duplicate keys) is the following:
			1. Library
			2. Microfrontend (src/locales)
			3. Container (public/locales)

		Library layout:
			Localization/
				en.json
				cs.json
				pl.json
				...

		Override rules (Library wins over app locales):
			1. Nested path: same shape as locale JSON, overrides that path only
			   { "Sidebar": { "Collapse": "Coll" } } >> Sidebar|Collapse
			2. Flat string: overrides every matching string leaf in the bundle
			   { "Collapse": "Coll" } >> Sidebar|Collapse, App1|Collapse, ...
			3. If both apply to the same key then the nested path wins
			   Flat strings are applied only in pass 1 (never re-merged in pass 2),
			   so they cannot replace an existing object branch (e.g. Sidebar).

		Runs automatically:
			- after init for the current language
			- on every language change (dropdown) for the selected language
			→ GET /library/item/Localization/{language}.json
	*/
	async loadLibraryLocalization(language) {
		if (!language) {
			return;
		}

		const tenantService = this.App?.Services?.TenantService;
		const currentTenant = tenantService?.getCurrentTenant();
		if (!currentTenant) {
			console.warn('Tenant not available, skipping import of localization from Library.');
			return;
		}

		try {
			const ASABLibraryAPI = this.App.axiosCreate('asab-library');
			const response = await ASABLibraryAPI.get(
				`/library/item/Localization/${language}.json`,
				{
					params: {
						tenant: currentTenant,
						optimistic: true, // optimistic: true is a speculative param which returns 200 even if the file is not found
					},
					timeout: 10000, // Bound the wait so a hung Library connection cannot stall splash / language switch
					headers: {
						'X-Networking-Indicator': 'off',
					},
				}
			);

			const data = response.data;
			if (!data || typeof data !== 'object' || Array.isArray(data)) {
				return;
			}

			// Translations from Library have the highest priority
			const defaultNS = i18n.options.defaultNS;
			const namespace = Array.isArray(defaultNS) ? defaultNS[0] : (defaultNS || 'translation');

			const nested = pickNestedLibraryEntries(data);

			// 1. Flat string overrides: every matching string leaf (only place flats are applied)
			const patch = buildGlobalOverridesPatch(i18n.getResourceBundle(language, namespace), data);
			if (patch !== null) {
				// Silent only if nested merge will emit "added", else it would notify react and cause re-render
				i18n.addResourceBundle(language, namespace, patch, true, true, {
					silent: nested !== null,
					skipCopy: true,
				});
			}

			// 2. Nested path overrides only: exclude flat strings so i18next overwrite cannot replace an object branch with a string
			if (nested !== null) {
				i18n.addResourceBundle(language, namespace, nested, true, true, { skipCopy: true });
			}
		} catch (_) {
			// Ignore errors as it does not need to be thrown
		}
	}
}

/*
	Top-level non-string entries from the Library file (path-shaped overrides).
	Flat strings are excluded
*/
function pickNestedLibraryEntries(library) {
	let nested = null;

	for (const key of Object.keys(library)) {
		const value = library[key];
		if (typeof value === 'string') {
			continue;
		}
		if (nested === null) {
			nested = {};
		}
		nested[key] = value;
	}

	return nested;
}

/*
	Global Library overrides: top-level STRING keys of the Library file override
	every string leaf with the same key name anywhere in the existing bundle.
	Returns a sparse patch (only changed paths) or null when nothing matches.
	Read-only with respect to `bundle` (does not mutate shared locale modules).
*/
function buildGlobalOverridesPatch(bundle, library) {
	if (!bundle) {
		return null;
	}

	let overrides = null;
	for (const key of Object.keys(library)) {
		const value = library[key];
		if (typeof value === 'string') {
			if (overrides === null) {
				overrides = new Map();
			}
			overrides.set(key, value);
		}
	}

	if (overrides === null) {
		return null;
	}

	return collectOverrides(bundle, overrides);
}

function collectOverrides(node, overrides) {
	let patch = null;

	for (const key of Object.keys(node)) {
		const value = node[key];

		if (typeof value === 'string') {
			const override = overrides.get(key);
			if (override !== undefined && override !== value) {
				if (patch === null) {
					patch = {};
				}
				patch[key] = override;
			}
		} else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
			const nested = collectOverrides(value, overrides);
			if (nested !== null) {
				if (patch === null) {
					patch = {};
				}
				patch[key] = nested;
			}
		}
	}

	return patch;
}
