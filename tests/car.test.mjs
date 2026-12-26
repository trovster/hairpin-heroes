import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ TRACKS }, { load }, { Path }, { Car, CAR }, { HALF, LEVEL }, { Race, RACERS, MODES, gridSlot }, { tiltSteer }] } = await modules(['track/Tracks', 'track/Layout', 'track/Path', 'game/Car', 'track/Pieces', 'game/Race', 'game/Input'])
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
test('nothing but the driver turns the car, in any mode', () => {
  for (const { assist } of Object.values(MODES)) {
    // Into the first bend with the wheel straight: the car keeps its heading until it meets the barrier.
    const car = new Car(path(0), 'street'); car.assist = assist; car.reset(0, 38, 0); car.v = 14
    const { heading } = car
    let turned = 0
    go(car, 0.8, {}, c => { if (!c.hit) turned = Math.max(turned, Math.abs(c.heading - heading)) })
    assert.ok(car.hit > 0 && turned < 0.03, `turned ${turned} rad`)
  }
})
test('the brake help slows a beginner down for a bend, and nobody else', () => {
  const [beginner, expert] = ['beginner', 'expert'].map(mode => { const car = new Car(path(0), 'street'); car.assist = MODES[mode].assist; car.reset(0, 22, 0); car.v = 26; while (car.s < 39) car.step(DT, { steer: 0, throttle: 1, brake: 0, handbrake: 0 }); return car.v })
  assert.ok(beginner < 20 && expert > 25, `${beginner} and ${expert} m/s`)
})
test('leaning on the barriers without steering loses to every rival', () => {
  for (const mode of Object.keys(MODES)) {
    const race = new Race(path(0), 'street', { mode, pace: TRACKS[0].pace, seed: 3 })
    while (race.racers.slice(1).some(r => !r.finish) && race.time < 240) race.step(DT, { steer: 0, throttle: 1, brake: 0, handbrake: 0 })
    assert.equal(race.position, RACERS, mode)
  }
})
test('a car nose first against a barrier can drive away', () => {
  for (const side of [-1, 1]) {
    const car = new Car(path(0), 'street'); car.reset(0, 50, side * 2.4); car.phi = car.psi = side * 0.8
    go(car, 2.5, { throttle: 1, steer: 0 }, c => { inside(c); if (c.phi * side > -0.1) c.step(DT, { steer: -side, throttle: 1, brake: 0, handbrake: 0 }) })
    assert.ok(car.v > 10, `${car.v} m/s`)
  }
})
test('at a fork the steering picks the route, from either side of the road', () => {
  for (const i of [3, 6, 7, 8, 11]) for (const fork of path(i).forks) for (const d of [-1.5, 1.5]) for (const right of [false, true]) {
    const p = path(i), car = new Car(p, 'street'), lane = right ? fork.lane : 0
    car.reset(0, fork.from - 3, d); car.v = 8
    // Aim along the middle of the road that is wanted, whichever one the car is on.
    for (let gone = 0; gone < 18; gone += car.v * DT) {
      const on = Math.max(0, gone - 3) + 4, f = p.at(lane, right ? on : fork.from + on), off = Math.atan2(f.x - car.x, car.z - f.z) - car.heading, { x, z, heading } = car
      car.step(DT, { steer: Math.max(-1, Math.min(1, 4 * Math.atan2(Math.sin(off), Math.cos(off)))), throttle: car.v < 8 ? 0.6 : 0, brake: 0, handbrake: 0 })
      assert.ok(Math.hypot(car.x - x, car.z - z) < 0.15 && Math.abs(Math.sin((car.heading - heading) / 2)) < 0.03, 'no jump')
    }
    assert.equal(car.lane, lane, `${TRACKS[i].name} from ${d} to the ${right ? 'right' : 'left'}`); assert.equal(car.hit, 0, 'no barrier in the way')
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
