# owlrepo-client

This is the client source for [OwlRepo](https://owlrepo.com).

## Get started

Install the dependencies...

```bash
cd owlrepo-client
npm install
```

Then start the dev server:

```bash
npm run dev
```

Navigate to [localhost:3000](http://localhost:3000). You should see your app
running. Edit a component file in `src`, save it, and reload the page to see
your changes.

To run the tests:

```bash
npm run test:e2e
```

This uses Chrome. The pages for phones and the upload are also tested in the
engines of Safari and Firefox:

```bash
npx playwright install webkit firefox
npx playwright test -c playwright.phone.config.js
```

## Design rules

The site has four levels. Each one uses only the levels after it, or its own:

1. pages, in `src/routes`
2. parts, in `src/lib/components`, for example `PriceSummary`
3. basic parts, in `src/lib/components/ui`, which know nothing about prices
4. `src/styles/tokens.css` and the Bootstrap theme

`npm run lint` checks this. Oxlint checks the imports, see `overrides` in
`.oxlintrc.json`. It does not see markup, so `scripts/design-lint.mjs` checks:

- no raw `input`, `select`, `button` or `table` outside `src/lib/components/ui`
- no inline styles, except `style:--name` for calculated values
- no color values outside `src/styles/tokens.css` and the theme
- only the Bootstrap button classes that the design uses
- every field has a label
- no spread and no `svelte:element`, because the script cannot check them

There are no exceptions. `npm run test:design` tests the rules.

The theme only has the parts of Bootstrap that the site uses. To use another
one, see `scripts/trim-theme.mjs`.

Known limits: it does not see classes that come from a variable, names of colors
in `style:--name` or in most scripts, and in Markdown it only finds raw controls,
tables, inline styles and colors. An ID like `"#add"` in a script counts as a
color. Imports from `ui/` with `../` are refused, also inside `ui/`.

## Building and running in production mode

To create an optimised version of the app in a non-production mode:

```bash
npm run build:dev
```

For production:

```bash
npm run build
```

You can run the newly built app with `npm run start`.

## Deploying to app engine

Deploy to app engine using the following commands.

```bash
# deploy to owlrepo-nonprod
uv run deploy.py staging

# deploy to owlrepo
uv run deploy.py production
```

## Building the desktop app

The desktop app is built using [Tauri](https://tauri.app/). Run the following
command to develop. This requires installing rust on your machine.

```bash
npm run tauri dev
```

Use `npm run tauri build` to create an installable that points to the production
instance. A github action is configured to publish automatically on release.
