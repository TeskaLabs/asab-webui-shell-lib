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

		// Load Library pack for the current language (overrides app locales).
		await this.loadLibraryLocalization(i18n.language);

		// Subscribe after the initial load so dropdown changes reload the pack once
		i18n.on('languageChanged', async (language) => {
			await this.loadLibraryLocalization(language);
		});

		this.App.removeSplashScreenRequestor(this);
	}


	addSource(promise) {
		this.Sources.push(promise);
	}

	/*
		Adds a library source for localization.
		@param {string} path - The path in the library.

		Usage:
			in the main.js file of the microfrontend application add the following line:
			app.Services?.I18nService.addLibrarySource('path/to/localization');
		
		All available translations are merged and the priority/precedence (when there are duplicate keys) is the following:
			1. Library
			2. Microfrontend (src/locales)
			3. Container (public/locales)
	*/
	addLibrarySource(path = '') {
		const tenantService = this.App.Services.TenantService;
		const basePath = path ? `/library/item/Localization/${path}` : `/library/item/Localization`;

		if (!tenantService) {
			console.warn('TenantService not available, skipping Library localization source.');
			return;
		}

		this.Sources.push(async (language, namespace) => {
			const currentTenant = tenantService.getCurrentTenant();

			if (!currentTenant) {
				console.debug('Current tenant not available, skipping Library localization source.');
				return {};
			}

			try {
				const ASABLibraryAPI = this.App.axiosCreate('asab-library');
				const response = await ASABLibraryAPI.get(
					`${basePath}/${language}/${namespace}.json`,
					{
						params: { tenant: currentTenant }
					}
				);

				return response.data;
			} catch (error) {
				console.error(`Failed to load localization from Library for ${language}/${namespace}:`, error.message);
				return {};
			}
		});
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
			   { "Sidebar": { "Collapse": "Coll" } } >> Sidebar|Library
			2. Flat string: overrides every matching string leaf in the bundle
			   { "Collapse": "Coll" } >> Sidebar|Collapse, App1|Collapse, App2|Collapse, ...
			3. If both apply to the same key then the nested path wins

		Runs automatically:
			- on app init for the current language
			- on every language change (dropdown) for the selected language
			→ GET /library/item/Localization/{language}.json
	*/
	async loadLibraryLocalization(language) {
		if (!language) {
			return;
		}

		const tenantService = this.App.Services.TenantService;
		const currentTenant = tenantService?.getCurrentTenant();
		if (!currentTenant) {
			console.warn('Tenant not available, skipping import of localization from Library.');
			return;
		}

		try {
			const ASABLibraryAPI = this.App.axiosCreate('asab-library');
			const response = await ASABLibraryAPI.get(
				`/library/item/Localization/${language}.json`,
				{ params: { tenant: currentTenant } }
			);

			const data = response.data;
			if (!data || typeof data !== 'object' || Array.isArray(data)) {
				return;
			}

			// Translations from Library have the highest priority
			const defaultNS = i18n.options.defaultNS;
			const namespace = Array.isArray(defaultNS) ? defaultNS[0] : (defaultNS || 'translation');

			// 1. Global overrides: top-level string keys → every matching string leaf
			//    (read-only walk, sparse patch; skipped when there are no flat string keys)
			const patch = buildGlobalOverridesPatch(i18n.getResourceBundle(language, namespace), data);
			if (patch !== null) {
				i18n.addResourceBundle(language, namespace, patch, true, true, { silent: true, skipCopy: true });
			}

			// 2. Native deep+overwrite merge; nested paths / top-level keys applied last so they win
			i18n.addResourceBundle(language, namespace, data, true, true, { skipCopy: true });
		} catch (_) {
			// Ignore errors as it does not need to be thrown
		}
	}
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
