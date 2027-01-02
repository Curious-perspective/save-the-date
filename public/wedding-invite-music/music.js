// The music of the invite: seven real recordings, one per place. It looks at where the story is (window.opening()) and changes the piece there.
// The five Epidemic Sound pieces (welcome, haldi, cocktail, pheras, lanterns) were cut from full files by source/trim.py; they need a plan that is active when the invite goes live.
{
  // leg, part: after which swipe it changes, and how far along that way (0 to 1). from: where the piece starts. loop: [from, to, crossfade], in seconds of the file.
  // The fade happens DURING the journey: it starts about half way and is over when the next place has arrived (the couple's call, 2 Jan 2027; from three quarters on was too late, at once on leaving too early).
  // A leg also holds the writing before we leave and after we land, so the parts differ. The couple's own cues: the dhol starts once the hornbills have come down to the mango trees, the shehnai at the first rose arch.
  // bar: [a bar line, length]: the old piece is left on one of its own bar lines. rate: 1.0595 = one note higher, so that everything is in D. gain: all about equally loud.
  // in: [starts after, grows over (s), opens from Hz (0 = not dull)]; out: [this piece leaves over (s), dull to Hz]
  const PLACES = [
    { id: 'welcome', leg: 0, part: 0, url: 'music/welcome.mp3?v=2', from: 14, loop: [19.44000, 79.44000, 0.02], bar: [5.380, 1.5], gain: 0.5, in: [0, 0.8, 0], out: [3, 900] },
    { id: 'haldi', leg: 2, part: 0.34, url: 'music/haldi.mp3?v=2', from: 0.250, loop: [17.99600, 93.12643, 0.02], bar: [-3.924, 2.08696], gain: 0.4, in: [0, 1.2, 0], out: [3.5, 500] },
    { id: 'cocktail', leg: 3, part: 0.33, url: 'music/cocktail.mp3?v=2', from: 0.100, loop: [6.48000, 47.16277, 0.02], bar: [6.440, 1.84922], gain: 0.48, in: [0.6, 1.5, 0], out: [3.5, 500] },
    { id: 'baraat', leg: 5, part: 0.7, url: 'music/dhol.mp3?v=2', from: 0.5, loop: [0.5, 44.1224, 0.01], bar: [0.5, 1.3632], gain: 0.7, in: [0, 5, 350], out: [4.5, 600] },
    { id: 'varmala', leg: 6, part: 0.33, url: 'music/shehnai.mp3?v=2', from: 4, loop: [9.58, 73.02, 1.5], rate: 1.0216, gain: 0.66, in: [0.8, 2.5, 0], out: [5, 300], drone: 1 },
    { id: 'pheras', leg: 7, part: 0.43, url: 'music/pheras.mp3?v=2', from: 0.250, loop: [19.69000, 107.88000, 2.5], rate: 1.0595, gain: 0.63, in: [0.5, 3, 0], out: [4.5, 1500], drone: 1 },
    { id: 'lanterns', leg: 8, part: 0.4, url: 'music/lanterns.mp3?v=2', from: 0.250, loop: [14.78000, 103.92000, 2.5], gain: 0.45, in: [0.5, 2, 0], out: [5, 1500] },
  ]
  const OPEN = 20000, TANPURA = { id: 'drone', url: 'music/drone.mp3?v=2', from: 0.5, loop: [0.5, 6.325011, 0.01], gain: 1.6 } // soft, 3 s to arrive and 6 to leave
  const LEGS = 10 // v87: no stop at the house gate (cocktail is now a third of the way from the Haldi to the board). if a stop is added to the story or taken out, PLACES has to follow. v86: the drum stop is gone (varmala, pheras, lanterns one leg earlier) and the last leg is the Thank You lantern, where the lanterns piece plays on

  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }), master = ctx.createGain()
  master.gain.value = 0; master.connect(ctx.destination)
  try { navigator.audioSession.type = 'playback' } catch {} // iPhone: also with the silent switch on

  // ---- the files: only what plays or comes next is kept unpacked
  const buf = {}, live = {}
  const unpack = (p) => buf[p.id] ??= fetch(p.url, { priority: 'low' }).then((r) => { if (!r.ok) throw new Error(p.id + ' ' + r.status); return r.arrayBuffer() }).then((b) => ctx.decodeAudioData(b)).then((b) => {
    // the end of the loop melts into what comes before its start, so the jump back is not heard
    const [a, z, x] = p.loop.map((t) => Math.round(t * b.sampleRate))
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x; i++) { const k = (i + 1) / x * Math.PI / 2; d[z - x + i] = d[z - x + i] * Math.cos(k) + d[a - x + i] * Math.sin(k) } }
    return b
  }).catch((e) => { delete buf[p.id]; throw e })
  const needs = (p) => [p, ...(p.drone ? [TANPURA] : [])]
  const prepare = (p) => Promise.all(needs(p).map(unpack))
  const release = (id) => { const v = live[id]; delete live[id]; delete buf[id]; if (v) { v.s.stop(); v.s.disconnect(); v.f.disconnect(); v.g.disconnect(); try { v.s.buffer = null } catch {} } } // without the null Safari keeps it for ever
  // a line from a list of values; u runs from 0 to 1 over the time given
  const draw = (param, f, at, secs) => param.setValueCurveAtTime(Float32Array.from({ length: 129 }, (_, i) => f(i / 128)), at, secs)
  const come = async (p, at, secs, hz = 0) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), rate = p.rate || 1, top = Math.min(OPEN, ctx.sampleRate / 2); s.buffer = await buf[p.id]; at = Math.max(at, ctx.currentTime + 0.02)
    f.type = 'lowpass'; f.Q.value = -3; f.frequency.value = hz || top; if (hz) draw(f.frequency, (u) => hz * (top / hz) ** u, at, secs)
    s.playbackRate.value = rate; s.loop = true; s.loopStart = p.loop[0]; s.loopEnd = p.loop[1]
    g.gain.value = 0; draw(g.gain, (u) => p.gain * Math.sin(Math.PI / 2 * u), at, secs)
    s.connect(f).connect(g).connect(master); s.start(at, p.from); live[p.id] = { s, f, g, p, at, rate, top }
  }
  const away = (id, at, secs, hz) => { const v = live[id]; draw(v.f.frequency, (u) => v.top * (hz / v.top) ** u, at, secs); draw(v.g.gain, (u) => v.p.gain * Math.cos(Math.PI / 2 * u), at, secs) }
  const until = (t) => new Promise((ok) => { const i = setInterval(() => { if (ctx.currentTime >= t) { clearInterval(i); ok() } }, 100) }) // the music's own clock: it stands still while the music is off
  const line = (v) => { // the next bar line of what is playing now
    const soon = ctx.currentTime + 0.1; if (!v?.p.bar) return soon
    const [a, z] = v.p.loop, [b0, bar] = v.p.bar; let pos = v.p.from + (soon - v.at) * v.rate; if (pos > z) pos = a + (pos - a) % (z - a)
    return soon + ((b0 - pos) % bar + bar) % bar / v.rate
  }

  // ---- the changes, one at a time
  let cur = -1, want = 0, busy = false, again = 0
  const go = async () => {
    if (busy) return; busy = true
    try {
      while (cur !== want) {
        const to = want, p = PLACES[to], old = PLACES[cur], had = Object.keys(live), will = needs(p).map((x) => x.id)
        await prepare(p) // the old piece goes on until this one is there
        const at = line(old && live[old.id]), [wait, secs, hz] = p.in; let end = at + wait + secs
        if (old) { away(old.id, at, ...old.out); end = Math.max(end, at + old.out[0]) }
        if (p.drone && !live.drone) { await come(TANPURA, at, 3); end = Math.max(end, at + 3) }
        await come(p, at + (old ? wait : 0), secs, hz)
        const gone = had.filter((id) => !will.includes(id)); if (gone.includes('drone')) { away('drone', at, 6, 4000); end = Math.max(end, at + 6) }
        cur = to; await until(end + 0.1); gone.forEach(release)
      }
      const next = PLACES[cur + 1], keep = [PLACES[cur], next].filter(Boolean).flatMap(needs).map((x) => x.id)
      for (const id in buf) if (!keep.includes(id)) release(id)
      if (next) prepare(next).catch(() => {})
    } catch (e) { console.warn('music:', e); again = performance.now() + 4000 } finally { busy = false }
  }

  // ---- where is the story? The stops are read from the story itself, so a change of its timing needs no change here
  let story, from
  const where = () => {
    const tl = window.opening?.(); if (!tl) return 0
    if (tl !== story) {
      const stops = [0, ...tl.getChildren(false, true, false).filter((t) => t.data === 'isPause').map((t) => t.startTime()).sort((a, b) => a - b), tl.duration()]
      if (stops.length !== LEGS + 1) console.warn('music: the story has', stops.length - 1, 'parts, the music was made for', LEGS)
      story = tl; from = PLACES.map((p) => (stops[p.leg] ?? Infinity) + p.part * ((stops[p.leg + 1] ?? 0) - stops[p.leg] || 0))
    }
    const t = tl.time(); let i = 0; while (i + 1 < from.length && t >= from[i + 1]) i++; return i
  }

  // ---- on and off. It starts by itself where the browser allows that, otherwise with the first TAP. A swipe is not enough: a trackpad never counts,
  // and on an iPhone a finger that has moved does not either (WebKit bugs 212117 and 248265). So while the browser holds the sound back (body.hush)
  // the button asks for a tap instead of a swipe, and a tap anywhere does the same as the button
  let on = true; try { on = sessionStorage.music !== 'off' } catch {}
  const button = document.createElement('button'); button.id = 'sound'; button.type = 'button'
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V5.5l10-2v12"/><ellipse cx="6.5" cy="17.5" rx="2.6" ry="2.1"/><ellipse cx="16.5" cy="15.5" rx="2.6" ry="2.1"/><path class="no" d="M4 3.5l16 17"/></svg>'
  const css = document.createElement('style'); css.textContent = `#sound{position:fixed;z-index:60;top:calc(4px + env(safe-area-inset-top));right:max(4px,calc(50vw - var(--H,100vh)*.31 + 4px));width:48px;height:48px;padding:6px;border:0;background:none;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#sound svg{display:block;width:36px;height:36px;padding:8px;border-radius:50%;border:1px solid rgba(255,246,228,.45);background:rgba(46,70,54,.85);fill:#FFF6E4;stroke:#FFF6E4;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#sound path{fill:none}#sound .no{stroke-width:2.2;display:none}#sound.off .no{display:block}#sound:focus-visible{outline:3px solid #FFF6E4;outline-offset:-3px;border-radius:50%}
body.hush .stage{cursor:pointer}body.hush #play>span{display:none}body.hush #play>span+b{font-size:0}body.hush #play>span+b::after{content:'Tap to go on';font-size:14px}body.hush #play[data-stop='0']>span+b::after{content:'Tap to open'}`
  document.head.append(css); document.body.append(button)
  const playing = () => on && ctx.state === 'running'
  const show = () => { button.classList.toggle('off', !playing()); button.setAttribute('aria-label', playing() ? 'Turn the music off' : 'Turn the music on'); document.body.classList.toggle('hush', on && !document.hidden && !playing()) }
  const wake = () => { if (on && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {}) }
  let rest
  button.addEventListener('click', () => {
    on = !playing(); try { sessionStorage.music = on ? 'on' : 'off' } catch {}
    clearTimeout(rest); wake(); master.gain.setTargetAtTime(+on, ctx.currentTime, on ? 0.15 : 0.08)
    if (!on) rest = setTimeout(() => { ctx.suspend() }, 500)
    show()
  })
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, (ev) => { if (!button.contains(ev.target)) wake() }, { capture: true, passive: true })
  let asked = false; const go1 = document.getElementById('play')
  addEventListener('pointerdown', (e) => { asked = document.body.classList.contains('hush') && !e.target.closest('button,a,input,textarea') }, true)
  addEventListener('click', () => { if (asked && go1 && !go1.classList.contains('off')) go1.click(); asked = false }) // iPhones send this only because of the cursor above
  document.addEventListener('visibilitychange', () => { document.hidden ? ctx.suspend() : wake() })
  ctx.addEventListener('statechange', show)
  if (on) master.gain.value = 1
  show(); wake(); unpack(PLACES[0]).catch(() => {})
  // the credit the shehnai, dhol and tanpura ask for: one small link, only when the story has come to its end
  const credit = document.createElement('a'); credit.id = 'credit'; credit.textContent = 'Music credits'; credit.href = 'music/CREDITS.txt'; credit.target = '_blank'; credit.hidden = true; document.body.append(credit)
  css.textContent += '#credit{position:fixed;z-index:59;left:50%;bottom:env(safe-area-inset-bottom);transform:translateX(-50%);padding:14px 16px 8px;font:12px/1.2 Georgia,serif;letter-spacing:.03em;color:#FFF6E4;text-shadow:0 1px 3px #000c;text-decoration:none}#credit[hidden]{display:none}'
  setInterval(() => { credit.hidden = window.opening?.()?.progress?.() !== 1 }, 400)
  setInterval(() => { if (!playing()) return; want = where(); if (cur !== want && performance.now() > again) go() }, 200)
  window.music = () => ({ state: ctx.state, on, playing: PLACES[cur]?.id, want: PLACES[want].id, busy, sounding: Object.keys(live), unpacked: Object.keys(buf), from, time: ctx.currentTime, ctx, master }) // for the tests
}
