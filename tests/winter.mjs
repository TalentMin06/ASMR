// Run against a production build on a local server. SOAK_SECONDS=300 adds a steady-state run.
// BASELINE=1 permits the old WebP build for a matched comparison.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const url = process.argv[2] || 'http://127.0.0.1:5173/'
const baseline = process.env.BASELINE === '1'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
})
const errors = []

async function measure(page, name, duration, walking = false) {
  const row = await page.evaluate(async ({ name, duration, walking }) => {
    const view = window.testView
    const { renderer } = view
    const key = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key }))
    const times = []
    let held = '', last, start, minPan = Infinity, maxPan = -Infinity
    let distance = 0, lastX, triangles = 0, calls = 0
    await new Promise(resolve => requestAnimationFrame(function frame(t) {
      start ??= t
      const elapsed = t - start
      const x = view.figures.find(f => f.avatar.id === view.me).model.root.position.x
      if (last !== undefined) {
        times.push(t - last)
        distance += Math.abs(x - lastX)
        triangles += renderer.info.render.triangles
        calls += renderer.info.render.calls
      }
      last = t
      lastX = x
      minPan = Math.min(minPan, view.pan)
      maxPan = Math.max(maxPan, view.pan)
      if (elapsed >= duration) {
        if (held) key('keyup', held)
        resolve()
        return
      }
      if (walking) {
        const next = Math.floor((elapsed + 1500) / 3000) % 2 ? 'a' : 'd'
        if (next !== held) {
          if (held) key('keyup', held)
          key('keydown', next)
          held = next
        }
      }
      requestAnimationFrame(frame)
    }))
    times.sort((a,b) => a - b)
    const n = times.length
    const round = v => Math.round(v * 100) / 100
    return {
      name, n, fps: round(n * 1000 / (last - start)), ms: round((last - start) / n),
      p95: round(times[Math.ceil(n * .95) - 1]), p99: round(times[Math.ceil(n * .99) - 1]),
      over50pct: round(times.filter(t => t > 50.01).length * 100 / n),
      draws: round(calls / n), triangles: round(triangles / n),
      ...renderer.info.memory, programs: renderer.info.programs.length,
      heapMiB: round(performance.memory?.usedJSHeapSize / 1048576),
      distance: round(distance), panRange: round(maxPan - minPan),
      snow: view.snow.geometry.drawRange.count, pixels: [view.canvas.width, view.canvas.height],
    }
  }, { name, duration, walking })
  console.log(JSON.stringify(row))
  if (walking) assert.ok(row.distance > 20, 'walking must cover the route')
  return row
}

// Check the real world matrices after dragging, including both limits of the room.
async function checkWindow(page) {
  const read = () => page.evaluate(() => {
    const { scene, camera, pan, snow } = window.testView
    const layers = scene.getObjectByName('Winter landscape').children
    return {
      pan, count: snow.geometry.index.count,
      x: Object.fromEntries(layers.map(layer => [layer.name, layer.matrixWorld.elements[12] - camera.position.x])),
    }
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => window.testView.width < 7)
  const drag = async (from, to) => {
    await page.mouse.move(from, 480)
    await page.mouse.down()
    await page.mouse.move(to, 480, { steps: 3 })
    await page.mouse.up()
  }
  for (let i = 0; i < 3; i++) await drag(25, 365)
  const left = await read()
  for (let i = 0; i < 4; i++) await drag(365, 25)
  const right = await read()
  assert.ok(left.pan < -8 && right.pan > 8)
  assert.equal(left.count, 480)
  const offset = name => left.x[name] - right.x[name]
  assert.ok(offset('Distant range') > 0)
  assert.ok(offset('Distant range') < offset('Near range'))
  assert.ok(offset('Near range') < offset('Snow banks'))
  assert.ok(offset('Snow banks') < right.pan - left.pan)
  assert.equal(offset('Valley lights'), offset('Valley'))
  await page.waitForTimeout(400)
  assert.deepEqual((await read()).x, right.x)
  await page.click('#settings')
  await page.locator('#quality').uncheck()
  assert.equal((await read()).count, 220)
  await page.locator('#quality').check()
  assert.equal((await read()).count, 480)
  await page.click('#close')
  await page.setViewportSize({ width: 1120, height: 560 })
  await page.waitForFunction(() => window.testView.width === 22.4)
  await page.mouse.move(80, 288)
  assert.ok(await page.isHidden('#hint'))
  const hat = () => page.evaluate(() => window.testView.self.hat)
  const initial = await hat()
  await page.mouse.click(100, 365)
  await page.waitForFunction(() => window.testView.self.mode === 'walk')
  assert.equal(await hat(), initial)
  await page.waitForFunction(() => window.testView.self.hat >= 11)
  const first = await hat()
  await page.mouse.click(100, 365)
  await page.waitForFunction(previous => window.testView.self.hat !== previous, first)
  console.log('Pan limits, depth order, stationary layers, quality and gift interactions passed')
}

try {
  const page = await browser.newPage({ viewport: { width: 832, height: 490 } })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  let fuji = false
  page.on('request', r => { if (r.url().endsWith('/fuji.webp')) fuji = true })
  // Expose the existing renderer only in the test browser, without changing game code or state.
  await page.route('**/assets/index-*.js', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('this.renderer.shadowMap.enabled',
      '(window.testView=this).renderer.shadowMap.enabled')
    await route.fulfill({ response, body })
  })
  await page.goto(url)
  await page.click('#enter')
  await page.waitForFunction(() => window.testView?.self && document.querySelector('#opening').hidden)
  assert.equal(fuji, baseline)
  await page.waitForTimeout(3000)
  console.log(browser.version(), await page.evaluate(() => {
    const gl = window.testView.renderer.getContext()
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  }))
  await measure(page, 'idle', 12000)
  await measure(page, 'walk', 12000, true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(3000)
  const narrow = await measure(page, 'portrait walk', 12000, true)
  assert.ok(narrow.panRange > 4)
  await page.setViewportSize({ width: 832, height: 490 })
  await page.waitForTimeout(3000)
  const soak = Number(process.env.SOAK_SECONDS || 0)
  for (let i = 0; i < soak; i += 30)
    await measure(page, 'steady ' + i, Math.min(30, soak - i) * 1000)
  if (!baseline) await checkWindow(page)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
