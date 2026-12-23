// Turning a drawn sequence into a video file. Where the browser has a video encoder the frames are drawn one by one and
// every one of them makes it, however slow the phone; where it hasn't, the canvas is filmed as it plays.
import { AudioTrack, Sample, VideoTrack, mp4 } from './mp4';

export interface Take {
  blob: Blob;
  ext: 'mp4' | 'webm';
}
export interface Shoot {
  cv: HTMLCanvasElement;
  fps: number;
  /** How long it runs, in seconds. */
  len: number;
  /** Draw the picture as it is `t` seconds in, `dt` on from the last one. */
  paint: (t: number, dt: number) => void;
  sound: AudioBuffer | null;
  /** 0..1 as it goes. */
  on: (k: number) => void;
  /** Asked before every frame: true gives up. */
  off: () => boolean;
}

interface Codecs {
  video: VideoEncoderConfig;
  audio: AudioEncoderConfig | null;
}

const LIVE = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
const liveType = () => (typeof MediaRecorder === 'undefined' ? '' : LIVE.find((t) => MediaRecorder.isTypeSupported(t)) || '');

/** Frame by frame, sound and all: as big as you like. Otherwise it's filmed as it plays, so it has to keep up. */
export const canTakeTime = () => typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined';

/** Is there any way to make a video on this device? */
export function canShoot(): boolean {
  return typeof VideoEncoder !== 'undefined' || (!!liveType() && 'captureStream' in HTMLCanvasElement.prototype);
}

async function codecs(w: number, h: number, fps: number): Promise<Codecs | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  let video: VideoEncoderConfig | null = null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'vp09.00.40.08']) {
    const avc = codec.startsWith('avc');
    const c: VideoEncoderConfig = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * 0.16), framerate: fps, latencyMode: 'quality', ...(avc ? { avc: { format: 'avc' as const } } : {}) };
    try {
      if ((await VideoEncoder.isConfigSupported(c)).supported) {
        video = c;
        break;
      }
    } catch {
      // doesn't know the name: try the next
    }
  }
  if (!video) return null;
  let audio: AudioEncoderConfig | null = null;
  if (typeof AudioEncoder !== 'undefined')
    for (const codec of ['mp4a.40.2', 'opus']) {
      const c: AudioEncoderConfig = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 };
      try {
        if ((await AudioEncoder.isConfigSupported(c)).supported) {
          audio = c;
          break;
        }
      } catch {
        // same again
      }
    }
  return { video, audio };
}

const bytes = (d: AllowSharedBufferSource | undefined) => (!d ? undefined : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : new Uint8Array(d as ArrayBuffer).slice());
const nap = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));
/** Let the page draw and answer taps, without the few milliseconds a timer always costs. */
const breathe = () =>
  new Promise<void>((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => r();
    c.port2.postMessage(0);
  });

async function encodeSound(buf: AudioBuffer, cfg: AudioEncoderConfig): Promise<AudioTrack | null> {
  const samples: Sample[] = [];
  let desc: Uint8Array | undefined;
  let bad = false;
  const enc = new AudioEncoder({
    output: (c, m) => {
      const data = new Uint8Array(c.byteLength);
      c.copyTo(data);
      desc ??= bytes(m?.decoderConfig?.description);
      samples.push({ data, t: c.timestamp, d: c.duration || 20000, key: true });
    },
    error: () => (bad = true),
  });
  try {
    enc.configure(cfg);
    const N = 4800;
    const ch = [buf.getChannelData(0), buf.getChannelData(Math.min(1, buf.numberOfChannels - 1))];
    for (let i = 0; i < buf.length && !bad; i += N) {
      const n = Math.min(N, buf.length - i);
      const d = new Float32Array(n * 2);
      d.set(ch[0].subarray(i, i + n), 0);
      d.set(ch[1].subarray(i, i + n), n);
      const a = new AudioData({ format: 'f32-planar', sampleRate: buf.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / buf.sampleRate) * 1e6), data: d });
      enc.encode(a);
      a.close();
    }
    await enc.flush();
    enc.close();
  } catch {
    bad = true;
  }
  return bad || !samples.length ? null : { codec: cfg.codec, rate: buf.sampleRate, ch: 2, desc, samples };
}

/** One frame at a time, however long each takes. */
async function byFrame(o: Shoot, c: Codecs): Promise<Take | null> {
  const n = Math.round(o.len * o.fps);
  const us = 1e6 / o.fps;
  const samples: Sample[] = [];
  let desc: Uint8Array | undefined;
  let err: unknown = null;
  const enc = new VideoEncoder({
    output: (k, m) => {
      const data = new Uint8Array(k.byteLength);
      k.copyTo(data);
      desc ??= bytes(m?.decoderConfig?.description);
      samples.push({ data, t: k.timestamp, d: k.duration || us, key: k.type === 'key' });
    },
    error: (e) => (err = e),
  });
  enc.configure(c.video);
  try {
    for (let i = 0; i < n; i++) {
      if (o.off()) return null;
      if (err) throw err;
      o.paint(i / o.fps, i ? 1 / o.fps : 0);
      const f = new VideoFrame(o.cv, { timestamp: Math.round(i * us), duration: Math.round(us) });
      enc.encode(f, { keyFrame: i % (o.fps * 2) === 0 });
      f.close();
      o.on((i + 1) / n);
      await breathe();
      // the encoder's own queue holds whole pictures: don't let it get ahead of the memory
      while (enc.encodeQueueSize > 5 && !err) await nap(3);
    }
    await enc.flush();
    if (err) throw err;
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
  const video: VideoTrack = { codec: c.video.codec, w: o.cv.width, h: o.cv.height, desc, samples };
  const audio = o.sound && c.audio ? await encodeSound(o.sound, c.audio) : null;
  return { blob: new Blob([mp4(video, audio) as BlobPart], { type: 'video/mp4' }), ext: 'mp4' };
}

/** Filmed as it plays, sound and all. */
function live(o: Shoot, ctx: AudioContext | null): Promise<Take | null> {
  const type = liveType();
  if (!type) return Promise.resolve(null);
  return new Promise((res) => {
    const stream = o.cv.captureStream(o.fps);
    let src: AudioBufferSourceNode | null = null;
    if (o.sound && ctx) {
      const to = ctx.createMediaStreamDestination();
      src = ctx.createBufferSource();
      src.buffer = o.sound;
      src.connect(to);
      for (const t of to.stream.getAudioTracks()) stream.addTrack(t);
    }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round(o.cv.width * o.cv.height * o.fps * 0.16) });
    const got: Blob[] = [];
    let drop = false;
    rec.ondataavailable = (e) => e.data.size && got.push(e.data);
    rec.onstop = () => {
      for (const t of stream.getTracks()) t.stop();
      res(drop || !got.length ? null : { blob: new Blob(got, { type: type.split(';')[0] }), ext: type.includes('mp4') ? 'mp4' : 'webm' });
    };
    rec.onerror = () => {
      drop = true;
      if (rec.state !== 'inactive') rec.stop();
    };
    o.paint(0, 0);
    rec.start();
    src?.start();
    const t0 = performance.now();
    let last = 0;
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      drop ||= o.off();
      if (drop || t >= o.len) {
        o.on(1);
        if (rec.state !== 'inactive') rec.stop();
        return;
      }
      o.paint(t, Math.min(0.1, t - last));
      last = t;
      o.on(t / o.len);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

export async function shoot(o: Shoot, ctx: AudioContext | null): Promise<Take | null> {
  const c = await codecs(o.cv.width, o.cv.height, o.fps);
  // (iPhones could do the pictures long before they could do the sound: a clip nobody can hear isn't worth the wait)
  if (c && (c.audio || !o.sound || !liveType()))
    try {
      return await byFrame(o, c);
    } catch (e) {
      if (import.meta.env?.DEV) console.error(e);
      // an encoder that said yes and then couldn't: film it instead
    }
  return live(o, ctx);
}
