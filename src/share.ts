// Sending something out of the game: a line and a link, a picture, a video. A browser has a sheet of its own for it, sometimes
// (or there's the clipboard, or a download). In the app it's the phone's, and a file has to be put down somewhere the phone can
// pick it up from first.
import { native, plug } from './shell';

export interface Parcel {
  text?: string;
  url?: string;
  file?: File;
}
/** A whole number of threes, so the pieces join up again. */
const PIECE = 3 * 256 * 1024;

const phone = (): boolean => !!plug('Share');

/** Is there somewhere to send this? */
export function canSend(file?: File | null): boolean {
  if (native()) return phone() && (!file || !!plug('Filesystem'));
  if (!file) return !!navigator.share;
  try {
    return !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

const base64 = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });

/** Down it goes, a piece at a time: a video in one lump is more than some phones will carry across. */
export async function putDown(file: File, fs: any): Promise<string> {
  const at = { path: file.name, directory: 'CACHE' };
  let uri = '';
  for (let i = 0; i === 0 || i < file.size; i += PIECE) {
    const data = await base64(file.slice(i, i + PIECE));
    if (i === 0) uri = (await fs.writeFile({ ...at, data })).uri;
    else await fs.appendFile({ ...at, data });
  }
  return uri;
}

/** 'shut': they looked at the sheet and thought better of it. 'none': it didn't work, or there isn't one. */
export async function send(p: Parcel): Promise<'sent' | 'shut' | 'none'> {
  if (!canSend(p.file)) return 'none';
  try {
    if (!native()) {
      await navigator.share({ ...(p.file ? { files: [p.file] } : {}), ...(p.text ? { text: p.text } : {}), ...(p.url ? { url: p.url } : {}) });
      return 'sent';
    }
    const files = p.file ? [await putDown(p.file, plug('Filesystem'))] : undefined;
    // (a link beside a file gets the file left out, on some phones: it goes in the words)
    await plug('Share').share(files ? { files, text: [p.text, p.url].filter(Boolean).join(' ') } : { text: p.text, url: p.url });
    return 'sent';
  } catch (e: any) {
    return e?.name === 'AbortError' || /cancell?ed/i.test(String(e?.message)) ? 'shut' : 'none';
  }
}
