// The music of the invite. Everything about it is in this file and in music/; the invite itself is not changed.
// It looks at where the story is (window.opening()) and brings in the music of that place, always on a bar line.
{
  // 90 beats a minute: a bar is 8/3 s, every piece is 8 bars. Each file has half a second extra on both sides of its loop
  const BAR = 8 / 3, PAD = 0.5, PIECE = 64 / 3, DRONE = 5.825011337868481, OPEN = 16000 // Hz: the files hold nothing above it
  // [the swipe after which it changes, how far along that way (0 to 1), piece, tanpura under it]. Swipe 0 = the first one
  const PLACES = [
    [0, 0, 'welcome'],
    [2, 0.04, 'haldi', 1],     // as we take off, so it is there when we land
    [3, 0.1, 'cocktail'],      // as the day goes
    [6, 0.42, 'baraat', 1],    // from far over the valley at dawn
    [8, 0.2, 'varmala', 1],    // before the rose arches
    [9, 0.35, 'pheras', 1],    // in the lit forest
    [10, 0.3, 'lanterns'],
  ].map(([leg, part, id, drone]) => ({ leg, part, id, drone: drone || 0, dhol: id === 'baraat' }))
  // The last three changes have a beat on both sides, so they simply melt (one bar in, two bars out). In the first three the drums and the brightness jump
  // (no drums -> all drums, bright -> soft, piano -> brass). There the new piece comes from far: quiet and dull first, then it opens over some bars, while the old one
  // goes dull and away; and it starts at the bar whose chords fit best with what is playing. Found by measuring (docs/music-example/source/tune.py).
  // bars = for each of the 8 bars of the old piece, the bar of the new one to start with (0 = its first).
  // out: [bars long, dull to Hz, bend, first bars at full strength]; come and dhol: [starts, ends (bars), dull from Hz, bend of the opening, bend of the loudness]
  const SOFT = {
    'welcome>haldi': { bars: [0, 7, 0, 3, 4, 7, 0, 7], out: [5, 2500, 1, 0.5], come: [0, 6, 600, 1.5, 1] },
    'haldi>cocktail': { bars: [3, 3, 2, 1, 2, 1, 2, 2], out: [4, 2500, 1.6, 0], come: [0.5, 5, 1000, 0.6, 1.5, 4] },
    'cocktail>baraat': { bars: [1, 2, 7, 0, 1, 2, 3, 0], out: [4, 700, 1, 0], come: [0, 5, 1000, 0.6, 1.5], dhol: [0, 6, 250, 0.6, 1.5] },
  }
  const LEGS = 11 // if a stop is added to the story or taken out, PLACES has to follow

  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }), master = ctx.createGain()
  master.gain.value = 0; master.connect(ctx.destination)
  try { navigator.audioSession.type = 'playback' } catch {} // iPhone: also with the silent switch on

  // ---- the files: fetched one ahead, and only what plays or comes next is kept unpacked (about 8 MB a piece)
  const raw = {}, buf = {}, live = {}
  const load = (id) => raw[id] ??= fetch(`music/${id}.mp3`, { priority: 'low' }).then((r) => { if (!r.ok) throw new Error(id + ' ' + r.status); return r.arrayBuffer() }).catch((e) => { delete raw[id]; throw e })
  const unpack = (id) => buf[id] ??= load(id).then((b) => ctx.decodeAudioData(b.slice(0))).catch((e) => { delete buf[id]; throw e })
  const needs = (p) => [p.id, ...(p.drone ? ['drone'] : []), ...(p.dhol ? ['dhol'] : [])]
  const prepare = (p) => Promise.all(needs(p).map(unpack))
  const release = (id) => { const v = live[id]; delete live[id]; delete buf[id]; if (v) { v.s.stop(); v.s.disconnect(); v.f.disconnect(); v.g.disconnect(); try { v.s.buffer = null } catch {} } } // without the null Safari keeps it for ever
  const voice = async (id, at, bar = 0) => { // zero = when its first bar was, or would have been
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = await buf[id]
    f.type = 'lowpass'; f.Q.value = -3; f.frequency.value = OPEN
    s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + (id === 'drone' ? DRONE : PIECE); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(at, PAD + bar * BAR); live[id] = { s, f, g, zero: at - bar * BAR }
  }
  const fade = (id, to, at, secs) => { const g = live[id].g.gain; g.setValueAtTime(1 - to, at); g.linearRampToValueAtTime(to, at + secs) }
  // a line from a list of values; u runs from 0 to 1 over the time given
  const draw = (param, f, at, secs) => param.setValueCurveAtTime(Float32Array.from({ length: 129 }, (_, i) => f(i / 128)), at, secs)
  const away = (id, [bars, hz, bend, full], at) => { draw(live[id].f.frequency, (u) => OPEN * (hz / OPEN) ** (u ** bend), at, bars * BAR); draw(live[id].g.gain, (u) => Math.cos(Math.PI / 2 * u), at + full * BAR, (bars - full) * BAR) }
  const come = (id, [a, b, hz, open, loud, there = b], at) => { live[id].f.frequency.value = hz; draw(live[id].f.frequency, (u) => hz * (OPEN / hz) ** (u ** open), at + a * BAR, (b - a) * BAR); draw(live[id].g.gain, (u) => Math.sin(Math.PI / 2 * u ** loud), at + a * BAR, (there - a) * BAR) }
  const until = (t) => new Promise((ok) => { const i = setInterval(() => { if (ctx.currentTime >= t) { clearInterval(i); ok() } }, 100) }) // the music's own clock: it stands still while the music is off

  // ---- the changes, one at a time: the new piece comes in one bar, the old one leaves in two
  let t0, cur = -1, want = 0, busy = false, again = 0
  const go = async () => {
    if (busy) return; busy = true
    try {
      while (cur !== want) {
        const to = want, p = PLACES[to], old = PLACES[cur]
        await prepare(p) // the old piece goes on until this one is there
        t0 ??= ctx.currentTime + 0.05
        const at = t0 + Math.max(0, Math.ceil((ctx.currentTime + 0.1 - t0) / BAR)) * BAR, lead = p.dhol ? BAR : 0, had = Object.keys(live), will = needs(p)
        const soft = old && SOFT[old.id + '>' + p.id]
        if (soft) {
          const bar = soft.bars[(Math.round((at - live[old.id].zero) / BAR) % 8 + 8) % 8], long = Math.max(soft.out[0], soft.come[1], soft.dhol?.[1] ?? 0)
          away(old.id, soft.out, at); await voice(p.id, at, bar); come(p.id, soft.come, at)
          if (p.dhol) { await voice('dhol', at, bar); come('dhol', soft.dhol, at) }
          if (p.drone && !live.drone) { await voice('drone', at); fade('drone', 1, at, 4 * BAR) }
          const gone = had.filter((id) => !will.includes(id)); if (gone.includes('drone')) fade('drone', 0, at, 4 * BAR)
          cur = to; await until(at + long * BAR + 0.1); gone.forEach(release); continue
        }
        for (const id of will) if (!live[id]) { const own = id === p.id; await voice(id, at + (own ? lead : 0)); fade(id, 1, at + (own ? lead : 0), !old ? 0.8 : own && !lead || id === 'dhol' ? BAR : 2 * BAR) }
        const gone = had.filter((id) => !will.includes(id)); for (const id of gone) fade(id, 0, at, 2 * BAR + lead)
        cur = to
        await until(at + 2 * BAR + lead + 0.1); gone.forEach(release)
      }
      const next = PLACES[cur + 1], keep = [...needs(PLACES[cur]), ...(next ? needs(next) : [])]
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
  show(); wake(); unpack('welcome').catch(() => {})
  setInterval(() => { if (!playing()) return; want = where(); if (cur !== want && performance.now() > again) go() }, 200)
  window.music = () => ({ state: ctx.state, on, playing: PLACES[cur]?.id, want: PLACES[want].id, busy, sounding: Object.keys(live), unpacked: Object.keys(buf), from, time: ctx.currentTime, ctx, master }) // for the tests
}
