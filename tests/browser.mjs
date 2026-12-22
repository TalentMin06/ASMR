// Runs against built Node or local Workers deployment. Observes actual socket frames,
// never injects game state. The second client uses a touch screen.
import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
const port = process.env.TEST_WORKER_PORT || process.env.TEST_PORT || 4385
const base = 'http://127.0.0.1:' + port
const server = process.env.TEST_WORKER_PORT
  ? null
  : spawn(process.execPath, ['server/index.ts'], {
      stdio: 'inherit',
      env: { ...process.env, HOST: '127.0.0.1', PORT: port },
    })
const executablePath =
  process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
})
const errors = []
mkdirSync('test-results', { recursive: true })
async function wait(fn, label, ms = 18000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await fn()) return
    await delay(100)
  }
  throw Error('Timed out waiting for ' + label)
}
async function client(touch, url = base) {
  const context = await browser.newContext({
    viewport: { width: 832, height: 490 },
    hasTouch: touch,
    isMobile: touch,
  })
  const page = await context.newPage()
  const c = {
    page,
    id: null,
    users: new Map(),
    events: [],
    commands: [],
    ambience: new Set(),
    get self() {
      return this.users.get(this.id)
    },
  }
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/music/ambience/')) c.ambience.add(path)
  })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('websocket', (ws) => {
    if (!ws.url().endsWith('/live')) return
    ws.on('framesent', ({ payload }) => c.commands.push(JSON.parse(payload)))
    ws.on('framereceived', ({ payload }) => {
      const msg = JSON.parse(payload)
      if (msg.type === 'welcome') {
        c.id = msg.id
        c.users.clear()
      }
      if (msg.type === 'sync') {
        for (const a of msg.players) c.users.set(a.id, a)
        for (const id of msg.removed) c.users.delete(id)
      } else if (msg.type === 'emote') c.events.push(msg)
    })
  })
  await page.addInitScript(() => {
    // The loops are off-DOM. Observe actual media playback without replacing it.
    window.loops = new Set()
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('/music/ambience/')) window.loops.add(this)
      return play.call(this)
    }
    window.framesDrawn = 0
    requestAnimationFrame(function frame() {
      window.framesDrawn++
      requestAnimationFrame(frame)
    })
  })
  await page.goto(url)
  const brand = 'Capybara ASMR Room'
  assert.equal(await page.title(), brand)
  assert.equal(await page.textContent('#wordmark h1'), brand)
  assert.equal(await page.textContent('.brand span'), brand)
  assert.ok((await page.getAttribute('#room', 'aria-label')).startsWith(brand))
  assert.equal(await page.getAttribute('meta[property="og:title"]', 'content'), brand)
  assert.ok(await page.evaluate(() => {
    const mark = document.querySelector('.brand img')
    const title = document.querySelector('#wordmark').getBoundingClientRect()
    return mark.naturalWidth > 0 && title.left > mark.getBoundingClientRect().right && title.right < innerWidth
  }))
  if (url !== base) assert.equal(await page.isVisible('#private-badge'), true)
  c.button = async (id) => (touch ? page.tap('#' + id) : page.click('#' + id))
  c.tap = async (x, y, z) => {
    const u = 832 * (0.5 + x / 22.4),
      v = 490 * (0.5 + ((z + 4.66) * Math.sin(0.19 * Math.PI) - y * Math.cos(0.19 * Math.PI)) / 12.7)
    if (touch) await page.touchscreen.tap(u, v)
    else await page.mouse.click(u, v)
  }
  assert.deepEqual(await page.locator('button:visible').allTextContents(), ['Enter Onsen'])
  assert.equal(await page.evaluate(() => document.querySelector('audio').currentSrc), '')
  await c.button('enter')
  await page.waitForFunction(() => {
    const audio = document.querySelector('audio')
    return audio.currentSrc.endsWith('/harp.mp3') && !audio.paused && audio.currentTime > 0
  })
  assert.equal(await page.getAttribute('#music summary', 'aria-label'), 'ASMR · Night Harp · Playing')
  assert.ok(await page.isVisible('#music summary'))
  assert.ok(await page.isHidden('#playlist'))
  if (!touch) {
    await page.click('#music summary')
    assert.deepEqual(await page.locator('#tracks button').allTextContents(), [
      'Night Harp', 'Wood Bath', 'Soft Rain', 'Campfire', 'Moon Notes',
    ])
    assert.equal(await page.textContent('#tracks [aria-pressed=true]'), 'Night Harp')
    assert.ok(await page.evaluate(() => document.querySelector('audio').loop))
    await page.click('#tracks button:last-child')
    await page.waitForFunction(() => {
      const a = document.querySelector('audio')
      return a.currentSrc.endsWith('/notes.mp3') && a.currentTime > 0.3
    })
    await c.button('play')
    assert.ok(await page.evaluate(() => document.querySelector('audio').paused))
    assert.equal(await page.getAttribute('#music summary', 'aria-label'), 'ASMR · Moon Notes · Paused')
    await c.button('play')
    await c.button('mode')
    await page.click('#music summary')
    const state = await page.evaluate(() => {
      const a = document.querySelector('audio')
      return [a.src.endsWith('/notes.mp3'), a.loop, a.paused, a.currentTime > 0.3]
    })
    assert.deepEqual(state, [true, false, false, true])
    await page.evaluate(() => {
      const a = document.querySelector('audio')
      a.currentTime = a.duration - 0.3
    })
    await page.waitForFunction(() => {
      const a = document.querySelector('audio')
      return a.currentSrc.endsWith('/harp.mp3') && a.currentTime > 0
    })
  }
  await wait(() => c.self, 'welcome')
  assert.equal(c.self.hat, 0)
  return c
}
let a, b
const extra = []
try {
  await wait(
    async () =>
      fetch(base + '/healthz')
        .then((r) => r.ok)
        .catch(() => false),
    'server',
    5000,
  )
  a = await client(false)
  const image = await a.page.getAttribute('meta[property="og:image"]', 'content')
  const cover = await fetch(new URL(new URL(image, base).pathname, base))
  assert.equal(cover.status, 200)
  assert.equal(cover.headers.get('content-type'), 'image/webp')
  const mark = await a.page.getAttribute('link[rel=icon]', 'href')
  assert.ok((await fetch(new URL(mark, base))).ok)
  const original = a.id
  await a.page.context().grantPermissions(['clipboard-write', 'clipboard-read'], { origin: base })
  await a.button('settings')
  const copyright = await a.page.textContent('#copyright')
  assert.ok(copyright.includes('© 2026 Capybara ASMR Room. All rights reserved.'))
  assert.ok(copyright.includes('Free to play. Not authorized for redistribution.'))
  assert.equal(await a.page.getAttribute('#copyright a', 'href'), 'mailto:worldneedscuddles@yeah.net')
  const notices = await a.page.getAttribute('#copyright a[target=_blank]', 'href')
  const text = await (await fetch(new URL(notices, base))).text()
  for (const item of ['three.js authors', 'Einar Otto Stangvik', 'Fredoka Project', 'Nunito Project', 'Mapbox', 'Vite contributors'])
    assert.ok(text.includes(item), 'missing attribution for ' + item)
  await a.button('create-room')
  await wait(() => a.self && a.id !== original, 'move from public room')
  await a.button('copy-link')
  await a.page.waitForFunction(
    () => document.getElementById('room-status').textContent === 'Invite link copied',
  )
  const invitation = await a.page.evaluate(() => navigator.clipboard.readText())
  assert.equal(invitation, a.page.url())
  assert.match(new URL(invitation).hash, /^#room=[0-9a-f]{32}$/)
  await a.page.screenshot({ path: 'test-results/invite.png' })
  await a.button('close')
  b = await client(true, invitation)
  await wait(() => a.users.size === 2 && b.users.size === 2, 'two users')
  assert.equal(await b.page.textContent('#online'), '2 online')
  const both = (fn) => [a, b].every(fn)
  const soaked = (who) => who.self?.mode === 'soak'
  const together = () => both((c) => soaked(c) && c.self.cuddle)
  console.log('Joined from two browser contexts')
  await a.page.keyboard.down('a')
  await wait(() => b.users.get(a.id)?.x < -0.38 && b.users.get(a.id)?.yaw < -0.25, 'walking')
  await a.page.keyboard.up('a')
  await a.tap(-6.85, 0.62, -3.46)
  await wait(
    () => b.users.get(a.id)?.mode === 'walk' && a.commands.some((c) => c.seat === 'cedar0'),
    'solo request',
  )
  await b.tap(-6.85, 0.62, -3.46)
  await wait(() => soaked(a), 'cedar')
  assert.equal(a.self.seat, 'cedar0')
  assert.equal(b.self.seat, null)
  console.log('Solo bath is exclusive')
  await a.tap(-8.54, 0.34, 2.71)
  await wait(() => soaked(a) && a.self.seat === 'stones0', 'first bather')
  assert.equal(a.self.cuddle, false)
  await b.tap(-6.62, 0.34, 2.71)
  await wait(together, 'cuddle')
  await a.button('hi')
  await b.button('love')
  await wait(
    () =>
      b.events.some((e) => e.kind === 'hi' && e.id === a.id) &&
      a.events.some((e) => e.kind === 'love' && e.id === b.id),
    'reciprocal emotes',
  )
  assert.ok(together())
  await delay(700)
  await a.page.screenshot({ path: 'test-results/pair.png' })
  await b.button('leave')
  await wait(() => !a.self.cuddle && !b.self.seat, 'exit')
  console.log('Cuddle, independent gestures and exit passed')
  await Promise.all([a.tap(-2, 0.34, -0.4), b.tap(2, 0.34, -0.4)])
  await wait(() => both((c) => soaked(c) && c.self.seat.startsWith('spring')), 'shared')
  assert.ok(both((c) => !c.self.cuddle))
  const loops = (c, expected) => c.page.waitForFunction((names) => {
    const active = [...window.loops].filter((a) => !a.paused)
    return active.length === names.length && names.every(name =>
      active.some(a => a.loop && a.currentTime > 0 && a.currentSrc.endsWith('/' + name + '.mp3')))
  }, expected)
  assert.ok(both(c => c.ambience.size === 0))
  const before = a.commands.length
  await a.tap(-4.36, 0.648, -4.836)
  await loops(a, ['embers'])
  await a.tap(8.67, 0.73, 5.66)
  await loops(a, ['embers', 'spring'])
  assert.equal(b.ambience.size, 0)
  for (const muted of [true, false]) {
    await a.button('mute')
    assert.ok(await a.page.evaluate(value =>
      [...window.loops, document.querySelector('audio')].every(clip => clip.muted === value), muted))
  }
  await a.tap(4.36, 0.648, -4.836)
  await loops(a, ['spring'])
  await a.tap(8.67, 0.73, 5.66)
  await loops(a, [])
  assert.equal(await a.page.evaluate(() => window.loops.size), 2)
  assert.equal(a.commands.length, before)
  await b.tap(8.67, 0.73, 5.66)
  await loops(b, ['spring'])
  await b.tap(8.67, 0.73, 5.66)
  await loops(b, [])
  assert.ok(both(soaked))
  console.log('Local ambient loops, shared lantern switch, teapot, master mute and touch passed')
  const wear = async (c, id, x, y, z) => {
    await c.tap(x, y, z)
    await wait(
      () => c.self.hat === id && both((other) => other.users.get(c.id)?.hat === id),
      'synchronized accessory ' + id,
    )
  }
  await a.page.hover('#partner')
  assert.match(await a.page.locator('#partner strong').evaluate(el =>
    getComputedStyle(el, '::before').content), /Click to collaborate\./)
  for (const c of [a, b]) {
    const before = c.commands.length
    await c.button('partner')
    assert.equal(await c.page.getAttribute('#contact a', 'href'), 'mailto:worldneedscuddles@yeah.net')
    const rect = await c.page.locator('#contact').boundingBox()
    const portrait = await c.page.locator('#partner svg').boundingBox()
    const label = await c.page.locator('#partner strong').boundingBox()
    assert.ok(portrait.y + portrait.height <= label.y)
    assert.equal(await c.page.locator('#contact svg use').count(), 2)
    const tag = await c.page.locator('#partner').boundingBox()
    assert.ok(tag.width < 832 * .1 && tag.x + tag.width <= 832 - 20)
    assert.ok(rect.width <= 832 * .35 && rect.x + rect.width < tag.x)
    assert.equal((await c.page.textContent('#partner')).trim(), 'AD SPACE')
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 832 && rect.y + rect.height <= 490)
    if (c === a) await c.button('dismiss')
    else await c.page.touchscreen.tap(300, 200)
    assert.ok(await c.page.isHidden('#contact'))
    await c.tap(10.53, .59, .99)
    assert.ok(await c.page.isHidden('#hint'))
    assert.equal(c.commands.length, before)
  }
  await wear(a, 7, 10.68, 1.3, -.24)
  await wear(b, 2, 8.86, 1.3, -.24)
  await wear(a, 10, 8.96, .78, 1.21)
  await wear(a, 1, 9.77, 2.05, -0.45)
  await wear(b, 1, 9.77, 2.05, -0.45)
  await wear(b, 0, 9.77, 0.34, -0.03)
  await wear(b, 10, 8.96, .78, 1.21)
  await wear(a, 8, 9.77, 2.9, -0.45)
  console.log('Shared water, duplicate accessories, change and removal passed')
  await Promise.all([a.tap(5.64, 0.62, -3.68), b.tap(7.61, 0.62, -3.68)])
  await wait(together, 'second cuddling bath')
  assert.equal(b.self.hat, 10)
  await b.page.screenshot({ path: 'test-results/foam-bath.png' })
  assert.ok(await a.page.evaluate(() => {
    const song = document.querySelector('audio')
    return !song.paused && !song.loop && song.currentSrc.endsWith('/harp.mp3')
  }))
  await a.button('mute')
  await a.page.reload()
  await wait(() => !b.self.cuddle && b.users.size === 1, 'disconnect releases seat')
  await a.button('enter')
  await wait(() => a.self?.hat === 8 && b.users.size === 2, 'restored hat')
  assert.ok(await a.page.evaluate(() => document.querySelector('audio').muted))
  assert.equal(await a.page.getAttribute('#mute', 'aria-label'), 'Unmute')
  console.log('Disconnect and local settings passed')
  await b.page.setViewportSize({ width: 390, height: 844 })
  await delay(1000)
  // Pan all the way right. The emote buttons must not intercept a tap
  // on the teapot, even with the third (Leave Pool) button visible.
  await b.page.mouse.move(350, 225)
  await b.page.mouse.down()
  await b.page.mouse.move(30, 225, { steps: 3 })
  await b.page.mouse.up()
  const lastCommand = b.commands.length
  await b.page.touchscreen.tap(230, 767)
  await loops(b, ['spring'])
  await b.page.touchscreen.tap(230, 767)
  await loops(b, [])
  assert.equal(b.commands.length, lastCommand)
  assert.ok(soaked(b))
  await b.button('leave')
  await wait(() => !b.self.seat, 'portrait leave')
  await b.page.touchscreen.tap(108, 582)
  await wait(() => b.commands.at(-1)?.type === 'move', 'portrait tap')
  await b.page.screenshot({ path: 'test-results/portrait.png' })
  await b.page.setViewportSize({ width: 832, height: 490 })
  await delay(1200)
  for (const c of [a, b]) {
    const old = c.id
    await c.button('settings')
    await c.button('public-room')
    await wait(() => c.self && c.id !== old, 'return to public onsen')
    await c.button('close')
    assert.equal(new URL(c.page.url()).hash, '')
  }
  await wait(() => a.users.has(b.id) && b.users.has(a.id), 'public matching')
  console.log('Created room, copied link, joined, returned to public matching')
  for (let i = 0; i < 9; i++) {
    const ws = new WebSocket(base.replace('http', 'ws') + '/live')
    const people = new Set()
    extra.push({ ws, people })
    ws.on('open', () => ws.send(JSON.stringify({ type: 'join', hat: i })))
    ws.on('message', (data) => {
      const e = JSON.parse(data)
      for (const p of e.players || []) people.add(p.id)
    })
    await wait(() => people.size > 0, 'load client')
  }
  await wait(() => a.users.size === 10 && extra[8].people.size === 1, 'automatic spillover')
  const now = Date.now()
  const count = await a.page.evaluate(() => window.framesDrawn)
  for (let i = 0; i < 30; i++) {
    extra.slice(0, 8).forEach(({ ws }, j) => {
      const send = (c) => ws.send(JSON.stringify(c))
      send({ type: 'keys', x: Math.sign(Math.sin(j + i * 0.5)), z: Math.sign(Math.cos(j + i * 0.5)) })
      if (i % 6 === 0) send({ type: 'emote', kind: 'love' })
    })
    await delay(350)
  }
  const frames = await a.page.evaluate(() => window.framesDrawn)
  assert.equal(b.users.size, 10)
  console.log(
    '10 connections + overflow. Browser frame rate',
    (((frames - count) * 1000) / (Date.now() - now)).toFixed(2),
  )
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(a?.self, b?.self, a?.commands.at(-1)?.type, b?.commands.at(-1)?.type, errors)
  throw e
} finally {
  for (const { ws } of extra) ws.close()
  await browser.close()
  server?.kill()
}
