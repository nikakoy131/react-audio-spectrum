import { StrictMode, createRef } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import AudioSpectrum from '../src';

/** a WAV of loud sine tones, so the analyser has something to show */
function toneUrl(seconds = 20): string {
  const rate = 22_050;
  const samples = rate * seconds;
  const view = new DataView(new ArrayBuffer(44 + samples * 2));
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i += 1) {
    const t = i / rate;
    const sample =
      Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 1800 * t);
    view.setInt16(44 + i * 2, sample * 0.45 * 0x7fff, true);
  }
  return URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
}

function litPixels(canvas: HTMLCanvasElement): number {
  const { data } = canvas
    .getContext('2d')!
    .getImageData(0, 0, canvas.width, canvas.height);
  let lit = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) lit += 1;
  return lit;
}

/** counts the rAF callbacks requested by the component in `ms` */
async function framesRequestedDuring(ms: number): Promise<number> {
  const spy = vi.spyOn(window, 'requestAnimationFrame');
  await new Promise((resolve) => setTimeout(resolve, ms));
  const calls = spy.mock.calls.length;
  spy.mockRestore();
  return calls;
}

/** frames the browser actually painted in `ms` */
async function framesPaintedDuring(ms: number): Promise<number> {
  let frames = 0;
  let running = true;
  const tick = () => {
    frames += 1;
    if (running) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  await new Promise((resolve) => setTimeout(resolve, ms));
  running = false;
  return frames;
}

let contextsCreated = 0;
let url: string;

beforeAll(() => {
  url = toneUrl();
  const Original = window.AudioContext;
  window.AudioContext = class extends Original {
    constructor(options?: AudioContextOptions) {
      super(options);
      contextsCreated += 1;
    }
  };
});

const audios: HTMLAudioElement[] = [];
function newAudio(id?: string): HTMLAudioElement {
  const audio = document.createElement('audio');
  audio.src = url;
  audio.loop = true;
  if (id) audio.id = id;
  document.body.append(audio);
  audios.push(audio);
  return audio;
}

afterEach(() => {
  for (const audio of audios.splice(0)) {
    audio.pause();
    audio.remove();
  }
  vi.restoreAllMocks();
});

/** how many of the recorded calls targeted the speakers */
const toSpeakers = (calls: unknown[][]) =>
  calls.filter(([target]) => target instanceof AudioDestinationNode).length;

const canvasOf = (container: HTMLElement) =>
  container.querySelector('canvas') as HTMLCanvasElement;

describe('AudioSpectrum', () => {
  it('renders a canvas and forwards the ref to it', async () => {
    const ref = createRef<HTMLCanvasElement>();
    const audio = newAudio();
    const { container } = await render(
      <AudioSpectrum
        ref={ref}
        audioEle={audio}
        id="spectrum"
        width={320}
        height={40}
        className="wave"
      />,
    );
    const canvas = canvasOf(container);
    expect(ref.current).toBe(canvas);
    expect(canvas.id).toBe('spectrum');
    expect(canvas.width).toBe(320);
    expect(canvas.height).toBe(40);
    expect(canvas.className).toBe('wave');
  });

  it('generates an id when none is given', async () => {
    const { container } = await render(<AudioSpectrum audioEle={newAudio()} />);
    expect(canvasOf(container).id).not.toBe('');
  });

  it('draws while the audio plays, found by audioId', async () => {
    const audio = newAudio('track');
    const { container } = await render(<AudioSpectrum audioId="track" />);
    await audio.play();
    await expect.poll(() => litPixels(canvasOf(container))).toBeGreaterThan(0);
  });

  it('starts when the audio was already playing at mount', async () => {
    const audio = newAudio();
    await audio.play();
    const { container } = await render(<AudioSpectrum audioEle={audio} />);
    await expect.poll(() => litPixels(canvasOf(container))).toBeGreaterThan(0);
  });

  it('lets the caps fall and clears the canvas after a pause', async () => {
    const audio = newAudio();
    const { container } = await render(<AudioSpectrum audioEle={audio} />);
    await audio.play();
    const canvas = canvasOf(container);
    await expect.poll(() => litPixels(canvas)).toBeGreaterThan(0);
    audio.pause();
    await expect.poll(() => litPixels(canvas), { timeout: 10_000 }).toBe(0);
    expect(await framesRequestedDuring(300)).toBe(0);
  });

  it('keeps one AudioContext and one drawing loop over pause and play', async () => {
    const audio = newAudio();
    const before = contextsCreated;
    await render(<AudioSpectrum audioEle={audio} />);
    for (let i = 0; i < 3; i += 1) {
      await audio.play();
      audio.pause();
    }
    await audio.play();
    expect(contextsCreated - before).toBe(1);
    const [requested, painted] = await Promise.all([
      framesRequestedDuring(500),
      framesPaintedDuring(500),
    ]);
    // our own counter loop requests one frame per paint as well
    expect(requested - painted).toBeLessThanOrEqual(painted + 2);
  });

  it('survives StrictMode and remounting on the same element', async () => {
    const audio = newAudio();
    const first = await render(
      <StrictMode>
        <AudioSpectrum audioEle={audio} />
      </StrictMode>,
    );
    await audio.play();
    await first.unmount();
    const second = await render(<AudioSpectrum audioEle={audio} />);
    await expect
      .poll(() => litPixels(canvasOf(second.container)))
      .toBeGreaterThan(0);
  });

  it("keeps the page's own media handlers", async () => {
    const audio = newAudio();
    const onplay = vi.fn<() => void>();
    // the old version overwrote exactly this property
    // oxlint-disable-next-line unicorn/prefer-add-event-listener
    audio.onplay = onplay;
    await render(<AudioSpectrum audioEle={audio} />);
    await audio.play();
    await expect.poll(() => onplay.mock.calls.length).toBe(1);
    expect(audio.onplay).toBe(onplay);
  });

  it('stops drawing when unmounted', async () => {
    const audio = newAudio();
    const { container, unmount } = await render(
      <AudioSpectrum audioEle={audio} />,
    );
    await audio.play();
    await expect.poll(() => litPixels(canvasOf(container))).toBeGreaterThan(0);
    await unmount();
    expect(await framesRequestedDuring(300)).toBe(0);
  });

  it('fills the meters with a plain color', async () => {
    const audio = newAudio();
    const { container } = await render(
      <AudioSpectrum
        audioEle={audio}
        meterColor="rgb(0, 255, 0)"
        capColor="rgb(255, 0, 0)"
      />,
    );
    await audio.play();
    const canvas = canvasOf(container);
    const greenPixels = () => {
      const { data } = canvas
        .getContext('2d')!
        .getImageData(0, 0, canvas.width, canvas.height);
      let green = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] && data[i + 1]! > 200 && data[i]! < 50) green += 1;
      }
      return green;
    };
    await expect.poll(greenPixels).toBeGreaterThan(0);
  });

  it('reports a missing audio element instead of throwing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await render(<AudioSpectrum audioId="nowhere" />);
    expect(error).toHaveBeenCalledWith(
      'react-audio-spectrum2: target audio element not found',
    );
  });

  it('stays off the speakers when silent, and follows the prop', async () => {
    const connect = vi.spyOn(AudioNode.prototype, 'connect');
    const disconnect = vi.spyOn(AudioNode.prototype, 'disconnect');
    const audio = newAudio();
    const { container, rerender } = await render(
      <AudioSpectrum audioEle={audio} silent />,
    );
    await audio.play();
    await expect.poll(() => litPixels(canvasOf(container))).toBeGreaterThan(0);
    expect(toSpeakers(connect.mock.calls)).toBe(0);

    await rerender(<AudioSpectrum audioEle={audio} />);
    expect(toSpeakers(connect.mock.calls)).toBe(1);
    await rerender(<AudioSpectrum audioEle={audio} silent />);
    expect(toSpeakers(disconnect.mock.calls)).toBe(1);
  });
});