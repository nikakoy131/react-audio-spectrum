import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  type CanvasHTMLAttributes,
  type ForwardRefExoticComponent,
  type RefAttributes,
} from 'react';

export type MeterColor = {
  /** position in the gradient, 0 (top) to 1 (bottom) */
  stop: number;
  color: string;
};

export type AudioSpectrumProps = {
  /** canvas id; a generated one by default */
  id?: string;
  /** canvas width in px (default 300) */
  width?: number;
  /** canvas height in px (default 200) */
  height?: number;
  /** id of the target <audio>/<video> element; wins over `audioEle` */
  audioId?: string;
  /** the target <audio>/<video> element itself */
  audioEle?: HTMLMediaElement | null;
  /** color of the caps above the meters (default '#FFF') */
  capColor?: string;
  /** height of the caps in px (default 2) */
  capHeight?: number;
  /** width of one meter in px (default 2) */
  meterWidth?: number;
  /** number of meters (default 160) */
  meterCount?: number;
  /** a CSS color, or gradient stops from top to bottom */
  meterColor?: string | MeterColor[];
  /** gap between meters in px (default 10) */
  gap?: number;
  /**
   * analyse without playing: the element's sound no longer reaches the
   * speakers (default false)
   */
  silent?: boolean;
} & Omit<CanvasHTMLAttributes<HTMLCanvasElement>, 'id' | 'width' | 'height'>;

type DrawOptions = Required<
  Pick<
    AudioSpectrumProps,
    | 'capColor'
    | 'capHeight'
    | 'meterWidth'
    | 'meterCount'
    | 'meterColor'
    | 'gap'
  >
>;

const DEFAULT_METER_COLOR: MeterColor[] = [
  { stop: 0, color: '#f00' },
  { stop: 0.5, color: '#0CD7FD' },
  { stop: 1, color: 'red' },
];

/** frequency value (0-255) that reaches the top of the canvas */
const FULL_SCALE = 270;

type AudioGraph = {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
  /** whether the source is connected to the speakers */
  audible: boolean;
};

/**
 * One audio graph per media element, shared by every spectrum drawing it.
 * `createMediaElementSource` may be called only once per element: a second
 * call (remount, StrictMode, two spectrums) would throw, and a new
 * AudioContext per play would leak contexts.
 */
const graphs = new WeakMap<HTMLMediaElement, AudioGraph>();

function audioGraph(media: HTMLMediaElement): AudioGraph {
  let graph = graphs.get(media);
  if (!graph) {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.smoothingTimeConstant = 0.8;
    analyser.fftSize = 2048;
    const source = context.createMediaElementSource(media);
    // the analyser only listens; setAudible decides about the speakers
    source.connect(analyser);
    graph = { context, source, analyser, audible: false };
    graphs.set(media, graph);
  }
  return graph;
}

/** once routed through Web Audio, the element is heard only via this link */
function setAudible(graph: AudioGraph, audible: boolean): void {
  if (graph.audible === audible) return;
  if (audible) graph.source.connect(graph.context.destination);
  else graph.source.disconnect(graph.context.destination);
  graph.audible = audible;
}

function findMedia(
  audioId: string | undefined,
  audioEle: HTMLMediaElement | null | undefined,
): HTMLMediaElement | null {
  if (audioId) {
    const element = document.getElementById(audioId);
    return element instanceof HTMLMediaElement ? element : null;
  }
  return audioEle ?? null;
}

/**
 * Draws the frequency spectrum of an <audio> (or <video>) element on a
 * canvas while it plays; when it pauses, the caps fall and drawing stops.
 * The ref points at the canvas.
 */
const AudioSpectrum: ForwardRefExoticComponent<
  AudioSpectrumProps & RefAttributes<HTMLCanvasElement>
> = forwardRef<HTMLCanvasElement, AudioSpectrumProps>(function AudioSpectrum(
  {
    id,
    width = 300,
    height = 200,
    audioId,
    audioEle,
    capColor = '#FFF',
    capHeight = 2,
    meterWidth = 2,
    meterCount = 160,
    meterColor = DEFAULT_METER_COLOR,
    gap = 10,
    silent = false,
    ...canvasProps
  },
  ref,
) {
  const generatedId = useId();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useImperativeHandle(ref, () => canvasRef.current as HTMLCanvasElement, []);

  // read by the running animation, so new props apply without restarting it
  const options = useRef<DrawOptions>({
    capColor,
    capHeight,
    meterWidth,
    meterCount,
    meterColor,
    gap,
  });
  useEffect(() => {
    options.current = {
      capColor,
      capHeight,
      meterWidth,
      meterCount,
      meterColor,
      gap,
    };
  });

  const silentRef = useRef(silent);

  useEffect(() => {
    const media = findMedia(audioId, audioEle);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!media) {
      console.error('react-audio-spectrum2: target audio element not found');
      return undefined;
    }
    if (!canvas || !ctx) return undefined;

    let analyser: AnalyserNode | undefined;
    let data: Uint8Array<ArrayBuffer> = new Uint8Array(0);
    let playing = false;
    let frame = 0;
    // height (0-255) of each cap; caps fall one step per frame
    const caps: number[] = [];

    const draw = () => {
      const o = options.current;
      const fullHeight = canvas.height;
      const meterHeight = fullHeight - o.capHeight;

      if (analyser && data.length !== analyser.frequencyBinCount) {
        data = new Uint8Array(analyser.frequencyBinCount);
      }
      if (playing && analyser) analyser.getByteFrequencyData(data);
      else data.fill(0);

      ctx.clearRect(0, 0, canvas.width, fullHeight);
      if (!playing && !caps.some((cap) => cap > 0)) {
        frame = 0; // everything has fallen: stop until the next play
        return;
      }

      let meterFill: string | CanvasGradient;
      if (typeof o.meterColor === 'string') {
        meterFill = o.meterColor;
      } else {
        meterFill = ctx.createLinearGradient(0, 0, 0, fullHeight);
        for (const { stop, color } of o.meterColor) {
          meterFill.addColorStop(stop, color);
        }
      }

      const step = Math.max(1, Math.round(data.length / o.meterCount));
      for (let i = 0; i < o.meterCount; i += 1) {
        const value = data[i * step] ?? 0;
        const previousCap = caps[i] ?? 0;
        const cap = value < previousCap ? previousCap - 1 : value;
        caps[i] = cap;
        const x = i * (o.meterWidth + o.gap);

        ctx.fillStyle = o.capColor;
        const capY = ((FULL_SCALE - cap) * meterHeight) / FULL_SCALE;
        ctx.fillRect(x, capY, o.meterWidth, o.capHeight);

        ctx.fillStyle = meterFill;
        const meterY =
          ((FULL_SCALE - value) * meterHeight) / FULL_SCALE + o.capHeight;
        ctx.fillRect(x, meterY, o.meterWidth, meterHeight);
      }
      frame = requestAnimationFrame(draw);
    };

    const start = () => {
      playing = true;
      const graph = audioGraph(media);
      setAudible(graph, !silentRef.current);
      analyser = graph.analyser;
      // a context created before any user gesture starts suspended
      if (graph.context.state === 'suspended') {
        graph.context.resume().catch(() => {});
      }
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const stop = () => {
      playing = false; // the running frame lets the caps fall, then stops
    };

    media.addEventListener('play', start);
    media.addEventListener('pause', stop);
    media.addEventListener('ended', stop);
    if (!media.paused) start();

    return () => {
      media.removeEventListener('play', start);
      media.removeEventListener('pause', stop);
      media.removeEventListener('ended', stop);
      cancelAnimationFrame(frame);
      frame = 0;
    };
  }, [audioId, audioEle]);

  // `silent` can change while playing; a graph created later reads the ref
  useEffect(() => {
    silentRef.current = silent;
    const media = findMedia(audioId, audioEle);
    const graph = media && graphs.get(media);
    if (graph) setAudible(graph, !silent);
  }, [silent, audioId, audioEle]);

  return (
    <canvas
      ref={canvasRef}
      id={id ?? generatedId}
      width={width}
      height={height}
      {...canvasProps}
    />
  );
});

export default AudioSpectrum;