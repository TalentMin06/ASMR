import assert from 'node:assert/strict'
import test from 'node:test'
import { Walk } from '../src/walk.ts'

test('15 Hz snapshots produce uniform floating-point motion for ten seconds at varying refresh rates', () => {
  for (const frames of [[1000 / 30], [1000 / 60], [1000 / 144], [8, 12, 43, 17, 20]]) {
    const walk = new Walk()
    const position = { x: 0, z: 0 }
    let packet = 0
    let now = 0
    for (let i = 0; now < 10100; i++) {
      now = Math.min(10100, now + frames[i % frames.length])
      while (packet * 1000 / 15 <= now) {
        const distance = (packet + 1) * 2.48 / 15
        walk.receive({ x: distance * 0.6, z: -distance * 0.8, yaw: 0 }, packet * 1000 / 15)
        packet++
      }
      walk.advance(position, now)
      if (now < 100) continue
      const expected = 2.48 * (1 / 15 + (now - 100) / 1000)
      assert.ok(Math.abs(position.x - expected * 0.6) < 1e-8)
      assert.ok(Math.abs(position.z + expected * 0.8) < 1e-8)
    }
  }
})

test('walk follows corners across dropped frames, stops at confirmed positions and clears on exit', () => {
  const walk = new Walk()
  const position = { x: 0, z: 0 }
  walk.receive({ x: 1, z: 0, yaw: 0 }, 0)
  walk.receive({ x: 1, z: 0, yaw: 0 }, 30) // Full sync on another player's join.
  walk.receive({ x: 1, z: 1, yaw: 1 }, 80)
  walk.advance(position, 90)
  assert.equal(position.z, 0)
  walk.advance(position, 130)
  assert.equal(position.x, 1)
  assert.ok(position.z > 0 && position.z < 1)
  walk.advance(position, 700)
  assert.deepEqual(position, { x: 1, z: 1 })
  walk.receive({ x: 2, z: 1, yaw: 2 }, 720)
  walk.clear()
  walk.advance(position, 850)
  assert.deepEqual(position, { x: 1, z: 1 })
})

test('a turn in place slows the approach without inserting a stationary step', () => {
  const walk = new Walk()
  const position = { x: 0, z: 0 }
  walk.receive({ x: 1, z: 0, yaw: 1 }, 0)
  walk.advance(position, 60)
  walk.receive({ x: 1, z: 0, yaw: 0.5 }, 67)
  walk.advance(position, 110)
  const x = position.x
  walk.receive({ x: 0, z: 0, yaw: -1 }, 134)
  walk.advance(position, 150)
  assert.ok(position.x > x && position.x < 1)
  walk.advance(position, 220)
  assert.ok(position.x < x)
})
