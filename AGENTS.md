# AGENTS.md

`react-audio-spectrum2`: a React component that draws the frequency spectrum of
an `<audio>` element on a canvas. One source file, `src/AudioSpectrum.tsx`.

## Commands

```bash
npm ci
npm run check   # typecheck + lint + format:check + test (what CI runs)
npm test        # Vitest browser mode in Chromium (npx playwright install chromium)
npm run build   # tsdown -> dist/
```

If the host lacks Chromium's system libraries, run the tests in
`mcr.microsoft.com/playwright:v<playwright version>-noble` with `-u $(id -u)`
(otherwise root-owned files land in node_modules).

## Commits

Conventional Commits (`@commitlint/config-conventional`): `type(scope): subject`,
lower case, imperative, no trailing period. Types: `feat`, `fix`, `refactor`,
`perf`, `test`, `build`, `ci`, `docs`, `style`, `chore`, `revert`; breaking
changes with `!` or a `BREAKING CHANGE:` footer.

## Workflow

- Work on a branch and open a pull request into `master`; GitHub Actions
  (`.github/workflows/ci.yml`) must pass, on React 19 and 18.
- Release: bump `version`, update `CHANGELOG.md`, then `npm publish` (the
  maintainer's npm account; `prepublishOnly` builds).

## Notes

- `createMediaElementSource` works once per media element, so the audio graph is
  cached per element in a module-level WeakMap and never torn down.
- `isolatedDeclarations` is on (tsdown emits the .d.ts without the TypeScript
  API, which TypeScript 7 lacks): exported values need explicit types.
- `docs/` and `example/` are the upstream demo (Create React App), not
  maintained here.