import React, { lazy } from 'react';
import { Module } from 'asab_webui_components';

import { AuthHeaderDropdown } from './header';
import reducer from './reducer';
import { types } from './actions';
import { SET_NAVIGATION_ITEMS } from '../../actions';
import { SeaCatAuthApi } from './api';
import { locationReplace } from '../../components/locationReplace';
import { extractTenantFromUrl } from '../../utils/extractTenantFromUrl';

// TODO: Use SessionExpirationAlert only after proper fix of the component
import { SessionExpirationAlert }from './components/SessionExpirationAlert';
const AccessControlScreen = lazy(() => import('./screens/AccessControlScreen'));

export default class AuthModule extends Module {

	constructor(app, name) {
		super(app, "AuthModule");

		if (typeof OAUTH_TOKENS !== 'undefined') {
			// Read OAuth tokens from webpack.dev.js settings ... this is development mode only
			// Example from webpack.dev.js:
			// new webpack.DefinePlugin({
			//  ....
			// 	'OAUTH_TOKENS': JSON.stringify({
			// 		"internal": true,
			// 		"access_token": "eyJh...SbVaw"
			// 	})
			// }),
			this.OAuthTokens = OAUTH_TOKENS;
		} else {
			// Read OAuth tokens from session storage
			this.OAuthTokens = JSON.parse(sessionStorage.getItem('SeaCatOAuth2Tokens'));
		}

		this.UserInfo = null;
		this.Api = new SeaCatAuthApi(app);
		this.RedirectURL = window.location.href;
		this.MustAuthenticate = true; // Setting this to false means, that we can operate without authenticated user
		app.ReduxService.addReducer("auth", reducer);
		this.App.addSplashScreenRequestor(this);
		this.Authorization = this.App.Config.get("authorization"); // Get authorization settings from configuration

		this.SessionExpiration = null; // Session expiration as defined in user info
		this.sessionValidationInterval = null; // Initialize session validation interval
		this._sessionExpired = false; // Guard which ensures _triggerSessionExpired() runs at most once
		this._renewPromise = null; // In-flight _renewSession() run shared by all callers
		this._unsubscribeLifecycle = null; // Unsubscribe function for the Application.lifecycle! subscription (set by _markAuthPageActive)

		// Login-loop protection counts consecutive login redirects and resets on auth success
		const _n = parseInt(sessionStorage.getItem('SeaCatLoginAttempts') || '0', 10);
		this._loginAttempts = Number.isFinite(_n) ? _n : 0;

		// Access control screen
		app.Router.addRoute({
			path: '/auth/access-control',
			end: true,
			name: 'Access control',
			component: AccessControlScreen,
			resource: "*"
		});
	}

	async initialize() {
		const headerService = this.App.locateService("HeaderService");
		headerService.addComponent({
			component: AuthHeaderDropdown,
			componentProps: { AuthModule: this },
			order: 700
		});

		if (typeof MOCK_USERINFO !== 'undefined') {
			/* This section is only for DEV purposes! */
			await this.simulateUserinfo(MOCK_USERINFO);
			/* End of DEV section */
		} else {
			// Check the query string for 'code'
			var qs = new URLSearchParams(window.location.search);
			const authorization_code = qs.get('code');

			// Checking error type in params
			const errorType = qs.get('error');
			if ((errorType != undefined) && (errorType != 'tenant_access_denied')) {
				/*
					If error appears in the URL search params and is NOT
					tenant_access_denied, user will stay in splashscreen
					with Access denied card
				*/
				return;
			}

			/*
				Duplicated tabs clone sessionStorage and SeaCatAuthTabActive is set
				while the tab is live and cleared on pagehide (refresh/close).
				If the flag (SeaCatAuthTabActive) is still present at startup,
				then its evaluated as a clone and it drops tokens and re-authenticate.
				Skipping the evaluation during the OAuth `code` redirect
			*/
			if (authorization_code === null && this.OAuthTokens != null && sessionStorage.getItem('SeaCatAuthTabActive')) {
				this.OAuthTokens = null;
				sessionStorage.removeItem('SeaCatOAuth2Tokens');
				sessionStorage.removeItem('SeaCatAuthTabActive');
				await this._attemptLogin(this.RedirectURL, false);
				return;
			}

			if (authorization_code !== null) {
				await this._exchangeCodeForTokens(authorization_code);
				// Remove 'code' from a query string
				qs.delete('code');

				const stateIndex = qs.get("state");
				let state = "";
				// Check if stateIndex is present, eventually return empty state string
				if (stateIndex != undefined) {
					// Check if oauth2_state_ is present, eventually return empty string
					if (localStorage.getItem(`oauth2_state_${stateIndex}`) != undefined) {
						state = localStorage.getItem(`oauth2_state_${stateIndex}`);
					}
				}
				localStorage.removeItem(`oauth2_state_${stateIndex}`);

				// Remove 'state' from a query string
				qs.delete("state");

				// Construct the new URL without `code` in the query string
				// For this case, condition on empty qs string is sufficient and tested
				let reloadUrl;
				if (qs.toString() == '') {
					// Remove `?` part from URL completely, if empty
					reloadUrl = window.location.pathname + state; // part form localstorage instead of hash
				} else {
					reloadUrl = window.location.pathname + '?' + qs.toString() + state; // part form localstorage instead of hash
				}

				// Reload the app with `code` removed
				await locationReplace(reloadUrl);
			}

			// Do we have an oauth token (we are authorized to use the app)
			if (this.OAuthTokens != null) {
				// Update the user info
				let result = await this.updateUserInfo();
				if (!result) {
					// User info not found - go to login
					sessionStorage.removeItem('SeaCatOAuth2Tokens');
					sessionStorage.removeItem('SeaCatAuthTabActive');
					let force_login_prompt = false;
					await this._attemptLogin(this.RedirectURL, force_login_prompt);
					return;
				}

				// Mark current tab as holding an active auth session
				this._markAuthPageActive();

				// Add interceptor with Bearer token in the Header into axios calls
				this.App.addAxiosInterceptor(this.authInterceptor());
				// Add response error interceptor to handle 401 Unauthorized globally
				this.App.addAxiosResponseErrorInterceptor(this.unauthorizedInterceptor());
				// Add webSocket interceptor with Bearer token into websocket calls
				this.App.addWebSocketInterceptor(this.webSocketAuthInterceptor());


				// Authorization of the user based on tenant access
				if (this.App.Config.get("authorization") !== "disabled" && this.App.Services.TenantService) {
					// Tenant access validation
					let tenantAuthorized = this.validateTenant();
					if (!tenantAuthorized) {
						// If tenant not authorized, redirect to Access denied card
						let force_login_prompt = false;
						await this._attemptLogin(this.RedirectURL, force_login_prompt);
						return;
					}
				}

				// Validate resources of items and children in navigation (resource validation depends on tenant)
				if (this.App.AppStore && this.App.Services.TenantService && (this.UserInfo !== null)) {
					let currentTenant = this.App.Services.TenantService.getCurrentTenant();
					let resources = this.UserInfo.resources ? this.UserInfo.resources[currentTenant] : [];
					/*
						When switching between tenants,
						we need to force authorization to obtain
						correct data (resources) for particular
						tenant (this is unavailable until auth token is updated)
					*/
					if (resources == undefined) {
						let force_login_prompt = false;
						await this._attemptLogin(this.RedirectURL, force_login_prompt);
						return;
					}

					this.App?.AppStore?.dispatch?.({ type: types.AUTH_RESOURCES, resources: resources });
					this.validateNavigation({resources});
				}

				if (this.UserInfo != null) {
					await this._startSessionExpirationValidation(); // Start session validation
				}
			}

			if ((this.UserInfo == null) && (this.MustAuthenticate)) {
				let force_login_prompt = false;
				await this._attemptLogin(this.RedirectURL, force_login_prompt);
				return;
			}
		}

		// Authorization completed successfully so reset the login-loop counter
		this._loginAttempts = 0;
		sessionStorage.removeItem('SeaCatLoginAttempts');
		this.App.removeSplashScreenRequestor(this);
	}

	authInterceptor() {
		const interceptor = config => {
			config.headers['Authorization'] = 'Bearer ' + this.OAuthTokens['access_token'];
			return config;
		}
		return interceptor;
	}

	// Handle 401 Unauthorized responses from the server
	unauthorizedInterceptor() {
		return async (error) => {
			if (error?.response?.status !== 401) return;

			// If session expired, do not continue
			if (this._sessionExpired) return;

			// Ignore 401s from auth endpoints themselves to avoid loops
			const requestBaseURL = error?.config?.baseURL;
			const requestPath = error?.config?.url;
			const oidcURL = this.App.getServiceURL('openidconnect');
			const seacatAuthURL = this.App.getServiceURL('seacat-auth');
			// Ignore 401 requests from the oidc service (token/userinfo endpoints) to avoid refresh loops
			// For seacat-auth, only ignore the internal /openidconnect/* sub-path (used by the internal userinfo call)
			if (requestBaseURL && (
				requestBaseURL === oidcURL ||
				(requestBaseURL === seacatAuthURL && (
					requestPath === '/openidconnect' || requestPath?.startsWith('/openidconnect/')
				))
			)) {
				return;
			}

			// Each refresh invalidates the previous access token server-side, so only a 401 for the current token can mean an invalid session
			if (error?.config?.headers?.get?.('Authorization') !== `Bearer ${this.OAuthTokens?.access_token}`) {
				return;
			}

			// Await so sessionExpired is set before callers reach addAlertFromException
			const { userInfoUpdated } = await this._renewSession();
			if (userInfoUpdated === false) {
				this._triggerSessionExpired();
			}
		};
	}

	webSocketAuthInterceptor() {
		// Return a function to ensure that the token is always current and not static
		return () => `access_token_${this.OAuthTokens['access_token']}`;
	}

	async simulateUserinfo(mock_userinfo) {
		/*
			This method takes parameters from wepack.dev.js settings

			plugins: [
				...
				new webpack.DefinePlugin({
					'MOCK_USERINFO': JSON.stringify({  // Inject mocked UserInfo object, this means the application will NOT require user authorization
						"username": "johndev",
						"email": "dev@dev.de",
						"phone": "123456789",
						"resources": ["authz:superuser"],
						"roles": ["default/Admin"],
						"sub": "devdb:dev:1abc2def3456",
						"tenants": ["default"]
					})
				}),
				...
			],

		*/
		this.App.addAlert("warning", "ASABAuthModule|You are using MOCK_USERINFO!", 1, true);
		let mockParams = mock_userinfo;
		if (mockParams.resources) {
			mockParams["resources"] = Object.values(mockParams.resources)
		}
		if (mockParams.roles) {
			mockParams["roles"] = Object.values(mockParams.roles)
		}
		if (mockParams.tenants) {
			mockParams["tenants"] = Object.values(mockParams.tenants)
		}

		if (this.App.AppStore) {
			this.App.AppStore.dispatch?.({ type: types.AUTH_USERINFO, payload: mockParams });
			this.App.AppStore.dispatch?.({ type: types.AUTH_RESOURCES, resources: mockParams["resources"] });
		}

		/** Check for TenantService and pass tenants list obtained from userinfo */
		let availableTenants = mockParams.tenants;
		if (this.App.Services.TenantService) {
			await this.App.Services.TenantService.setTenants(availableTenants, this._getAuthorizedTenant(mockParams));
		}
	}

	logout() {
		this.App.addSplashScreenRequestor(this);

		this._stopSessionExpirationValidation(); // Stop session validation and clear the timeout

		// Clear login-loop counter so a fresh login after logout starts from 0
		this._loginAttempts = 0;
		sessionStorage.removeItem('SeaCatLoginAttempts');

		sessionStorage.removeItem('SeaCatOAuth2Tokens');
		sessionStorage.removeItem('SeaCatAuthTabActive');
		const promise = this.Api.logout(this.OAuthTokens['access_token'])
		if (promise == null) {
			window.location.reload();
		}

		promise.then(response => {
			window.location.reload();
		}).catch((error) => {
			window.location.reload();
		});
	}

	validateNavigation({resources}) {
		const state = this.App.AppStore.getState();
		let navItems = state.navigation?.navItems;
		let authorizedNavItems = [];
		navItems && navItems.map((itm, idx) => {
			if (resources.indexOf('authz:superuser') !== -1) {
				// If user is superuser, validate every navigation item
				authorizedNavItems.push(itm);
			} else {
				if (itm.resource) {
					if (itm.children) {
						itm.children = this._validateChildrenNav(itm, resources);
					}
					// Item validation
					let access_auth = this._validateItemNav(itm.resource, resources);
					if (access_auth == true) {
						authorizedNavItems.push(itm);
					}
				} else {
					if (itm.children) {
						itm.children = this._validateChildrenNav(itm, resources);
						if (itm.children.length > 0) {
							authorizedNavItems.push(itm);
						}
					}
				}
			}
		})
		this.App.AppStore.dispatch?.({ type: SET_NAVIGATION_ITEMS, navItems: authorizedNavItems });
	}

	// Validate sidebar's item children
	_validateChildrenNav(itm, resources) {
		// Item's children validation
		let authorizedNavChildren = [];
		itm.children.map((child, id) => {
			if (child.resource) {
				let access_auth = this._validateItemNav(child.resource, resources);
				if (access_auth == true) {
					authorizedNavChildren.push(child);
				}
			}
		})
		return authorizedNavChildren;
	}

	// Validate sidebar items
	_validateItemNav(resource, resources) {
		let valid = resources ? resources.indexOf(resource) !== -1 : false;
		// If user is superuser, then item is enabled
		if (resources.indexOf('authz:superuser') !== -1) {
			valid = true;
		}
		return valid;
	}

	// Validate tenant access
	validateTenant() {
		let resources = [];
		let tenants = [];
		let currentTenant = this.App.Services.TenantService.getCurrentTenant();
		if (this.UserInfo !== null) {
			resources = this.UserInfo.resources ? this.UserInfo.resources[currentTenant] : [];
			tenants = this.UserInfo.tenants ? this.UserInfo.tenants : [];
			if (tenants == null || tenants.length === 0) {
				// Fallback to tenant from resources if tenants list is not available
				tenants = Object.keys(this.UserInfo.resources ?? {}).filter(tenant => tenant !== '*');
			}
		}
		let valid = tenants ? tenants.indexOf(currentTenant) !== -1 : false;
		// If user is superuser, then tenant access is granted
		if ((resources) && (resources.indexOf('authz:superuser') !== -1)) {
			valid = true;
		}
		return valid;
	}

	/*
		Returns true on success, false when the token is rejected (401)
		and undefined on a transient error (network, 5xx) which keeps the current user info
	*/
	async updateUserInfo() {
		const internal = this.OAuthTokens.internal || false;

		let response;
		try {
			response = await this.Api.userinfo(this.OAuthTokens.access_token, internal);
		}
		catch (err) {
			console.error("Failed to update user info", err);
			if (err?.response?.status !== 401) {
				return undefined;
			}
			this.UserInfo = null;
			if (this.App.AppStore) {
				this.App.AppStore.dispatch?.({ type: types.AUTH_USERINFO, payload: this.UserInfo });
			}
			return false;
		}
		this.UserInfo = response.data;

		if (internal) {
			// If the resource is `{'*': [....]}` then it is a global resources token (i.e. for API keys)
			const resources = response.data.resources;
			const isGlobalResources = resources != null
				&& typeof resources === 'object'
				&& !Array.isArray(resources)
				&& Object.keys(resources).length === 1
				&& Array.isArray(resources['*']);

			if (isGlobalResources) {
				const tenant = extractTenantFromUrl(); 
				if (tenant) {
					// Monkey patch the userinfo to add the tenant and resources
					this.UserInfo['tenants'] = [tenant];
					this.UserInfo['resources'][tenant] = resources['*'];
				} else {
					console.error("Tenant not found in URL - if the global resources token is used, the tenant must be specified in the URL");
					this.UserInfo = null;
					this.SessionExpiration = null;
					this.App?.AppStore?.dispatch?.({ type: types.AUTH_USERINFO, payload: null });
					return false;
				}
			}
		}

		this.SessionExpiration = response.data?.exp;

		if (this.App.AppStore) {
			this.App.AppStore.dispatch?.({ type: types.AUTH_USERINFO, payload: this.UserInfo });
		}

		// Check for TenantService and pass tenants list obtained from userinfo resources
		let availableTenants = this.UserInfo.tenants;
		if (availableTenants == null || availableTenants.length === 0) {
			// Fallback to tenant from resources if tenants list is not available
			availableTenants = Object.keys(this.UserInfo.resources ?? {}).filter(tenant => tenant !== '*');
		}
		if (this.UserInfo?.tenants == null) {
			// This is a monkey patch to add the tenants list to the userinfo if missing
			this.UserInfo['tenants'] = availableTenants;
		}
		if (this.App.Services.TenantService) {
			await this.App.Services.TenantService.setTenants(
				availableTenants,
				this._getAuthorizedTenant(this.UserInfo)  // Get the authorized tenant
			);
		}

		return true;
	}

	// Method for obtaining and storing the OAuth tokens based on authorization code
	async _exchangeCodeForTokens(authorization_code) {
		try {
			const response = await this.Api.token_authorization_code(authorization_code, this.RedirectURL);
			this.OAuthTokens = response.data;
			sessionStorage.setItem('SeaCatOAuth2Tokens', JSON.stringify(response.data));
			this._markAuthPageActive();
			return true;
		}
		catch (err) {
			console.error("Failed to update token", err);
			return false;
		}
	}

	/*
		Mark current tab as holding an active auth session
		Cleared on pagehide (refresh/close) so the next load keeps tokens
		A duplicated tab inherits the uncleared flag >> it is detected as a clone
	*/
	_markAuthPageActive() {
		sessionStorage.setItem('SeaCatAuthTabActive', '1'); // 1 stands for true (active)
		// Subscribe just once, it is not intentional to trigger pagehide twice
		if (this._unsubscribeLifecycle) return;
		// Subscribe to the pagehide event
		this._unsubscribeLifecycle = this.App.PubSub.subscribe('Application.lifecycle!', ({ type, persisted }) => {
			if (type === 'pagehide' && !persisted) {
				sessionStorage.removeItem('SeaCatAuthTabActive');
			}
		});
	}

	/*
		Login-loop protection wrapper around Api.login()

		Each call increments SeaCatLoginAttempts in sessionStorage. After more than
		MAX_LOGIN_ATTEMPTS consecutive redirects without a successful auth, further
		redirects are suppressed.

		The counter is cleared when initialize() completes successfully.
	*/
	async _attemptLogin(redirectURL, force_login_prompt = false) {
		const MAX_LOGIN_ATTEMPTS = 10;

		this._loginAttempts += 1;
		sessionStorage.setItem('SeaCatLoginAttempts', String(this._loginAttempts));

		if (this._loginAttempts > MAX_LOGIN_ATTEMPTS) {
			// The info card for a user who ends up in a login redirect loop is shown by LoginLoopCard via sessionStorage SeaCatLoginAttempts
			console.error(`AuthModule: Login redirect loop detected! ${this._loginAttempts} consecutive login redirects occurred! Please validate the authentication configuration.`);
			return;
		}

		await this.Api.login(redirectURL, force_login_prompt);
	}

	// Method for refreshing OAuth tokens
	async _refreshTokens() {
		// If no refresh_token found, return false
		if (!this.OAuthTokens?.refresh_token) {
			return false;
		}

		try {
			const response = await this.Api.token_refresh(this.OAuthTokens.refresh_token);
			this.OAuthTokens = response.data;
			sessionStorage.setItem('SeaCatOAuth2Tokens', JSON.stringify(response.data));
			return true;
		}
		catch (err) {
			console.error("Failed to refresh token", err);
			return false;
		}
	}

	/*
		Refresh tokens and validate them on userinfo as one step.
		Concurrent callers share the in-flight run, because each refresh invalidates the previous access token server-side.
		Returns { tokensRefreshed, userInfoUpdated } where userInfoUpdated follows the updateUserInfo() return values.
		Callers decide about the session expiration.
	*/
	_renewSession() {
		if (this._sessionExpired) return Promise.resolve({ tokensRefreshed: false, userInfoUpdated: undefined });
		if (!this._renewPromise) {
			this._renewPromise = (async () => {
				try {
					const tokensRefreshed = await this._refreshTokens();
					const userInfoUpdated = await this.updateUserInfo();
					return { tokensRefreshed, userInfoUpdated };
				} finally {
					this._renewPromise = null;
				}
			})();
		}
		return this._renewPromise;
	}

	_getAuthorizedTenant(userInfo) {
		/*
			Return the authorized tenant ID from userinfo. 
			Pick the first one if there are multiple tenants.
		*/
		if (userInfo?.resources) {
			for (let tenantId in userInfo.resources) {
				if (tenantId != '*' && userInfo.resources.hasOwnProperty(tenantId)) {
					return tenantId
				}
			}
		} else {
			return undefined;
		}
	}

	// Trigger session expiration UI: show alert, disable UI, stop validation loop
	_triggerSessionExpired() {
		if (this._sessionExpired) return;
		this._sessionExpired = true;

		clearTimeout(this.sessionValidationInterval);
		this.sessionValidationInterval = null;

		// Remove the SeaCatAuthTabActive flag and unsubscribe from the pagehide subscription
		sessionStorage.removeItem('SeaCatAuthTabActive');
		if (this._unsubscribeLifecycle) {
			this._unsubscribeLifecycle();
			this._unsubscribeLifecycle = null;
		}
		this.App.addAlert("info", "ASABAuthModule|Your session has expired.", 3600 * 1000, true, (alert) => <SessionExpirationAlert alert={alert} />);
		if (this.App.AppStore) {
			this.App.AppStore.dispatch?.({ type: types.AUTH_SESSION_EXPIRATION, sessionExpired: true });

			// Disable UI elements
			[...document.querySelectorAll('#app-sidebar .nav-link, [class^="btn"]:not(.alert-button), [class*=" btn"]:not(.alert-button), .btn-group a, .page-item, input, select')].forEach(i => {
				i.classList.add("disabled");
				i.setAttribute("disabled", "");
			});

			// Reload on navigation actions
			window.addEventListener("popstate", () => {
				window.location.reload();
			});
		}
	}

	// Loop validating session expiration
	async _startSessionExpirationValidation() {
		if (!this.SessionExpiration) {
			console.warn("Session expiration is not set.");
			return;
		}

		// Max session duration
		const MAX_SESSION_DURATION = Math.pow(2, 31) - 1;

		// Proactivelly validate session expiration
		let lastKnownExpiration = this.SessionExpiration; // Last known session expiration
		let sessionStartTime = Date.now() / 1000; // Session start time
		let sessionDuration = lastKnownExpiration - sessionStartTime; // Session duration
		// Prevent glitches on very large time remaining values
		if (sessionDuration > MAX_SESSION_DURATION) {
			// Set timeout to maximum allowed value
			sessionDuration = MAX_SESSION_DURATION;
		}
		let sessionMidpoint = sessionStartTime + sessionDuration / 2; // Session midpoint value
		let refreshSessionDone = false; // Tracks if the session has been proactivelly refreshed
		let warningDisplayed = false; // Tracks if the "about to expire" warning has been shown

		const validateSession = async () => {
			try {
				const currentTime = Date.now() / 1000; // Convert milliseconds to seconds
				let timeRemaining = this.SessionExpiration - currentTime; // Time difference for triggering "about to expire" warning
				// Prevent glitches on very large time remaining values
				if (timeRemaining > MAX_SESSION_DURATION) {
					// Set timeout to maximum allowed value
					timeRemaining = MAX_SESSION_DURATION;
				}

				// Validate session on half of the session expiration or if the remaining time is <= 5min
				if (!refreshSessionDone && ((timeRemaining <= 300) || (currentTime >= sessionMidpoint))) {
					refreshSessionDone = true;
					const { tokensRefreshed } = await this._renewSession();
					// If current session expiration differs from last known expiration, recalculate session variables
					if (tokensRefreshed && (this.SessionExpiration !== lastKnownExpiration)) {
						lastKnownExpiration = this.SessionExpiration;
						sessionStartTime = currentTime;
						sessionDuration = lastKnownExpiration - sessionStartTime;
						// Prevent glitches on very large time remaining values
						if (sessionDuration > MAX_SESSION_DURATION) {
							// Set timeout to maximum allowed value
							sessionDuration = MAX_SESSION_DURATION;
						}
						sessionMidpoint = sessionStartTime + sessionDuration / 2;
						refreshSessionDone = false;
					}
				}

				// If remaining time is between 1 and 60s, repetitivelly ask for userInfo and trigger "about to expire" warning
				if ((timeRemaining <= 60) && (timeRemaining > 0)) {
					const { tokensRefreshed } = await this._renewSession();
					if (!tokensRefreshed && !warningDisplayed && !this._sessionExpired) {
						this.App.addAlert("info", "General|Your session will expire soon", 30, true);
						warningDisplayed = true; // Mark the warning as displayed
					}
				}

				// Validation on expired session
				if (this.SessionExpiration <= currentTime) {
						const { userInfoUpdated } = await this._renewSession();
					if (userInfoUpdated === false) {
						this._triggerSessionExpired();
					}
				}
			} catch (err) {
				// Keep the validation loop running, the next cycle retries
				console.error("Failed to validate session", err);
			}

			// Stop further checks on expired session, it can be also triggered by the unauthorized interceptor meanwhile
			if (this._sessionExpired) return;

			// Re-trigger validation after 10 seconds
			this.sessionValidationInterval = setTimeout(validateSession, 10000);
		};

		// Start the first validation cycle
		validateSession();
	}

	// Stop looping on session expiration validation
	_stopSessionExpirationValidation() {
		if (this.sessionValidationInterval) {
			clearTimeout(this.sessionValidationInterval);
			this.sessionValidationInterval = null;
		}
	}

}
