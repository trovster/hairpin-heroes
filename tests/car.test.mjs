import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ TRACKS }, { load }, { Path }, { Car, CAR }, { HALF, LEVEL }, { Race, RACERS, gridSlot }, { tiltSteer }] } = await modules(['track/Tracks', 'track/Layout', 'track/Path', 'game/Car', 'track/Pieces', 'game/Race', 'game/Input'])
after(() => server.close())
const DT = 1 / 120, path = i => new Path(load(TRACKS[i].layout)), go = (car, seconds, controls, each) => { for (let t = 0; t < seconds; t += DT) { car.step(DT, { steer: 0, throttle: 0, brake: 0, handbrake: 0, ...controls }); each?.(car) } }
const inside = car => assert.ok(Math.abs(car.d) <= HALF, `${car.d} m from the middle`)

test('full throttle on a straight gets close to top speed, inside the walls', () => {
  const car = new Car(path(8), 'circuit'), straight = path(8).routes[0].runs.reduce((a, b) => a) && 0
  car.reset(0, straight, 0)
  let top = 0
  // Hold the car on a straight by putting it back at the start of one each time it runs out.
  for (let i = 0; i < 6; i++) { const v = car.v; car.reset(0, 0, 0); car.v = v; go(car, 0.5, { throttle: 1 }, c => { inside(c); top = Math.max(top, c.speed) }) }
  assert.ok(top > CAR.top * 0.85 && top <= CAR.top + 0.5, `${top} m/s`)
})
test('a tight corner taken too fast slides, marks the road and hits the wall', () => {
  const car = new Car(path(0), 'street')
  car.reset(0, 24, 0); car.v = 27
  let slide = 0, hit = 0
  go(car, 1.6, { throttle: 1, steer: 1 }, c => { inside(c); slide = Math.max(slide, c.slide); hit = Math.max(hit, c.hit) })
  assert.ok(slide > 0.3, `slide ${slide}`); assert.ok(hit > 0 && car.speed < 27)
})
test('the handbrake swings the car round further than steering alone', () => {
  const swing = handbrake => { const car = new Car(path(0), 'street'); car.reset(0, 2, 0); car.v = 15; let most = 0; go(car, 0.6, { steer: 1, handbrake }, c => { inside(c); most = Math.max(most, Math.abs(c.phi)) }); return most }
  assert.ok(swing(1) > swing(0) * 1.1, `${swing(1)} and ${swing(0)}`)
})
test('one car goes under the bridge while another goes over it', () => {
  const p = path(2), deck = p.layout.cells.find(c => c.lo === 1 && p.layout.cells.some(d => d.x === c.x && d.z === c.z && d.hi === 0)), [ox, oz] = p.layout.offset
  const x = (deck.x + ox + 0.5) * 8, z = (deck.z + oz + 0.5) * 8, seen = []
  for (let s = 0; s < p.length; s += 0.25) { const f = p.at(0, s); if (Math.hypot(f.x - x, f.z - z) < 0.2 && !seen.some(o => Math.abs(o.y - f.y) < 1)) seen.push({ s, y: f.y }) }
  assert.deepEqual(seen.map(f => Math.round(f.y)).sort(), [0, LEVEL])
  for (const { s, y } of seen) { const car = new Car(p, 'street'); car.reset(0, s - 1, 0); car.v = 4; go(car, 0.5, {}, c => assert.ok(Math.abs(c.y - y) < 0.6, `${c.y} not ${y}`)) }
})
test('a bump throws the car up a little, and water slows it down a little', () => {
  const p = path(6), piece = name => p.routes[0].runs.findLast(r => r.piece.name === name).s, run = (name, each) => { const car = new Car(p, 'rally'); car.reset(0, piece(name), 0); car.v = 19; go(car, 0.8, { throttle: 1 }, each); return car }
  let high = 0
  const bumped = run('B', c => { high = Math.max(high, c.y - p.at(0, c.s).y) })
  assert.ok(high > 0.2 && high < 1, `${high} m off the road`); assert.ok(!bumped.airborne && bumped.landed > 1.5)
  let wet = 0
  const slowed = run('W', c => { wet += c.wet })
  assert.ok(wet > 20 && slowed.splashed > 15 && !slowed.wet)
  assert.ok(slowed.v < bumped.v - 2 && slowed.v > 15, `${slowed.v} m/s after water, ${bumped.v} without`)
})
test('at a fork the side of the road picks the route', () => {
  const p = path(3), [fork] = p.forks
  for (const [d, lane] of [[-1.5, 0], [1.5, fork.lane]]) {
    const car = new Car(p, 'street'); car.reset(0, fork.from - 2, d); car.v = 12
    const before = [car.x, car.z]; go(car, 0.4, {})
    assert.equal(car.lane, lane); assert.ok(Math.hypot(car.x - before[0], car.z - before[1]) < 6, 'no jump')
  }
})
test('the six grid slots are clear of each other and of the line', () => {
  const slots = Array.from({ length: RACERS }, (_, i) => gridSlot(i))
  slots.forEach((a, i) => { assert.ok(a.s >= 0 && a.s + CAR.halfLength < 13.6); slots.slice(i + 1).forEach(b => assert.ok(Math.abs(a.s - b.s) > 2 * CAR.halfLength || Math.abs(a.d - b.d) > 2 * CAR.halfWidth, 'overlap')) })
})
test('distance never jumps, whichever way each car goes at a fork', () => {
  const race = new Race(path(11), 'circuit', { mode: 'pro', auto: true, laps: 1, seed: 5 }), lanes = new Set()
  let last = race.racers.map(r => r.distance)
  while (race.racers.some(r => !r.finish) && race.time < 90) {
    race.step(DT)
    race.racers.forEach((r, i) => { lanes.add(r.car.lane); assert.ok(Math.abs(r.distance - last[i]) < 1.2, `${r.distance - last[i]} m in one step`); last[i] = r.distance })
    assert.equal(new Set(race.order).size, RACERS)
  }
  assert.ok(lanes.size >= 2, 'both routes were used')
})
test('tilt steering is level when held level, and follows the hands', () => {
  assert.equal(Math.abs(tiltSteer(0, -45, 90)), 0)
  assert.ok(tiltSteer(20, -45, 90) * tiltSteer(-20, -45, 90) < 0)
})
