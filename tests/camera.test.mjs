import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Box3, Euler, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ TRACKS }, { load }, { Path, DECK }, { Race }, { Cameras }, { HALF, LEVEL, PIECES }] } = await modules(['track/Tracks', 'track/Layout', 'track/Path', 'game/Race', 'game/Cameras', 'track/Pieces'])
after(() => server.close())
const DT = 1 / 60, degrees = 180 / Math.PI

/** Is this point inside a deck or a ramp? */
function buried(path, { x, y, z }) {
  return path.routes.some(route => {
    for (let s = 0; s < route.length; s += 0.5) {
      const f = route.at(s), dx = x - f.x, dz = z - f.z, wide = dx * Math.cos(f.heading) + dz * Math.sin(f.heading), along = dx * Math.sin(f.heading) - dz * Math.cos(f.heading)
      if (Math.abs(along) > 0.3 || Math.abs(wide) > HALF + 0.5) continue
      const lowest = Math.min(f.piece.level, f.piece.level + PIECES[f.piece.name].rise)
      if (y < f.y + 0.4 && y > (lowest > 0 ? f.y - DECK - 0.1 : -1)) return true
    }
    return false
  })
}

for (const track of TRACKS.filter(t => /[UD]/.test(t.layout))) for (const [shape, aspect] of [['wide', 16 / 9], ['tall', 9 / 16]]) test(`the chase camera is smooth and in the open all round ${track.name} (${shape})`, () => {
  const path = new Path(load(track.layout)), race = new Race(path, track.theme, { mode: 'pro', pace: track.pace, auto: true, rivals: 0, laps: 2, seed: 3 }), cameras = new Cameras()
  const model = { root: { position: new Vector3(), rotation: new Euler(0, 0, 0, 'YXZ') } }, look = new Vector3(), { car } = race.player, last = []
  cameras.resize(aspect, 1); race.countdown = 0
  while (!race.player.finish && race.time < 200) {
    race.step(DT / 2); race.step(DT / 2)
    model.root.position.set(car.x, car.y, car.z); model.root.rotation.y = -car.heading
    cameras.update(DT, car, model, path, new Box3(), [])
    const { camera } = cameras, where = `at ${car.s.toFixed()} m on route ${car.lane}`, { y } = camera.position, tilt = Math.asin(camera.getWorldDirection(look).y) * degrees
    assert.ok(!buried(path, camera.position), `inside the road ${where}`)
    last.push([y - car.y, tilt])
    if (last.length < 3) continue
    const [a, b, c] = last.slice(-3)
    assert.ok(Math.abs(c[0] - b[0]) < 0.3, `height jumped ${(c[0] - b[0]).toFixed(2)} m ${where}`)
    assert.ok(Math.abs(c[1] - 2 * b[1] + a[1]) < 1, `tilt kicked ${(c[1] - 2 * b[1] + a[1]).toFixed(1)} degrees ${where}`)
  }
})
