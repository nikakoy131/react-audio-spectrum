# react-audio-spectrum2

> An audio spectrum visualizer for React: draws the frequencies of an
> `<audio>` (or `<video>`) element on a canvas while it plays.

A TypeScript fork of [hu-ke/react-audio-spectrum](https://github.com/hu-ke/react-audio-spectrum).

![](https://hu-ke.github.io/react-audio-spectrum/react-audio-spectrum-demo.gif)

## Install

```sh
npm install react-audio-spectrum2
```

React 18 or 19. ESM and CommonJS builds with TypeScript types.

## Usage

```tsx
import AudioSpectrum from 'react-audio-spectrum2';

<audio id="audio-element" src="path/to/song.mp3" controls />
<AudioSpectrum
  audioId="audio-element"
  height={200}
  width={300}
  capColor="red"
  capHeight={2}
  meterWidth={2}
  meterCount={512}
  meterColor={[
    { stop: 0, color: '#f00' },
    { stop: 0.5, color: '#0CD7FD' },
    { stop: 1, color: 'red' },
  ]}
  gap={4}
/>
```

Or pass the element itself:

```tsx
const audio = useMemo(() => new Audio('path/to/song.mp3'), []);
<AudioSpectrum audioEle={audio} />;
```

If both `audioId` and `audioEle` are given, `audioId` wins.

The ref points at the `<canvas>`, so the component works inside transitions
that need one (MUI `Fade`, etc.). Other canvas props (`className`, `style`, ...)
are passed through.

The audio element is routed through a Web Audio graph, created once per element
on its first `play`. For a file on another origin, the server must send CORS
headers and the element needs `crossOrigin`, otherwise the browser feeds the
analyser silence.

## Props

| Prop         | Description                                                       | Type                                          | Default          |
| ------------ | ----------------------------------------------------------------- | --------------------------------------------- | ---------------- |
| `audioId`    | id of the target audio element                                    | `string`                                      | -                |
| `audioEle`   | the target audio element                                          | `HTMLMediaElement`                            | -                |
| `id`         | canvas id                                                         | `string`                                      | generated        |
| `width`      | canvas width                                                      | `number`                                      | `300`            |
| `height`     | canvas height                                                     | `number`                                      | `200`            |
| `capColor`   | color of the caps                                                 | `string`                                      | `'#FFF'`         |
| `capHeight`  | height of the caps                                                | `number`                                      | `2`              |
| `meterWidth` | width of one meter                                                | `number`                                      | `2`              |
| `meterCount` | number of meters                                                  | `number`                                      | `160`            |
| `meterColor` | a CSS color, or gradient stops (top → bottom)                     | `string \| { stop: number; color: string }[]` | red → cyan → red |
| `gap`        | gap between meters                                                | `number`                                      | `10`             |
| `silent`     | analyse without playing: the sound no longer reaches the speakers | `boolean`                                     | `false`          |

## Development

```sh
npm ci
npm run check   # typecheck (TypeScript 7) + oxlint + oxfmt --check + tests
npm run build   # tsdown -> dist/ (ESM + CJS + .d.ts)
```

Tests run in real Chromium (Vitest browser mode, Playwright); install it once
with `npx playwright install chromium`.

## License

MIT, see [LICENSE](LICENSE).