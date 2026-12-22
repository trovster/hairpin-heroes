import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

/** Rivals-only races on one stage's tracks, in every mode. One file per stage, so that they run side by side. */
export async function stage(theme) {
  const { server, result: [{ TRACKS }, { load }, { Path }, { Race, MODES }] } = await modules(['track/Tracks', 'track/Layout', 'track/Path', 'game/Race'])
  after(() => server.close())
  for (const track of TRACKS.filter(t => t.theme === theme)) test(`rivals finish ${track.name} in every mode`, () => {
    const path = new Path(load(track.layout)), times = Object.keys(MODES).map(mode => {
      const race = new Race(path, theme, { mode, pace: track.pace, auto: true, seed: 3 }), limit = path.length * race.laps / 9
      while (race.racers.some(r => !r.finish) && race.time < limit) race.step(1 / 120)
      assert.ok(race.racers.every(r => r.finish && r.laps.length === race.laps), `${mode}: ${race.racers.filter(r => !r.finish).length} cars still out after ${limit.toFixed()} s`)
      const order = race.order.map(r => r.finish)
      assert.deepEqual(order, [...order].sort((a, b) => a - b))
      return Math.min(...order) / race.laps
    })
    assert.ok(times[0] > times[1] && times[1] > times[2], 'harder modes are faster: ' + times)
  })
}
