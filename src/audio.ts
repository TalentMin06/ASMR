const tracks = [
  ['Wood Bath', 'wood'],
  ['Night Harp', 'harp'],
  ['Soft Rain', 'rain'],
  ['Campfire', 'fire'],
  ['Moon Notes', 'notes'],
]

export function player() {
  const audio = document.querySelector('audio')!
  const play = document.getElementById('play')!
  const mode = document.getElementById('mode')!
  const list = document.getElementById('tracks')!
  let current = 0
  let generation = 0
  let failures = 0
  let active = false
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
  function render() {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === current)))
    play.textContent = active ? 'Pause' : 'Play'
    play.classList.toggle('active', active)
    mode.textContent = audio.loop ? 'Repeat one' : 'In order'
    mode.classList.toggle('ordered', !audio.loop)
  }
  function start() {
    const token = ++generation
    active = true
    render()
    function failed(error: unknown) {
      if (generation !== token) return
      console.warn('Cannot play', tracks[current][0], error)
      if (++failures < tracks.length) select((current + 1) % tracks.length)
      else {
        stop()
        render()
      }
    }
    audio.onerror = () => {
      if (audio.error) failed(audio.error)
    }
    audio.play().catch(failed)
  }
  function stop() {
    generation++
    active = false
    audio.onerror = null
    audio.pause()
    audio.currentTime = 0
    audio.removeAttribute('src')
    audio.load()
  }
  function select(index: number) {
    stop()
    current = index
    audio.src = '/music/' + tracks[index][1] + '.mp3'
    start()
  }
  audio.loop = true
  audio.onplaying = () => {
    if (!audio.paused) failures = 0
  }
  audio.onended = () => {
    if (active && audio.ended) select(audio.loop ? current : (current + 1) % tracks.length)
  }
  mode.onclick = () => {
    audio.loop = !audio.loop
    render()
  }
  play.onclick = () => {
    if (active) {
      generation++
      active = false
      audio.pause()
      render()
    } else if (audio.src) start()
    else {
      failures = 0
      select(current)
    }
  }
  render()
  return {
    audio,
    enter() {
      if (!generation) select(current)
    },
  }
}
