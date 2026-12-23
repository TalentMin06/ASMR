import assert from 'node:assert/strict'
import test from 'node:test'
import { DetailMonitor, pixelRatio, reducedRatio } from '../src/resolution.ts'

test('wide high detail uses physical pixels through 1440p, with a bounded large-display cost', () => {
  for (const [width, height, dpr] of [[1920, 1080, 1], [2560, 1440, 1], [1536, 864, 1.25], [1280, 720, 2]]) {
    const ratio = pixelRatio(width, height, dpr, true, true)
    assert.equal(ratio, dpr)
    assert.ok(reducedRatio(ratio, true, true) >= 1)
  }
  const large = pixelRatio(3840, 2160, 2, true, true)
  assert.ok(3840 * large > 2560 && 3840 * 2160 * large ** 2 <= 3072 * 1728 + 1)
  assert.equal(pixelRatio(390, 844, 3, true, false), 1.65)
  assert.equal(pixelRatio(1280, 720, 2, false, true), 0.74)
})

test('isolated slow frames never lock down detail and sustained recovery restores it in a busy room', () => {
  const monitor = new DetailMonitor()
  for (const fps of [15, 55, 19, 28, 20]) assert.equal(monitor.sample(fps, true), false)
  assert.equal(monitor.sample(24, true), true)
  for (const fps of [45, 48, 32, 41, 52]) assert.equal(monitor.sample(fps, true), true)
  assert.equal(monitor.sample(50, true), false)
  monitor.sample(14, true)
  assert.equal(monitor.sample(20, true), true)
  assert.equal(monitor.sample(20, false), false)
})
