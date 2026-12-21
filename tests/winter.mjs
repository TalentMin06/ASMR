// Run against a production build on a local server. SOAK_SECONDS=300 adds a steady-state run.
// BASELINE=1 permits the previous player-driven build for a matched comparison.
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
    // Compare the actual GPU offsets with camera travel throughout each walk,
    // not only before and after (the player can return to the starting point).
    const cards = view.winter.layers
    const offsets = view.winter.root.children[0].material.uniforms.offsets.value
    const first = offsets.slice()
    let maxError = 0, movingWeather = 0
    let held = '', last, start, minPan = Infinity, maxPan = -Infinity
    let distance = 0, lastX, triangles = 0, calls = 0
    let minShift = Infinity, maxShift = -Infinity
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
      const cameraX = view.camera.position.x * 1768 / 22.4
      for (let i = 0; i < cards.length; i++) {
        const { name, rate, drift } = cards[i]
        if (drift) {
          if (first[i] !== offsets[i]) movingWeather |= 1 << i
          continue
        }
        const anchor = name === 'peak' ? 201 * view.width / 22.4 : 0
        maxError = Math.max(maxError, Math.abs(offsets[i] - anchor + cameraX * rate))
      }
      for (const { points, rate } of view.snow.passes)
        maxError = Math.max(maxError, Math.abs(points.position.x + cameraX * rate))
      const shift = view.snow.passes.at(-1).points.position.x
      minShift = Math.min(minShift, shift)
      maxShift = Math.max(maxShift, shift)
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
      shiftRange: round(maxShift - minShift), maxError,
      weather: cards.every((c,i) => !c.drift || (movingWeather & (1 << i))),
      snow: view.snow.passes?.map(p => p.geometry.drawRange.count) ?? view.snow.geometry.drawRange.count,
      pixels: [view.canvas.width, view.canvas.height],
    }
  }, { name, duration, walking })
  console.log(JSON.stringify(row))
  if (walking) assert.ok(row.distance > 20, 'walking must cover the route')
  if (!baseline) {
    assert.ok(row.maxError < .001, 'scenery and snow must track the camera only')
    assert.ok(row.weather, 'clouds and both mist layers must animate')
  }
  return row
}

// Re-render a single simulation frame with one band hidden at a time.
// Water, steam, characters and all other uniforms stay at the same instant.
async function checkSnowCover(page) {
  const bands = await page.evaluate(() => {
    const { renderer, scene, camera, snow, canvas, width } = window.testView
    const gl = renderer.getContext(), w = canvas.width, h = canvas.height
    function capture() {
      renderer.render(scene, camera)
      const rgba = new Uint8Array(4 * w * h)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
      return new Uint32Array(rgba.buffer)
    }
    const reference = capture()
    return snow.passes.map(({ points }) => {
      points.visible = false
      const comparison = capture()
      points.visible = true
      let inside = 0, outside = 0
      for (let i = 0; i < reference.length; i++) {
        if (reference[i] === comparison[i]) continue
        const y = (h - 1 - Math.floor(i / w)) / h
        const x = (i % w) / w
        const onPost = width === 22.4 && (Math.abs(x - .28) < .001 || Math.abs(x - .72) < .001)
        if (y > .384 || onPost) inside++
        else outside++
      }
      return { name: points.name, inside, outside }
    })
  })
  for (const { name, inside, outside } of bands) {
    assert.equal(inside, 0, name + ' must stay behind the sill and posts')
    assert.ok(outside > 10, name + ' must be visible through the window')
  }
}

// Check the GPU layer displacements and the three snow passes at both limits.
async function checkWindow(page) {
  const read = () => page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const { winter, pan, snow } = window.testView
    const material = winter.root.children[0].material
    const { sheet, offsets } = material.uniforms
    const x = {}
    winter.layers.forEach(({ name, drift }, i) => {
      if (!drift) x[name] = offsets.value[i]
    })
    for (const { points } of snow.passes) x[points.name] = points.position.x
    return {
      pan, x, count: snow.passes.map(p => p.geometry.index.count),
      time: snow.passes[0].points.material.uniforms.time.value,
      mountainIndices: winter.root.children[0].geometry.drawRange.count,
      image: sheet.value.image.naturalWidth,
      children: winter.root.children.length,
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
  await checkSnowCover(page)
  for (let i = 0; i < 4; i++) await drag(365, 25)
  const right = await read()
  assert.ok(left.pan < -8 && right.pan > 8)
  const high = [540, 254, 168]
  assert.deepEqual(left.count, high)
  assert.equal(left.image, 2880)
  const rates = { peak: .05, hills: .12, fine: .19, forest: .28, hamlet: .35,
    village: .48, middle: .61, banks: .8, close: 1 }
  for (const [key, rate] of Object.entries(rates)) {
    const delta = (right.pan - left.pan) * 1768 / 22.4 * rate
    assert.ok(Math.abs(left.x[key] - right.x[key] - delta) < .001, key)
  }
  await page.waitForTimeout(400)
  const paused = await read()
  assert.deepEqual(paused.x, right.x)
  assert.ok(paused.time > right.time)
  await page.click('#settings')
  await page.locator('#quality').uncheck()
  const reduced = await read()
  assert.deepEqual(reduced.count, [218, 114, 80])
  assert.equal(reduced.mountainIndices, left.mountainIndices - 6)
  await page.locator('#quality').check()
  const restored = await read()
  assert.deepEqual(restored.count, high)
  assert.equal(restored.children, left.children)
  assert.equal(restored.mountainIndices, left.mountainIndices)
  await page.click('#close')
  // Start at the right limit, then cross the crop threshold several times.
  for (const [width, height] of [[1120,560], [390,844], [1120,560], [734,562], [1120,560]]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(w => window.testView.canvas.width === w, width)
    const frame = await read()
    if (width === 1120) {
      // Clamping from the left edge can give -0 when the viewport fills the room.
      assert.ok(frame.pan === 0, 'wide view must have exactly zero camera travel')
      for (const [name, offset] of Object.entries(frame.x))
        assert.ok(offset === (name === 'peak' ? 201 : 0), name + ' retained a stale offset')
    } else {
      assert.ok(Math.abs(frame.x.banks + frame.pan * 1768 / 22.4 * .8) < .001)
    }
  }
  await checkSnowCover(page)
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
  console.log('Pan limits, depth order, snow occlusion, stationary layers, quality and gift interactions passed')
}

try {
  const page = await browser.newPage({ viewport: { width: 832, height: 490 } })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  let fuji = false, sheet = 0
  page.on('response', r => { if (r.url().endsWith('/satoyama.webp') && r.ok()) sheet++ })
  page.on('request', r => { if (r.url().endsWith('/fuji.webp')) fuji = true })
  // Expose the existing renderer only in the test browser, without changing game code or state.
  await page.route('**/assets/index-*.js', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('this.renderer.shadowMap.enabled',
      '(window.testView=this).renderer.shadowMap.enabled')
    await route.fulfill({ response, body })
  })
  if (baseline) {
    await page.goto(url)
  } else {
    // Hold the HD atlas until gameplay has rendered. A solid blue placeholder
    // or a startup that blocks on the full download should fail this check.
    let release
    const gate = new Promise(resolve => { release = resolve })
    await page.route('**/satoyama.webp', async route => {
      await gate
      await route.continue()
    })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    try {
      await page.waitForFunction(() => window.testView?.frames > 0)
      assert.equal(await page.evaluate(() => window.testView.figures[0].model.hatId), 2, 'opening towel')
      const width = await page.evaluate(() =>
        window.testView.winter.root.children[0].material.uniforms.sheet.value?.image?.naturalWidth)
      assert.ok(width > 0 && width < 2880, 'the opening window must already have a snow texture')
    } finally {
      release()
    }
    await page.waitForFunction(() =>
      window.testView.winter.root.children[0].material.uniforms.sheet.value.image.naturalWidth === 2880)
  }
  await page.click('#enter')
  await page.waitForFunction(() => window.testView?.self && document.querySelector('#opening').hidden)
  assert.equal(fuji, false)
  await page.waitForTimeout(3000)
  console.log(browser.version(), await page.evaluate(() => {
    const gl = window.testView.renderer.getContext()
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  }))
  await measure(page, 'idle', 12000)
  const wide = await measure(page, 'walk', 12000, true)
  if (!baseline) {
    assert.equal(sheet, 1)
    assert.ok(wide.shiftRange === 0 && wide.panRange === 0)
  }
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
