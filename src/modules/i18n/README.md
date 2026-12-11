# i18n module

Shell internationalization (i18next + react-i18next). Registers a language dropdown in the header.

## Config (container)

```js
i18n: {
  fallbackLng: 'en',
  supportedLngs: ['en', 'cs', 'pl'],
  debug: false,
  nsSeparator: false,
}
```

Keys use `|` as separator: `t('Sidebar|Library')`.

## In React

Container locales live in `public/locales/{language}/translation.json`.
Files use a nested structure; keys are joined with `|`:

```json
{
  "MyScreen": {
    "Save": "Save"
  }
}
```

```js
import { useTranslation } from 'react-i18next';

const { t } = useTranslation();
t('MyScreen|Save');
```

## Microfrontend locales

In the MFE `main.js` module constructor, register a source:

```js
app.Services?.I18nService.addSource(async (language, namespace) => {
  const data = await import(`./locales/${language}/${namespace}.json`);
  return data.default;
});
```

Put files under `src/locales/{language}/translation.json`.

## Library locales

After app start (non-blocking) and on every language change, the shell loads:

`GET /library/item/Localization/{language}.json`

If the file exists, it overrides matching app locales (UI may update shortly after first paint).

### Priority (highest first)

1. Library  
2. Microfrontend (`src/locales`)  
3. Container (`public/locales`)

### Library file shapes

```json
{
  "Sidebar": "Sidebar",
  "Collapse": "Collapse"
}
```

- **Nested**: overrides that path only (`Sidebar|Collapse`)
- **Flat string**: overrides every matching string leaf (`Collapse` anywhere)
- If both apply to the same key, **nested wins**
