import assert from 'node:assert/strict'
import test from 'node:test'
import { Room } from '../server/room.ts'
import { clear } from '../server/navigation.ts'
import { distance, fitting, giftBox, giftReach, christmasHats, hats, roomSize, slots, type Command, type Event } from '../shared/world.ts'

function simulate(room: Room, seconds: number, check?: () => void) {
  for (let i = 0; i < seconds * 30; i++) {
    room.step(1 / 30)
    check?.()
  }
}
test('every exit leads to every other seat and the rack, on clear ground', () => {
  for (const from of slots)
    for (const to of [...slots, null]) {
      const room = new Room()
      const p = room.add()
      Object.assign(p.state, from.approach)
      room.command(p, to ? { type: 'soak', seat: to.id } : { type: 'equip', hat: 4 })
      let before = { ...p.state }
      simulate(room, 16, () => {
        const s = p.state
        if (!s.seat) assert.ok(clear(s))
        assert.ok(distance(s, before) < 0.125)
        before = { ...s }
      })
      if (to) {
        assert.equal(p.state.seat, to.id)
        assert.equal(p.state.mode, 'soak')
        room.command(p, { type: 'leave' })
        simulate(room, 2)
        assert.equal(p.state.seat, null)
        assert.ok(distance(p.state, to.approach) < 0.01)
      } else {
        assert.equal(p.state.hat, 4)
        assert.ok(distance(p.state, fitting) < 1.81)
      }
    }
})
test('ten users can all soak. Only pairs lean in, with immediate disconnect cleanup', () => {
  const room = new Room()
  const people = slots.map(() => room.add())
  assert.equal(people.length, roomSize)
  people.forEach((p, i) => room.command(p, { type: 'soak', seat: slots[i].id }))
  simulate(room, 13)
  assert.equal(Object.keys(room.reservations()).length, 10)
  for (const [i, p] of people.entries()) {
    assert.equal(p.state.mode, 'soak')
    assert.equal(p.state.cuddle, ['hinoki', 'stones'].includes(slots[i].pool))
  }
  const a = people[5],
    b = people[6]
  room.remove(a)
  assert.equal(b.state.cuddle, false)
  assert.ok(!room.reservations().stones0)
  room.command(b, { type: 'keys', x: 1, z: 0 })
  assert.equal(b.state.mode, 'exit')
  simulate(room, 2)
  assert.ok(!room.reservations().stones1)
})
test('exclusive reservation, cancellation, expiry and reversal while entering', () => {
  const r = new Room(),
    a = r.add(),
    b = r.add()
  const claim = { type: 'soak', seat: 'cedar0' } as const
  r.command(a, claim)
  r.command(b, claim)
  assert.equal(r.reservations().cedar0, a.state.id)
  assert.equal(b.reserve, undefined)
  r.command(a, { type: 'move', x: 0, z: 4 })
  assert.ok(!r.reservations().cedar0)
  r.command(b, claim)
  b.deadline = 0.5
  simulate(r, 1)
  assert.ok(!r.reservations().cedar0)
  r.command(a, { type: 'soak', seat: 'spring3' })
  simulate(r, 1.1)
  assert.equal(a.state.mode, 'enter')
  const start = { ...a.state }
  r.command(a, { type: 'leave' })
  r.step(1 / 30)
  assert.ok(distance(a.state, start) < 0.125)
  simulate(r, 2)
  assert.deepEqual(r.reservations(), {})
})
test('server validates commands, movement bounds and both emote cooldowns', () => {
  const r = new Room(),
    events: Event[] = []
  const p = r.add(134),
    other = r.add(0, (e) => events.push(e))
  const before = structuredClone(p.state)
  for (const bad of [
    null,
    { type: 'move', x: Infinity, z: 3 },
    { type: 'keys', x: 3, z: 1 },
    { type: 'soak', seat: 'constructor' },
    { type: 'equip', hat: 1.5 },
    { type: 'emote', kind: 'run' },
    { type: 'teleport', x: 1, z: 2 },
  ]) {
    r.command(p, bad as Command)
  }
  simulate(r, 2)
  assert.deepEqual(p.state, before)
  for (let i = 0; i < 10; i++)
    for (const kind of ['hi', 'love'] as const) r.command(p, { type: 'emote', kind })
  assert.equal(events.length, 2)
  assert.equal(other.state.mode, 'idle')
  for (let i = 0; i < 120; i++) {
    r.command(p, { type: 'keys', x: Math.sign(Math.sin(i / 17)), z: Math.sign(Math.cos(i / 12)) })
    simulate(r, 0.4, () => assert.ok(clear(p.state)))
  }
  simulate(r, 1)
  assert.equal(p.state.mode, 'idle')
})
test('rack accessories are usable, proximity checked, no cross-player writes', () => {
  const r = new Room(),
    p = r.add(),
    q = r.add()
  r.command(p, { type: 'equip', hat: 2 })
  simulate(r, 0.4)
  assert.equal(p.state.hat, 0)
  for (const id of [...hats.keys(), 0]) {
    if (christmasHats.includes(id)) continue
    r.command(p, { type: 'equip', hat: id })
    simulate(r, 7)
    assert.equal(p.state.hat, id)
    assert.equal(q.state.hat, 0)
  }
})

test('a transfer reserves its destination before the previous exit ends', () => {
  const r = new Room()
  const a = r.add(),
    b = r.add()
  r.command(a, { type: 'soak', seat: 'spring3' })
  simulate(r, 4)
  r.command(a, { type: 'soak', seat: 'mist0' })
  r.command(b, { type: 'soak', seat: 'mist0' })
  assert.equal(r.reservations().mist0, a.state.id)
  assert.equal(b.reserve, undefined)
  simulate(r, 10)
  assert.equal(a.state.mode, 'soak')
  assert.equal(a.state.seat, 'mist0')
  assert.equal(r.reservations().spring3, undefined)
})

test('gift requires arrival, cancels on redirect, and cannot be equipped via rack', () => {
  const room = new Room()
  const p = room.add(10)
  for (const hat of christmasHats) room.command(p, { type: 'equip', hat })
  simulate(room, 12)
  assert.equal(p.state.hat, 10)
  room.command(p, { type: 'gift' })
  simulate(room, .5)
  assert.equal(p.state.mode, 'walk')
  assert.equal(p.state.hat, 10)
  room.command(p, { type: 'move', x: 0, z: 4 })
  simulate(room, 12)
  assert.equal(p.state.hat, 10)
  room.command(p, { type: 'gift' })
  simulate(room, 12, () => {
    if (distance(p.state, giftBox) > giftReach) assert.equal(p.state.hat, 10)
  })
  assert.ok(christmasHats.includes(p.state.hat))
})

test('gift from bath waits for exit and arrival, then never repeats at the box', () => {
  const room = new Room()
  const p = room.add(10)
  const other = room.add(2)
  room.command(p, { type: 'soak', seat: slots[0].id })
  simulate(room, 16)
  assert.equal(p.state.mode, 'soak')
  for (let i = 0; i < 10; i++) room.command(p, { type: 'gift' })
  assert.equal(p.state.hat, 10)
  simulate(room, 16, () => {
    if (distance(p.state, giftBox) > giftReach) assert.equal(p.state.hat, 10)
  })
  assert.equal(p.state.seat, null)
  assert.ok(distance(p.state, giftBox) <= giftReach)
  assert.ok(christmasHats.includes(p.state.hat))
  for (let i = 0; i < 100; i++) {
    const last = p.state.hat
    room.command(p, { type: 'gift' })
    assert.notEqual(p.state.hat, last)
    assert.ok(christmasHats.includes(p.state.hat))
  }
  assert.equal(other.state.hat, 2)
  room.command(p, { type: 'equip', hat: 10 })
  simulate(room, 16)
  assert.equal(p.state.hat, 10)
})
