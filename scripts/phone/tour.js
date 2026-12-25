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
  // (no graphics chip to speak of on a pretend Android: the plainest picture, and a lot less of it, or we're here all day)
  let slow = 1;
  {
    const gl = document.createElement('canvas').getContext('webgl');
    const x = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (/swiftshader|llvmpipe|software/i.test(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '')) {
      localStorage.setItem('concrete-lax-gfx', '0');
      slow = 5;
      gap *= slow;
    }
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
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

  /** Shadows: every way there is of asking a depth picture whether something's behind something else, tried on a tiny one with a
   *  thing in front of its left half. Right is `0 255`: behind it on the left, clear on the right. */
  function shadows() {
    const g = document.createElement('canvas').getContext('webgl2');
    if (!g) return 'no webgl2';
    const ext = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear'].filter((n) => g.getExtension(n));
    const prog = (v, f) => {
      const p = g.createProgram();
      for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) {
        const o = g.createShader(t);
        g.shaderSource(o, '#version 300 es\nprecision highp float;precision highp sampler2D;precision highp sampler2DShadow;\n' + s);
        g.compileShader(o);
        if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o));
        g.attachShader(p, o);
      }
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
      return p;
    };
    const quad = (x0, x1) => {
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([x0, -1, x1, -1, x0, 1, x1, 1]), g.STATIC_DRAW);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    };
    const tex = (i, f, t, w) => {
      const x = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, x);
      g.texImage2D(g.TEXTURE_2D, 0, i, w, w, 0, f, t, null);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
      return x;
    };
    const VS = 'layout(location=0) in vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,-.4,1.);}';
    const out = tex(g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, 8);
    const ofb = g.createFramebuffer();
    const go = (name, o) => {
      try {
        const W = 64;
        const fb = g.createFramebuffer();
        const d = tex(g[o.d], g.DEPTH_COMPONENT, g[o.t], W);
        if (o.lin) for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
        if (!o.raw && !o.col) {
          g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE);
          g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
        }
        g.bindFramebuffer(g.FRAMEBUFFER, fb);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, d, 0);
        let c = null;
        if (o.col || o.also) {
          c = o.col ? tex(g[o.col[0]], g[o.col[1]], g[o.col[2]], W) : tex(g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, W);
          g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, c, 0);
          g.drawBuffers([g.COLOR_ATTACHMENT0]);
        } else {
          g.drawBuffers([g.NONE]);
          g.readBuffer(g.NONE);
        }
        const st = g.checkFramebufferStatus(g.FRAMEBUFFER);
        g.viewport(0, 0, W, W);
        g.enable(g.DEPTH_TEST);
        g.depthFunc(g.LEQUAL);
        g.clearColor(1, 1, 1, 1);
        g.clear(g.DEPTH_BUFFER_BIT | (c ? g.COLOR_BUFFER_BIT : 0));
        // (0.3 deep)
        g.useProgram(prog(VS, o.col ? 'out vec4 c;in vec2 v;void main(){c=vec4(gl_FragCoord.z);}' : 'out vec4 c;void main(){c=vec4(1.);}'));
        quad(-1, 0);
        g.disable(g.DEPTH_TEST);
        g.bindFramebuffer(g.FRAMEBUFFER, ofb);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, out, 0);
        g.drawBuffers([g.COLOR_ATTACHMENT0]);
        g.viewport(0, 0, 8, 8);
        const p = prog(VS, `uniform ${o.raw || o.col ? 'sampler2D' : 'sampler2DShadow'} s;uniform float r;in vec2 v;out vec4 c;void main(){${o.f || (o.raw || o.col ? 'float t=texture(s,v).r;c=vec4(step(r,t),t,0.,1.);' : 'c=vec4(texture(s,vec3(v,r)),0.,0.,1.);')}}`);
        g.useProgram(p);
        g.bindTexture(g.TEXTURE_2D, o.col ? c : d);
        g.uniform1i(g.getUniformLocation(p, 's'), 0);
        g.uniform1f(g.getUniformLocation(p, 'r'), 0.5);
        quad(-1, 1);
        const px = new Uint8Array(4);
        const at = (x) => (g.readPixels(x, 4, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px), [...px]);
        const a = at(1);
        const b = at(6);
        const e = g.getError();
        say('shadow', name + ':', a[0], b[0], a[0] === 0 && b[0] === 255 ? 'right' : 'WRONG', o.raw || o.col ? `(${a[1]} ${b[1]})` : '', st === g.FRAMEBUFFER_COMPLETE ? '' : 'fb ' + st, e ? 'err ' + e : '');
      } catch (e) {
        say('shadow', name + ':', 'NO', String(e.message).replace(/\s+/g, ' ').slice(0, 160));
      }
    };
    const D24 = { d: 'DEPTH_COMPONENT24', t: 'UNSIGNED_INT' };
    const D16 = { d: 'DEPTH_COMPONENT16', t: 'UNSIGNED_SHORT' };
    const D32 = { d: 'DEPTH_COMPONENT32F', t: 'FLOAT' };
    go('24 smooth (ours)', { ...D24, lin: 1 });
    go('24 plain', D24);
    go('24 smooth, colour too', { ...D24, lin: 1, also: 1 });
    go('16 smooth', { ...D16, lin: 1 });
    go('16 plain', D16);
    go('32f smooth', { ...D32, lin: 1 });
    go('32f plain', D32);
    go('24 lod', { ...D24, lin: 1, f: 'c=vec4(textureLod(s,vec3(v,r),0.),0.,0.,1.);' });
    go('24 grad', { ...D24, lin: 1, f: 'c=vec4(textureGrad(s,vec3(v,r),vec2(0.),vec2(0.)),0.,0.,1.);' });
    go('24 proj', { ...D24, lin: 1, f: 'c=vec4(textureProj(s,vec4(v,r,1.)),0.,0.,1.);' });
    go('24 raw', { ...D24, raw: 1 });
    go('16 raw', { ...D16, raw: 1 });
    go('32f raw', { ...D32, raw: 1 });
    go('24 raw fetch', { ...D24, raw: 1, f: 'float t=texelFetch(s,ivec2(v*64.),0).r;c=vec4(step(r,t),t,0.,1.);' });
    go('r32f', { ...D24, col: ['R32F', 'RED', 'FLOAT'] });
    go('r16f', { ...D24, col: ['R16F', 'RED', 'HALF_FLOAT'] });
    go('rgba8', { ...D24, col: ['RGBA8', 'RGBA', 'UNSIGNED_BYTE'] });
    return ext.join(' ') || 'no float extras';
  }

  /** Somebody who's never seen it before. */
  async function fresh() {
    localStorage.removeItem(KEY);
    await until(() => $('.scr.title.up .tap'));
    say('title up after', Math.round(performance.now()), 'ms');
    await facts();
    say('float:', shadows());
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
    say('home', await frames(4000), 'picture', $('#game3d').dataset.how || 0, 'shadows', $('#game3d').dataset.sh);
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
    gap = 60 * slow;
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
