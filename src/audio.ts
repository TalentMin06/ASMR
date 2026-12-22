import { icon } from './icons'

const tracks = [
  ['Night Harp', 'harp'],
  ['Wood Bath', 'wood'],
  ['Soft Rain', 'rain'],
  ['Campfire', 'fire'],
  ['Moon Notes', 'notes'],
]

type Playback = 'Paused' | 'Loading' | 'Playing'
export type Ambience = 'embers' | 'spring'
type Notify = (text: string, duration?: number) => void

// One local player per sound, shared by all props that control it. Setting
// src only on the first tap keeps both loops out of the opening download.
function ambientLoop(file: Ambience, label: string, volume: number, notify: Notify) {
  const clip = new Audio()
  clip.loop = true
  clip.preload = 'none'
  clip.volume = volume
  let generation = 0

  function failed() {
    generation++
    clip.pause()
    notify(label + ' unavailable · Tap to retry')
  }
  clip.onerror = () => {
    if (clip.error && !clip.paused) failed()
  }
  function toggle() {
    const token = ++generation
    if (!clip.paused) {
      clip.pause()
      notify(label + ' · Off', 1500)
      return
    }
    if (!clip.src || clip.error) clip.src = '/music/ambience/' + file + '.mp3'
    // Play inside the gesture. Ignore a late rejection if already switched off.
    clip.play().catch(() => {
      if (token === generation) failed()
    })
    notify(label + (clip.muted ? ' · On · Sound muted' : ' · On'), 1800)
  }
  return {
    clip, toggle,
    get hint() { return (clip.paused ? 'Play ' : 'Stop ') + label.toLowerCase() },
  }
}

export function player(notify: Notify) {
  const audio = document.querySelector('audio')!
  const ambience = {
    embers: ambientLoop('embers', 'Fire crackle', 0.82, notify),
    spring: ambientLoop('spring', 'Bubbling spring', 0.64, notify),
  }
  function setMuted(muted: boolean) {
    audio.muted = muted
    for (const { clip } of Object.values(ambience)) clip.muted = muted
  }
  const play = document.getElementById('play')!
  const mode = document.getElementById('mode')!
  const list = document.getElementById('tracks')!
  const summary = document.querySelector('#music summary')!
  let current = 0
  let generation = 0
  let failures = 0
  let state: Playback = 'Paused'
  const buttons = tracks.map(([name], index) => {
    const button = document.createElement('button')
    button.textContent = name
    button.onclick = () => {
      failures = 0
      select(index)
    }
    list.append(button)
    return button
  })

  function render(next: Playback) {
    state = next
    const name = tracks[current][0]
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === current)))
    const symbol = state === 'Playing' ? 'music' : state === 'Paused' ? 'musicPaused' : 'loading'
    summary.innerHTML = icon(symbol, 16) + name
    summary.setAttribute('aria-label', 'ASMR · ' + name + ' · ' + state)
    summary.setAttribute('aria-busy', String(state === 'Loading'))
    summary.classList.toggle('active', state === 'Playing')
    play.textContent = state === 'Playing' ? 'Pause' : state === 'Paused' ? 'Play' : 'Loading'
    play.setAttribute('aria-label', state === 'Paused' ? 'Play' : 'Pause')
    play.classList.toggle('active', state === 'Playing')
    if (state === 'Paused') play.insertAdjacentHTML('afterbegin', icon('music', 16))
  }

  function pause() {
    generation++
    audio.pause()
    render('Paused')
  }

  function failed(error: unknown) {
    console.warn('Cannot play', tracks[current][0], error)
    // A browser policy or interruption applies to the player, not to the track.
    const interrupted =
      (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) ||
      (error instanceof MediaError && error.code === MediaError.MEDIA_ERR_ABORTED)
    if (interrupted || ++failures >= tracks.length) {
      pause()
      return
    }
    select((current + 1) % tracks.length)
  }

  function start() {
    const token = ++generation
    render('Loading')
    // Keep play() in the click handler's stack. A subsequent pause or selection
    // supersedes this promise even if its rejection arrives much later.
    audio.play().catch((error) => {
      if (token === generation) failed(error)
    })
  }

  function select(index: number) {
    if (index === current && audio.src && !audio.error) {
      // Replay from the existing buffer; don't restart a pending download.
      if (audio.readyState >= audio.HAVE_METADATA) audio.currentTime = 0
      if (audio.paused) start()
      return
    }
    audio.pause()
    current = index
    // Replacing src resets the position and cancels the old resource selection.
    audio.src = '/music/' + tracks[index][1] + '.mp3'
    start()
  }

  audio.onplaying = () => {
    if (audio.paused || audio.currentSrc !== audio.src || audio.readyState < audio.HAVE_FUTURE_DATA) return
    failures = 0
    render('Playing')
  }
  audio.onwaiting = () => {
    if (!audio.paused && state === 'Playing') render('Loading')
  }
  audio.onpause = () => {
    if (audio.paused && !audio.ended && !audio.error && state !== 'Paused') render('Paused')
  }
  audio.onerror = () => {
    if (audio.error && state !== 'Paused') failed(audio.error)
  }
  audio.onended = () => {
    if (audio.ended && state !== 'Paused') select(audio.loop ? current : (current + 1) % tracks.length)
  }
  function loop(repeat: boolean) {
    audio.loop = repeat
    mode.textContent = repeat ? 'Repeat one' : 'In order'
    mode.classList.toggle('ordered', !repeat)
  }
  mode.onclick = () => loop(!audio.loop)
  play.onclick = () => {
    if (state !== 'Paused') return pause()
    failures = 0
    if (audio.src && !audio.error) start()
    else select(current)
  }
  loop(true)
  render('Paused')
  return { setMuted, ambience, enter: () => select(0) }
}
