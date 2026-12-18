# CHANGELOG for ASAB WebUI Shell

## 28.2.0

- Add `Application.Manifest` so microfrontends can register build-time metadata, and About screen can display it (#95)

## 28.1.1

- Replace default active-tile colors in react-calendar with custom colors (#106)

## 28.1.0

- Allow `i18n` module to dynamically import localization from Library with speculative requests. Remove `addLibrarySource` method from `i18n` module (#104)

## 28.0.5

- Update the print styling for table and markdown widgets (#105)

## 28.0.4

- Add global react-calendar styles (#103)

## 28.0.3

- Change title order in the browser's tab (#99)

## 28.0.2

- Fix print styles for buttons (#93)

## 28.0.1

- Fix issue with flickering monaco tooltips on CTRL+F panel. The tooltips were intentionally removed until the flickering issue is being resolved on monaco side (#97)

## 28.0.0

- Version bumps of external dependencies (#91)

## 27.8.5

- Fix issue with Sidebar with children does not open on route change when the children is the route (#92)

## 27.8.4

- Display the item with a children opened by default if the item is a first item in the sidebar and the route does not match with anything else in the navigation (#90)

## 27.8.3

- Add Alerts offset when the session expires, diminish the size of the alerts (#88)
- Implement list of unsupported browsers and their versions with a Unsupported browser screen (#87)

## 27.8.2

- Fix on session expiration issue with a single tab (#89)

## 27.8.1

- Extend the Sidebar items on optional `openFor` property, which detects Sidebar sections to remain expanded when the current page matches configured routes (wildcards or exact routes) (#86)

## 27.8.0

- Fix session expiration issue with multiple tabs. Add guard for recurring logins. Create a Application.lifecycle! pubsub with `pagehide` event (to be extended for more events like `pageshow`) (#85)

## 27.7.3

- Implement filtering for Tenant dropdown when there is `>= 10` tenants in the dropdown (#84)

## 27.7.2

- Change default `Reactstrap` tooltip bg-color to better match LMIO theme colors (#83)

## 27.7.1

- Handle generic error status codes on global level via `addAlertFromException` utility (#81)

## 27.7.0

- Switch beacon WebSocket connection target from `asab-remote-control` to `asab-lighthouse`. (#74)

## 27.6.0

- Remove advanced mode and Advanced Card component (#80)

## 27.5.5

- Update version on npm repo

## 27.5.4

- Fix workflow (#79)

## 27.5.3

- Fix on userinfo with no tenants list + ability to specify custom Open ID Connect Client ID (#77)
- Update deprecated node version in github workflow (#78)

## 27.5.2

- Refactor media print styling for asab-pyppeteer (#76)

## 27.5.1

- Fix issue in beacons rendering in Sidebar subitems when the Sidebar was collapsed (#75)

## 27.5.0

- Implement an internal authentication support (#67)

## 27.4.5

- Change translation import from i18n locales (#73)

## 27.4.4

- Change advanced mode shortcut to CTRL+SHIFT+U, leave the alert visible for longer time (#72)

## 27.4.3

- Fixed inconsistent usage of colors in button and alert components (#71)

## 27.4.2

- Remove print-ready state console logs (#70)

## 27.4.1

- Add animation className `animation-glow-pulse` (#69)

## 27.4.0

- Create a reusable Application Hash router component (#68)
- Update Report printing styles for widgets with scroll (#68)

## 27.3.15

- Unpin the `axios` version to `^1.15.0` (#64)

## 27.3.14

- Fix print layout for dashboard grid items containing Recharts charts (#63)

## 27.3.13

- Improve invitation UX (#61)

## 27.3.11

- Temporaly pin the `axios` version within range of `1.8.4` to `1.14.0` included (#62)

## 27.3.10

- Fix on BigInt serialization with JSON.stringify (#58)

## 27.3.9

- Refactor BigInt JSON parsing method for BigInt values that it can handle also array of BigInt numbers. (#57)

## 27.3.8

- Safely unescape common characters in dynamic value translation of i18n module. (#55)

## 27.3.6

- Add custom styling for the browser's find-in-page (Ctrl/Cmd+F) functionality (highlights matches, currently supported by Chrome). (#53)

## 27.3.5

- Add console.log for print-ready state to determine issues with printing reports (#54)

## 27.3.4

- Implement `jsonParseWithBigInt` method for handle bigint in the axios and websocket requests (#48)

## 27.3.3

- Release tag fix on `27.3.2` (#52)

## 27.3.2

- Extend timeout for setting up `print-ready=true` to the DOM from 500ms to 1500ms (#49)

## 27.3.1

- Move Invite other users from the Header to the User dropdown menu, create a InviteModule and make InviteModule as a voluntary imported module within the application (#47)

## 27.2.8

- Fix on websocket interceptor (#45)

## 27.2.7

- Implement print-ready attribute state for whole application (#44)

## 27.2.6

- Extend I18nService module to also support loading localization from the Library (#39)

## 27.2.5

- Refactor print style for Reports due to issues with blank pages at the beginning of the print report (#43)

## 27.2.4

- Saving a theme in localstorage with manual modification (#40)

## 27.2.3

- Improve connection stability and recovery for the Beacon websocket service and connection, ensuring more reliable reconnection handling when network disruptions occur (#42)

## 27.2.2

- Use trusted publishing to NPM repo using OIDC (#41)

## 27.2.1

- Refactor beacons dispatching - it does not trigger unwanted re-renders of the application when beacons are not present. (#32)
- Implement offline indication tightly connected to beacons websocket tunnel. (#32)

## 27.1.5

- Add `cursor-pointer` className with the same style (#38)

## 27.1.4

- Conditionally remove networking indicator by setting request header to `'X-Networking-Indicator': 'off'`. The header is only internal and is not included in the request header of the API call (#37)

## 27.1.3

- Use updated version of ResultCard in `InvitationScreen` (#30)

## 27.1.2

- Fix on incorrect peerDependency version of ASAB WebUI Components (#36)

## 27.1.1

- Upgrade to react router v7, upgrade other "out of date" dependencies (#33)

## 26.3.3

- Implement overlay option to a Sidepanel (#34)

## 26.3.2

- Fix for informational screens with illustrations where layout was broken on screens with small height (#35)

## 26.3.1

- Implemented `hasSidebar` configuration option, implemented `hasHeaderTitle` configuration option, removed support for meta tags of header images in dynamic configuration (#8)

## 26.2.1

- Make AttentionRequired service a reusable module. Then it is initialized only in desired application where it is imported. (#29)

## 26.1.3

- Refactor Application store with createStore() from asab_webui_components to make global variables dynamic and fix issues with not updating the AppStore state dynamically. (#31)

## 26.1.2

- Import FlowbiteIllustration from `asab_webui_components` into informational screens (#27)

## 26.1.1

- Upgrade to react v19, remove redux dependency and replace it with custom redux-like context and AppStore, remove unused flag header (#17)

## 25.2.8

- Update page orientation in the theme-print styles (#21)

## 25.2.7

- Implement refresh token session validation to the Auth module (#22)

## 25.2.6

- Updated InvitationScreen. Update text and add margin for input (#18)

## 25.2.5

- Fix on global monaco hover styling, which was compromised by change in order of styles loading due to moving the styles from ASAB Components to ASAB Shell here #16 (#19)

## 25.2.4

- Updated import for isAuthorized from `asab_webui_components` to `asab_webui_components/seacat-auth` (#13)

## 25.2.3

- Added onLoad event on iframe with help content. Spinner shown while the frame is loading (#15)

## 25.2.2

- Reimplement styles from asab_webui_components_lib (#16)

## 25.1.13

- Update babel.config to allow handling recent features like BigInt on compilation (#14)

## 25.1.12

- Added parsing for `error.response.data` in `axios.interceptors` if `content-type: application/json` (#11)

## 25.1.11

- Upgrade axios peer dependency to `^1.8.4` (!9)

## 25.1.10

- Saving BigInt number in `axios.interceptors` if the type is `application/json` (!6)

## 25.1.9

- Display invitation URL if available (!10)

## 25.1.8

- Make auth header username displayal more defensive (!7)

## 25.1.7

- Upgrade the version

## 25.1.5

- Replace yarn with pnpm in github workflow (!2)

## 25.1.3

### Refactor

- Allow publish to npm only on tag build (!1)
