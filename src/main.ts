import './style.css'
import { View } from './scene'
import { invites } from './invites'
import { Connection } from './network'
import { player } from './audio'
import { icon } from './icons'
import { clamp, distance, hats, isHat, pools } from '../shared/world'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const canvas = el('room') as HTMLCanvasElement
if (
  !canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' })
) {
  el('enter').hidden = true
  el('headphones').textContent = 'Enable WebGL 2 and hardware acceleration, then reload.'
  throw new Error('WebGL 2 unavailable')
}
const view = new View(canvas)
const sound = player(notify)
const net = new Connection()
const settings = { hat: 0, muted: false, names: false, quality: true }
try {
  const value = JSON.parse(localStorage.getItem('onsen:v1') || '{}')
  if (isHat(value.hat)) settings.hat = value.hat
  for (const k of ['muted', 'names', 'quality'] as const)
    if (typeof value[k] === 'boolean') settings[k] = value[k]
} catch {}
function save() {
  try {
    localStorage.setItem('onsen:v1', JSON.stringify(settings))
  } catch {}
}
const online = el('online'),
  hint = el('hint'),
  toast = el('toast'),
  options = el('options')
let toastTimer = 0
function notify(text: string, duration = 2500) {
  toast.textContent = text
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.hidden = true), duration)
}
for (const id of ['hi', 'love', 'leave', 'close', 'settings', 'full'] as const)
  el(id).insertAdjacentHTML('afterbegin', icon(id))
el('enter').insertAdjacentHTML('afterbegin', icon('bath', 29))
el('enter').insertAdjacentHTML('beforeend', icon('arrow', 24))
el('headphones').insertAdjacentHTML('afterbegin', icon('headphones', 18))
function mute() {
  sound.setMuted(settings.muted)
  el('mute').innerHTML = icon(settings.muted ? 'mute' : 'volume')
  el('mute').setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute')
}
mute()
el('mute').onclick = () => {
  settings.muted = !settings.muted
  mute()
  save()
}
el('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notify('Fullscreen unavailable in this browser')
  }
}
if (!document.fullscreenEnabled) el('full').hidden = true
function menu(show: boolean) {
  el('settings').setAttribute('aria-expanded', String(show))
  options.hidden = !show
  if (show) list()
}
const music = document.querySelector<HTMLDetailsElement>('#music')!
music.ontoggle = () => {
  if (music.open) menu(false)
}
document.addEventListener('pointerdown', e => {
  if (!music.contains(e.target as Node)) music.open = false
})
el('settings').onclick = () => menu(options.hidden)
el('close').onclick = () => menu(false)
input('show').checked = view.names = settings.names
input('show').onchange = () => {
  settings.names = view.names = input('show').checked
  save()
}
input('quality').checked = view.quality = settings.quality
if (!view.quality) view.resize()
input('quality').onchange = () => {
  settings.quality = view.quality = input('quality').checked
  view.resize()
  save()
}
function list() {
  const container = el('people')
  container.replaceChildren()
  for (const a of view.players.values()) {
    if (a.id === view.me) continue
    const row = document.createElement('div'),
      block = document.createElement('button'),
      report = document.createElement('button')
    const blocked = view.blocked.has(a.id)
    block.textContent = blocked ? 'Unblock' : 'Hide'
    block.onclick = () => {
      if (blocked) view.blocked.delete(a.id)
      else view.blocked.add(a.id)
      view.syncFigures()
      list()
    }
    report.textContent = 'Report'
    report.onclick = () => {
      net.send({ type: 'report', id: a.id })
      report.disabled = true
    }
    row.append(a.name, block, report)
    container.append(row)
  }
}
let reservations: Record<string, string> = {}
net.getHat = () => settings.hat
net.onEvent = (e) => {
  switch (e.type) {
    case 'welcome':
      view.me = e.id
      online.classList.remove('offline')
      toast.hidden = true
      break
    case 'sync': {
      reservations = e.reservations
      const count = view.players.size
      for (const id of e.removed) view.players.delete(id)
      for (const a of e.players) view.players.set(a.id, a)
      view.syncFigures()
      if (count !== view.players.size) {
        online.lastElementChild!.textContent = view.players.size + ' online'
        online.title = invite.code ? 'Private room' : 'Public onsen'
        if (!options.hidden) list()
      }
      if (view.self && settings.hat !== view.self.hat) {
        settings.hat = view.self.hat
        save()
      }
      el('leave').hidden = !view.self?.seat || view.self.mode === 'exit'
      break
    }
    case 'emote':
      view.emote(e.id, e.kind)
      break
    case 'notice':
      notify(e.text)
      break
  }
}
net.onDisconnect = (error) => {
  view.me = ''
  view.players.clear()
  view.syncFigures()
  reservations = {}
  online.classList.add('offline')
  online.lastElementChild!.textContent = error || 'Reconnecting…'
  if (error) {
    invite.problem(error)
    menu(true)
  }
  el('leave').hidden = true
  list()
}
const invite = invites(() => {
  if (!view.playing) return
  net.onDisconnect()
  online.lastElementChild!.textContent = 'Joining…'
  net.connect(invite.code)
})
const partner = el('partner')
const contact = el('contact')
function collaboration(open: boolean) {
  if (contact.hidden === !open) return
  partner.setAttribute('aria-expanded', String(open))
  contact.hidden = !open
  if (open) {
    hint.hidden = true
    const rect = partner.getBoundingClientRect()
    const w = contact.offsetWidth, h = contact.offsetHeight
    const x = rect.left - w - 8
    const y = rect.top + (rect.height - h) / 2
    contact.style.left = clamp(x, 6, innerWidth - w - 6) + 'px'
    contact.style.top = clamp(y, 6, innerHeight - h - 6) + 'px'
  }
}
partner.onclick = () => collaboration(contact.hidden)
el('dismiss').onclick = () => collaboration(false)
window.addEventListener('resize', () => collaboration(false))
document.addEventListener('pointerdown', (e) => {
  if (!contact.hidden && !contact.contains(e.target as Node) && !partner.contains(e.target as Node)) {
    collaboration(false)
    if (e.target === canvas) e.stopPropagation()
  }
}, true)
el('enter').onclick = () => {
  if (view.playing) return
  partner.hidden = false
  sound.enter()
  view.enter()
  document.body.classList.add('playing')
  el('hud').hidden = online.hidden = false
  online.lastElementChild!.textContent = 'Joining…'
  menu(false)
  net.connect(invite.code)
  document.querySelector<HTMLElement>('.utilities')!.hidden = false
  window.setTimeout(() => (el('opening').hidden = true), 540)
  if (view.width < 22.4) notify('Swipe to look around · Tap to walk or soak', 4000)
}
window.addEventListener('pagehide', () => net.close())
window.addEventListener('pageshow', (e) => {
  if (e.persisted && view.playing) net.connect(invite.code)
})
for (const kind of ['hi', 'love'] as const) el(kind).onclick = () => net.send({ type: 'emote', kind })
el('leave').onclick = () => net.send({ type: 'leave' })
function interact(x: number, y: number, click: boolean) {
  if (!view.playing) return
  const hit = view.find(x, y)
  if (!view.self && hit.type !== 'ambience') return
  if (click && hit.type !== 'ambience') view.manual = 0
  let text = ''
  if (hit.type === 'ambience') {
    const loop = sound.ambience[hit.sound]
    text = loop.hint
    if (click) loop.toggle()
  } else if (hit.type === 'gift') {
    text = 'Christmas Gift'
    if (click) net.send({ type: 'gift' })
  } else if (hit.type === 'hat') {
    text = hats[hit.hat]
    if (click) {
      net.send({ type: 'equip', hat: hit.hat })
      notify(text, 1500)
    }
  } else if (hit.type === 'pool') {
    const b = pools[hit.index],
      n = b.slots.length
    const free = b.slots
      .filter((s) => !reservations[s.id])
      .sort((a, c) => distance(a.soak, hit.pt) - distance(c.soak, hit.pt))
    const subtitle = n === 2 ? ' · Two will snuggle' : n === 1 ? ' · Solo' : ' · Shared'
    text = b.label + subtitle + ' · ' + (free.length ? free.length + ' free' : 'Full')
    if (click) {
      if (!free.length) notify('This bath is full')
      else {
        if (n === 2) notify('Bath for two · You’ll gently lean together', 3300)
        net.send({ type: 'soak', seat: free[0].id })
      }
    }
  } else if (click && hit.pt.z >= -5.6) {
    if (hit.pt.x < -8.25 && hit.pt.z < -.58) return
    // The solid base of the rack is not walkable deck.
    if (hit.pt.x > 8.33 && hit.pt.z > -.8 && hit.pt.z < 1.65) return
    net.send({ type: 'move', x: hit.pt.x, z: hit.pt.z })
  }
  view.canvas.style.cursor = text ? 'pointer' : 'default'
  hint.hidden = click || !text
  if (!hint.hidden) {
    hint.textContent = text
    const margin = hint.offsetWidth * 0.5 + 8
    hint.style.left = clamp(x, margin, innerWidth - margin) + 'px'
    hint.style.top = Math.max(y - 52, 10) + 'px'
  }
}
let down: { x: number; y: number; last: number; dragged: boolean } | null = null
view.canvas.onpointerdown = (e) => {
  if (!options.hidden) {
    menu(false)
    return
  }
  view.canvas.setPointerCapture(e.pointerId)
  down = { x: e.clientX, y: e.clientY, last: e.clientX, dragged: false }
}
view.canvas.onpointermove = (e) => {
  if (down) {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.dragged = true
    if (down.dragged) view.drag(e.clientX - down.last)
    down.last = e.clientX
  } else if (e.pointerType === 'mouse') interact(e.clientX, e.clientY, false)
}
view.canvas.onpointerup = (e) => {
  if (down && !down.dragged) {
    interact(e.clientX, e.clientY, true)
  }
  down = null
}
view.canvas.onpointerleave = () => (hint.hidden = true)
view.canvas.onpointercancel = () => (down = null)
const held = new Set<string>()
const dirs: Record<string, number[]> = {
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  arrowup: [0, -1],
  arrowdown: [0, 1],
  arrowleft: [-1, 0],
  arrowright: [1, 0],
}
function walk() {
  let x = 0,
    z = 0
  for (const key of held) {
    x += dirs[key][0]
    z += dirs[key][1]
  }
  net.send({ type: 'keys', x: Math.sign(x), z: Math.sign(z) })
}
window.onkeydown = (e) => {
  const key = e.key.toLowerCase()
  if (key === 'escape') {
    collaboration(false)
    music.open = false
    menu(false)
  }
  if (
    !view.playing ||
    !Object.hasOwn(dirs, key) ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return
  e.preventDefault()
  if (!held.has(key)) {
    held.add(key)
    walk()
  }
}
window.onkeyup = (e) => {
  if (held.delete(e.key.toLowerCase())) walk()
}
window.onblur = () => {
  held.clear()
  walk()
}
window.setInterval(() => {
  if (held.size) walk()
}, 225)
let idle = 0
function wake() {
  document.body.classList.remove('resting')
  window.clearTimeout(idle)
  idle = window.setTimeout(() => {
    if (options.hidden && view.playing) {
      document.body.classList.add('resting')
      hint.hidden = true
    }
  }, 16000)
}
for (const type of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(type, wake)
