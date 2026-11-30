# Changelog

## 1.0.0

### Breaking

- React 18 or 19 is required (`peerDependencies`); `prop-types` is no longer a
  peer dependency.
- The package is ESM-first with a CommonJS build (`exports`); files moved from
  `lib/` to `dist/`. Deep imports of `react-audio-spectrum2/lib/...` no longer work.
- The meter gradient now spans the canvas height (it was fixed at 300px), so
  canvases shorter than 300px show more of the gradient.

### Added

- `silent` prop: analyse the audio without playing it to the speakers (as in
  upstream 0.1.5); it can change while playing.

### Fixed

- The ref is forwarded to the canvas. Inside a transition that needs a ref
  (MUI `Fade`), the component crashed with "Cannot read properties of null
  (reading 'scrollTop')".
- One AudioContext per audio element instead of a new one on every `play`, and
  one drawing loop instead of another one per `play`.
- Remounting (or StrictMode) on the same audio element no longer throws from a
  second `createMediaElementSource`.
- The page's own `onplay`/`onpause` handlers are kept: the component uses
  `addEventListener` instead of overwriting them.
- Drawing stops on unmount, and starts when the audio was already playing at
  mount.
- A suspended AudioContext (created before a user gesture) is resumed on play.
- `meterColor` as a plain color string works.

### Changed

- The upstream demo (`docs/`, `example/`) is removed from the repository; the
  live demo stays at hu-ke.github.io.
- License: MIT (as upstream now uses), with a LICENSE file; it was ISC.

- Defaults: `meterCount` 160 (the old default expression gave the same value).
- Built with tsdown; linted with oxlint, formatted with oxfmt, type-checked with
  TypeScript 7; tested in real Chromium with Vitest browser mode on React 18
  and 19.