/** A pack of models (public/models), for everybody who wants it: `get` asks for it, `now` is what's here already. It comes down once
 *  and it's unpacked once. One that never arrived is sent for again by the next to want it, though not more than every few seconds.
 *  Null where it can't be had: no signal, or a browser too old to unpack it. */
export function shared<T>(name: string, unpack: (buf: ArrayBuffer) => T | null | Promise<T | null>) {
  let got: Promise<T | null> | null = null;
  let have: T | null = null;
  const sent = async () => {
    // What's in it is part of its address (vite.config.ts), so nobody ever gets this week's code with last week's men in it, and a
    // phone that's got it already needn't ask (public/sw.js)
    const r = await fetch(`models/${name}.bin?v=${__PACKS__[name]}`);
    return r.ok ? unpack(await r.arrayBuffer()) : null;
  };
  const get = (): Promise<T | null> => {
    if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    return (got ??= sent()
      .catch(() => null)
      .then((p) => {
        have = p;
        if (!p) setTimeout(() => (got = null), 5000);
        return p;
      }));
  };
  return { get, now: () => have };
}
