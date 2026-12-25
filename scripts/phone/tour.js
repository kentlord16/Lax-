// A look round the game from the inside, for a phone with nobody holding it: look.mjs puts this in the app it tries out (never in
// one that goes anywhere), listens to what it says and does the things only a hand can do.
//   [tour] shot NAME      take a picture        [tour] back      press the phone's BACK
//   [tour] tap X Y NAME   touch the glass there [tour] done      that's the lot
(() => {
  const say = (...a) => console.log('[tour] ' + a.join(' '));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms = 40000) => {
    for (const t = performance.now(); performance.now() - t < ms; await sleep(120)) {
      const v = f();
      if (v) return v;
    }
    say('GAVE UP waiting for', String(f).slice(0, 90));
    return null;
  };
  const $ = (s) => document.querySelector(s);
  const shown = () => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.disabled);
  const press = (t) => {
    const b = shown().find((x) => x.textContent.toUpperCase().includes(t));
    if (b) b.click();
    else say('NO BUTTON', t, 'in', shown().map((x) => x.textContent.slice(0, 18)).join(' | '));
    return !!b;
  };
  // (it all holds still while a picture's being taken: they're slow at it, the first time above all, and by then it'd be of
  // something else)
  let hold = false;
  let took = 0;
  const shot = async (n) => {
    await sleep(500);
    hold = true;
    say('shot', n);
    await sleep(took++ ? 7000 : 25000);
    hold = false;
    await sleep(400);
  };
  const where = () => {
    const o = [...document.querySelectorAll('.over')].pop();
    return (o ? 'CARD ' + (o.querySelector('h2') || o).textContent.slice(0, 24) + ' over ' : '') + ($('.scr') ? $('.scr').className : 'the game');
  };
  const back = async (from) => {
    say('back');
    await sleep(2500);
    say('BACK from', from, '->', where());
  };
  const point = (type, id, x, y) => $('#game').dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: id === 1 }));
  // (a pretend phone draws everything the hard way: left to itself the game keeps it so busy that nothing else gets a turn, the
  // picture taking least of all. So it's a few frames a second, but for when they're being counted)
  let gap = 150;
  {
    const raf = window.requestAnimationFrame.bind(window);
    const q = new Map();
    let id = 0;
    let last = 0;
    let on = false;
    const turn = () =>
      raf((t) => {
        if (hold) return void setTimeout(turn, 200);
        if (gap && t - last < gap) return void setTimeout(turn, gap - (t - last));
        last = t;
        on = false;
        const l = [...q.values()];
        q.clear();
        for (const f of l) f(t);
      });
    window.requestAnimationFrame = (f) => {
      q.set(++id, f);
      if (!on) {
        on = true;
        turn();
      }
      return id;
    };
    window.cancelAnimationFrame = (k) => void q.delete(k);
  }
  const frames = (ms) =>
    new Promise((ok) => {
      const was0 = gap;
      gap = 0;
      const t0 = performance.now();
      let n = 0;
      let worst = 0;
      let was = t0;
      const f = (t) => {
        n++;
        worst = Math.max(worst, t - was);
        was = t;
        if (performance.now() - t0 < ms) requestAnimationFrame(f);
        else {
          gap = was0;
          ok(`${((n * 1000) / (performance.now() - t0)).toFixed(1)} a second, slowest ${worst.toFixed(0)} ms`);
        }
      };
      requestAnimationFrame(f);
    });

  // (no graphics chip to speak of on a pretend phone: the plainest picture, or we're here all day)
  {
    const gl = document.createElement('canvas').getContext('webgl');
    const x = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (/swiftshader|llvmpipe|software/i.test(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '')) localStorage.setItem('concrete-lax-gfx', '0');
  }
  const KEY = 'concrete-lax-save-v1';
  const at = +(sessionStorage.getItem('tour') || 0);
  window.addEventListener('error', (e) => say('ERROR', e.message, e.filename, e.lineno));
  window.addEventListener('unhandledrejection', (e) => say('REJECTED', e.reason && (e.reason.stack || e.reason.message || e.reason)));

  async function facts() {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const css = (p) => getComputedStyle(document.documentElement).getPropertyValue(p).trim();
    const can = async (C, o) => {
      try {
        return !!(await C.isConfigSupported(o)).supported;
      } catch {
        return false;
      }
    };
    say(
      'facts',
      JSON.stringify({
        ua: navigator.userAgent,
        at: location.href,
        size: [innerWidth, innerHeight, devicePixelRatio],
        safe: ['--sal', '--sar', '--sat', '--sab'].map(css),
        gl: gl ? [gl.getParameter(gl.VERSION), dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ''] : 'none',
        secure: isSecureContext,
        plugins: window.Capacitor ? Object.keys(window.Capacitor.Plugins || {}) : 'none',
        rtc: typeof RTCPeerConnection,
        video: typeof VideoEncoder === 'undefined' ? 'none' : await can(VideoEncoder, { codec: 'avc1.640028', width: 1280, height: 720, bitrate: 4e6, framerate: 30 }),
        sound: typeof AudioEncoder === 'undefined' ? 'none' : await can(AudioEncoder, { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 16e4 }),
        films: typeof MediaRecorder === 'undefined' ? 'none' : ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm'].filter((t) => MediaRecorder.isTypeSupported(t)),
        font: document.fonts.check('20px Anton'),
        turned: screen.orientation ? screen.orientation.type : '',
      }),
    );
  }

  /** Somebody who's never seen it before. */
  async function fresh() {
    localStorage.removeItem(KEY);
    await until(() => $('.scr.title.up .tap'));
    say('title up after', Math.round(performance.now()), 'ms');
    await facts();
    await shot('title');
    $('.scr.title').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await until(() => $('.schoolui'));
    await sleep(3000);
    await shot('school');
    press('SKIP');
    const name = await until(() => $('.scr input[type=text]'));
    await sleep(1500);
    await shot('you');
    if (name) {
      const r = name.getBoundingClientRect();
      say('tap', r.left + r.width / 2, r.top + r.height / 2, devicePixelRatio, 'name');
      await sleep(3500);
      say('typing:', document.activeElement === name ? 'in it' : 'not in it', 'at', Math.round(name.getBoundingClientRect().top), 'of', innerHeight);
      await shot('typing');
      name.blur();
    }
    localStorage.setItem(
      KEY,
      JSON.stringify({ seenIntro: true, made: true, news: 99, cash: 900, name: 'SAM', stats: { games: 12, wins: 8, losses: 4, goals: 40, hits: 80, streak: 2, best: 3 } }),
    );
    sessionStorage.setItem('tour', '1');
    // (the save's written on the way out: this one has the last word)
    const mine = localStorage.getItem(KEY);
    window.addEventListener('pagehide', () => localStorage.setItem(KEY, mine));
    location.reload();
  }

  async function around() {
    await until(() => $('.scr.title .tap'));
    await sleep(1500);
    $('.scr.title').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await until(() => $('.tiles') || $('.over'));
    await sleep(2500);
    // (the daily card, and whatever else has landed)
    for (let i = 0; i < 4 && $('.over'); i++) {
      if (!i) await shot('daily');
      shown().filter((b) => b.closest('.over')).pop()?.click();
      await sleep(1500);
    }
    say('at', where());
    say('home', await frames(4000));
    await shot('home');
    for (const t of ['RAPID FIRE', 'MY CREW', 'ONLINE']) {
      if (press(t)) {
        await sleep(3500);
        await shot(t.toLowerCase().replace(' ', '-'));
        await back(t);
        if (!$('.tiles')) press('◀');
        await sleep(1200);
      }
    }
    press('QUICK GAME');
    await sleep(3500);
    await shot('quick');
    press('DROP THE BALL');
    await until(() => !$('.scr') || $('.vwho'));
    await until(() => !$('.vwho') && !$('.scr'));
    gap = 60;
    await sleep(9000);
    const [W, H] = [innerWidth, innerHeight];
    point('pointerdown', 1, W * 0.2, H * 0.72);
    for (let i = 0; i < 12; i++) {
      point('pointermove', 1, W * 0.2 + 26 * Math.sin(i / 2), H * 0.72 - 44);
      await sleep(180);
    }
    say('game', await frames(5000));
    await shot('game');
    point('pointerup', 1, W * 0.2, H * 0.72);
    await sleep(3000);
    await shot('game2');
    await back('a game');
    await shot('paused');
    await back('the pause card');
    // a link of ours, from outside: it's in the middle of a game, so that's to stop where it is and say so
    say('link', 'concretelax://rapid');
    await until(() => $('.toast'), 9000);
    say('after the link:', where(), '|', $('.toast')?.textContent || 'nothing said');
    await shot('link');
    say('sound', window.AudioContext ? new AudioContext().state : 'none');
    sessionStorage.setItem('tour', '2');
    say('done');
  }

  window.addEventListener('load', () => void (at === 0 ? fresh() : around()).catch((e) => say('TOUR FELL OVER', e.stack || e)));
})();
