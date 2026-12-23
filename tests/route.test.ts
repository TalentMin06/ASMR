import assert from 'node:assert/strict'
import test from 'node:test'
import { Room } from '../server/room.ts'
import { clear } from '../server/navigation.ts'
import { distance, point, slots, walkSpeed, type Avatar } from '../shared/world.ts'
import { Walk } from '../src/walk.ts'

function session() {
  const room = new Room()
  const updates: Avatar[] = []
  const player = room.add(0, event => {
    if (event.type !== 'sync') return
    const self = event.players.find(p => p.id === player.state.id)
    if (self) updates.push(structuredClone(self))
  })
  function tick() {
    room.step(1 / 30)
    room.step(1 / 30)
    room.sync()
  }
  return { room, player, updates, tick }
}

test('the server sends one plan per click, replaces it on redirect and cancels on keyboard takeover', () => {
  const { room, player, updates, tick } = session()
  room.command(player, { type: 'move', x: 5, z: 5 })
  tick()
  assert.deepEqual(updates[0].route, [point(5, 5)])
  tick()
  assert.equal(updates[1].route, undefined)
  room.command(player, { type: 'soak', seat: 'cedar0' })
  tick()
  assert.deepEqual(updates[2].route?.at(-1), slots.find(s => s.id === 'cedar0')!.approach)
  room.command(player, { type: 'keys', x: 0, z: 1 })
  tick()
  assert.equal(updates[3].route, null)
  assert.equal(player.reserve, undefined)
  tick()
  assert.equal(updates[4].route, undefined)
  assert.equal(player.state.route, undefined)
})

test('a click across the room keeps moving through delayed bursts and stays on the approved path', () => {
  const { room, player, updates, tick } = session()
  const start = point(player.state.x, player.state.z)
  room.command(player, { type: 'soak', seat: 'spring1' })
  for (let i = 0; i < 150 && !player.state.seat; i++) tick()
  assert.equal(player.state.mode, 'enter')
  const steps = updates.filter(p => p.mode === 'walk')
  assert.equal(steps.filter(p => p.route).length, 1)
  const path = steps[0].route!
  assert.ok(path.length > 3)
  const end = path.at(-1)!
  const lag = [70, 81, 82, 396, 78, 70, 92, 80, 73, 85, 64, 355, 83, 77, 65, 80, 85, 77]
  const arrival: number[] = []
  for (let i = 0; i < steps.length; i++)
    arrival.push(Math.max(arrival.at(-1) ?? 0, i * 1000 / 15 + lag[i % lag.length]))
  for (const hz of [30, 60, 144]) {
    const walk = new Walk()
    const pos = { ...start }
    let packet = 0
    for (let i = 0; i < 8 * hz; i++) {
      const now = i * 1000 / hz
      while (packet < steps.length && arrival[packet] <= now) {
        walk.receive(steps[packet], arrival[packet], pos)
        packet++
      }
      const before = { ...pos }
      walk.advance(pos, now)
      assert.ok(clear(pos), 'walk must stay on the deck')
      if (now > arrival[0] + 50 && !walk.arrived) {
        const speed = distance(pos, before) * hz
        assert.ok(speed > 0.25 && speed < walkSpeed * 1.26, 'unexpected speed ' + speed)
      }
    }
    assert.ok(walk.arrived)
    assert.ok(distance(pos, end) < 1e-6)
    walk.clear()
    assert.equal(walk.arrived, false)
    assert.equal(walk.yaw, undefined)
  }
})

test('playback is bounded during a dropout and yields to a new path, avoidance and manual movement', () => {
  const pos = point(0, 5)
  const walk = new Walk()
  walk.receive({ x: 0.1, z: 5, yaw: 1, route: [point(5, 5)] }, 0, pos)
  walk.advance(pos, 800)
  const limit = pos.x
  assert.ok(limit > 1 && limit <= 0.1 + walkSpeed * 0.65)
  walk.advance(pos, 2000)
  assert.equal(pos.x, limit)
  walk.receive({ ...pos, yaw: -1, route: [point(-3, 5)] }, 2010, pos)
  walk.advance(pos, 2110)
  assert.ok(pos.x < limit)
  walk.receive({ x: 1, z: 4.8, yaw: -1 }, 2120, pos)
  assert.equal(walk.yaw, undefined)
  walk.advance(pos, 2500)
  assert.deepEqual(pos, point(1, 4.8))
  walk.receive({ ...pos, yaw: 1, route: [point(5, 5)] }, 2510, pos)
  walk.receive({ x: 0.9, z: 4.8, yaw: -1, route: null }, 2520, pos)
  walk.advance(pos, 3000)
  assert.deepEqual(pos, point(0.9, 4.8))
})
