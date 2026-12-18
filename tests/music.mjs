// Run against a running game: node tests/music.mjs [game URL]
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:5173/'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--autoplay-policy=document-user-activation-required'],
})
const songs = [
  ['Night Harp', 'harp'],
  ['Wood Bath', 'wood'],
  ['Soft Rain', 'rain'],
  ['Campfire', 'fire'],
  ['Moon Notes', 'notes'],
]
try {
  const page = await browser.newPage({ viewport: { width: 832, height: 490 } })
  const errors = []
  const requests = new Set()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /cannot play|autoplay|NotAllowedError/i.test(m.text())) errors.push(m.text())
  })
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/music/')) requests.add(path)
  })
  await page.addInitScript(() => {
    window.playersUsed = new Set()
    window.starts = 0
    document.addEventListener('play', (e) => {
      window.playersUsed.add(e.target)
      window.starts++
    }, true)
  })
  const buttons = page.locator('#tracks button')
  const summary = page.locator('#music summary')
  const note = () => summary.locator('svg path').getAttribute('d')
  const playing = async (index) => {
    await page.waitForFunction(([name, file]) => {
      const a = document.querySelector('audio')
      const label = document.querySelector('#music summary').getAttribute('aria-label')
      return a.currentSrc.endsWith('/' + file + '.mp3') && !a.paused && a.currentTime > 0.1 &&
        label === 'ASMR · ' + name + ' · Playing'
    }, songs[index])
    assert.equal(await page.textContent('#tracks [aria-pressed=true]'), songs[index][0])
    assert.equal(await page.textContent('#play'), 'Pause')
  }

  await page.goto(url)
  assert.equal(requests.size, 0)
  assert.equal(await page.evaluate(() => window.starts), 0)
  await page.click('#enter')
  await playing(0)
  assert.equal(await page.evaluate(() => window.starts), 1)
  assert.deepEqual([...requests], ['/music/harp.mp3'])
  const playingNote = await note()
  assert.ok(playingNote)
  await summary.click()
  for (let i = 1; i < songs.length; i++) {
    await buttons.nth(i).click()
    await playing(i)
  }
  await page.click('#play')
  assert.ok(await page.evaluate(() => document.querySelector('audio').paused))
  assert.notEqual(await note(), playingNote)
  const pausedAt = await page.evaluate(() => document.querySelector('audio').currentTime)
  await page.click('#play')
  await page.waitForFunction(t => document.querySelector('audio').currentTime > t, pausedAt)
  await playing(4)
  await page.evaluate(() => document.querySelector('audio').pause())
  await page.waitForFunction(() => document.querySelector('#play').textContent === 'Play')
  await buttons.nth(0).click()
  await playing(0)
  console.log('Gesture, five tracks, pause/resume, external pause and selection while paused passed')

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 250, downloadThroughput: 125000, uploadThroughput: 125000,
  })
  const points = await buttons.evaluateAll(items => items.map(item => {
    const r = item.getBoundingClientRect()
    return [r.x + r.width / 2, r.y + r.height / 2]
  }))
  await page.evaluate(() => {
    window.selections = []
    document.querySelector('#tracks').addEventListener('click', () => {
      window.selections.push(document.querySelector('#music summary').getAttribute('aria-label'))
    })
  })
  const expected = []
  for (let i = 1; i <= 24; i++) {
    const index = i % songs.length
    await page.mouse.click(...points[index])
    expected.push('ASMR · ' + songs[index][0] + ' · Loading')
  }
  assert.deepEqual(await page.evaluate(() => window.selections), expected)
  await playing(4)
  assert.equal(await page.evaluate(() => window.playersUsed.size), 1)
  assert.equal(await page.locator('audio').count(), 1)
  console.log('24 rapid selections with no cache, 250 ms latency and 1 Mbps passed')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  })
  await page.reload()
  assert.equal(await page.evaluate(() => window.starts), 0)
  await page.click('#enter')
  await playing(0)
  assert.equal(await page.evaluate(() => window.starts), 1)
  assert.deepEqual(errors, [])
  console.log('Reload, single start and clean console passed')
} finally {
  await browser.close()
}
