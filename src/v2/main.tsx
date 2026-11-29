import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import StoryV2 from './StoryV2'

// (the couple, 17 Nov night: no floating RSVP button; the story ends on the RSVP board)
// MUSIC (the couple, 17 Nov night): the first 33 s of their chosen track on a loop with forest birdsong under it, all
// the way through. It starts BY ITSELF: we try at once, and because phones refuse sound until the guest has touched
// the page, we try again on every touch, tap or key until it plays. The button then only turns it off (and on again).
// The balance is baked into the files (iPhones ignore `volume`). It stops while the page is hidden.
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
function Music() {
  const [on, setOn] = useState(false)
  const audio = useRef<HTMLAudioElement[]>([])
  const wanted = useRef(true) // false once the guest has turned it off themselves
  const play = () => Promise.all(audio.current.map((a) => a.play())).then(() => setOn(true), () => { audio.current.forEach((a) => a.pause()); setOn(false) })
  useEffect(() => {
    // preload none: the two files (1 MB) must not compete with the first screen; they are fetched once the pictures are in (`v2loaded`) or on the guest's first touch, whichever comes first
    audio.current = ['music', 'birds'].map((f) => { const a = new Audio(); a.preload = 'none'; a.src = `${import.meta.env.BASE_URL}v2/${f}.mp3`; a.loop = true; return a })
    const warm = () => audio.current.forEach((a) => { if (a.preload !== 'auto') { a.preload = 'auto'; if (a.paused) a.load() } })
    addEventListener('v2loaded', warm, { once: true })
    const tryIt = () => { if (wanted.current && audio.current[0].paused && !document.hidden) play() }
    const vis = () => { if (document.hidden) audio.current.forEach((a) => a.pause()); else tryIt() }
    addEventListener('v2loaded', tryIt, { once: true }) // the unprompted first try waits for the pictures; a touch still starts it at once
    GESTURES.forEach((g) => addEventListener(g, tryIt, { passive: true }))
    document.addEventListener('visibilitychange', vis)
    return () => { GESTURES.forEach((g) => removeEventListener(g, tryIt)); document.removeEventListener('visibilitychange', vis); audio.current.forEach((a) => a.pause()) }
  }, [])
  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation()
    wanted.current = !on
    if (on) { audio.current.forEach((a) => a.pause()); setOn(false) } else play()
  }
  return <button type="button" className={`music${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={on ? 'Turn the music off' : 'Play music'} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={toggle}><span aria-hidden="true">♪</span>{on ? '' : wanted.current ? ' Tap for music' : ' Music off'}</button>
}

// THE NUDGE: a small arrow at the bottom when the guest has stopped part-way through the story.
// Swipe version (what guests get): an arrow pointing UP with "swipe up" under it, 2.5 s after a scene has finished
// playing, on every screen from the first until the RSVP board is down. Scroll version (`?swipe=0`): the old bare
// down arrow after 4 s. (`v2progress` only comes from the animated story, so the still version never shows it.)
const SWIPE = !/[?&]swipe=0\b/.test(location.search)
const HINT = +(/[?&]hint=([1-3])\b/.exec(location.search)?.[1] ?? 0)
function Nudge() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    let p = 0, timer = 0, live = !SWIPE // swipe: only once the animated story has said it is at rest (the still version never does)
    const ok = () => live && (SWIPE || p > 0.02) && p < 0.985
    // swipe version (the couple, 23 Nov: "the moment the animation gets over, not wait"): the story says when a scene
    // has finished (`v2rest`) and the arrow shows at once; while it plays, the arrow is hidden. A gesture that did
    // not start a scene (too short) only hides it for a moment.
    const arm = () => { setShow(false); clearTimeout(timer); timer = window.setTimeout(() => setShow(ok()), SWIPE ? 600 : 4000) }
    const prog = (e: Event) => { const v = (e as CustomEvent<number>).detail; if (Math.abs(v - p) > 1e-5) { p = v; if (SWIPE) { setShow(false); clearTimeout(timer) } else arm() } }
    const rest = () => { live = true; clearTimeout(timer); setShow(ok()) }
    const moves = ['scroll', 'wheel', 'touchmove', 'keydown'] as const
    moves.forEach((m) => addEventListener(m, arm, { passive: true }))
    addEventListener('v2progress', prog); addEventListener('v2rest', rest)
    if (!SWIPE) arm()
    return () => { clearTimeout(timer); moves.forEach((m) => removeEventListener(m, arm)); removeEventListener('v2progress', prog); removeEventListener('v2rest', rest) }
  }, [])
  // ?hint=1|2|3: three "swipe up" options for the couple to compare (29 Nov). Keep the winner, delete the rest.
  const hand = <svg viewBox="0 0 24 24"><path d="M18.84 15.87l-4.54-2.26c-.17-.07-.35-.11-.54-.11H13v-6c0-.83-.67-1.5-1.5-1.5S10 6.67 10 7.5v10.74l-3.43-.72c-.08-.01-.15-.03-.24-.03-.31 0-.59.13-.79.33l-.79.8 4.94 4.94c.27.27.65.44 1.06.44h6.79c.75 0 1.33-.55 1.44-1.28l.75-5.27c.01-.07.02-.14.02-.2 0-.62-.38-1.16-.91-1.38z" /></svg>
  const body = !SWIPE ? <i /> : HINT === 1 ? <><em><i /><i /><i /></em><span>swipe up</span></>
    : HINT === 2 ? <><b>{hand}</b><span>swipe up</span></>
    : HINT === 3 ? <b className="pill"><em><i /><i /></em><span>swipe up</span></b>
    : <><i /><span>swipe up</span></>
  return <p className={`nudge${SWIPE ? '' : ' down'}${HINT ? ` h${HINT}` : ''}${show ? ' is-on' : ''}`} aria-hidden="true">{body}</p>
}

const App = () => <main><StoryV2 /><Music /><Nudge /></main>

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
