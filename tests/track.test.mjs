import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ TRACKS }, { layout, load, parse, stringify, findReturn }, { Path }, { COLS, ROWS, LEVEL, HALF }] } = await modules(['track/Tracks', 'track/Layout', 'track/Path', 'track/Pieces'])
after(() => server.close())
const paths = TRACKS.map(t => new Path(load(t.layout)))

test('there are twelve tracks, four to a stage', () => {
  assert.equal(TRACKS.length, 12)
  assert.deepEqual(TRACKS.map(t => t.theme), ['street', 'rally', 'circuit'].flatMap(t => Array(4).fill(t)))
  assert.deepEqual([TRACKS[0].pace, TRACKS[11].pace], [0.9, 1])
})

for (const [i, { name, layout: text }] of TRACKS.entries()) test(`${name} is a valid loop`, () => {
  const plan = layout(parse(text)), path = paths[i]
  assert.deepEqual(plan.problems, []); assert.ok(plan.closed)
  const [ox, oz] = plan.offset
  assert.ok(plan.cells.every(({ x, z, lo }) => x + ox >= 0 && x + ox < COLS && z + oz >= 0 && z + oz < ROWS && lo >= 0))
  assert.equal(stringify(parse(stringify(parse(text)))), stringify(parse(text)))
  assert.ok(path.length > 200 && path.length < 700, `${path.length} m`)
  for (const route of path.routes) {
    // No gaps, jumps or kinks anywhere along the road.
    for (let s = 0, last = route.at(0); s < route.length; s += 0.5) {
      const f = route.at(s)
      assert.ok(Math.hypot(f.x - last.x, f.z - last.z) < 0.6 && Math.abs(f.y - last.y) < 0.35, `gap at ${s}`)
      assert.ok(Math.abs(Math.sin((f.heading - last.heading) / 2)) < 0.12, `kink at ${s}`)
      last = f
    }
  }
  const a = path.at(0, 0), b = path.at(0, path.length - 1e-6)
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.01)
  for (const fork of path.forks) {
    const lane = path.routes[fork.lane]
    for (const [at, s] of [[0, fork.from], [lane.length - 1e-6, fork.to]]) {
      const p = lane.at(at), q = path.at(0, s)
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 0.01, 'the fork rejoins')
    }
    for (let s = 0, last = fork.from; s <= lane.length; s += 1) { const m = path.mainS({ lane: fork.lane, s }); assert.ok(m >= last - 1e-9 && m <= fork.to + 1e-9); last = m }
  }
})

test('the features the plan asks for are there', () => {
  const plans = paths.map(p => p.layout), top = p => Math.max(...p.cells.map(c => c.hi))
  assert.ok(TRACKS[1].layout.includes('O'))
  assert.deepEqual(TRACKS.flatMap((t, i) => (t.layout.includes('W') ? i + 1 : [])), [6, 7])
  assert.ok(plans.every(p => p.pieces.flat().every(q => q.name !== 'W' || !q.level)), 'water only on the ground')
  assert.deepEqual([3, 6, 7, 8, 11].map(i => plans[i].branches.length), [1, 1, 1, 1, 2])
  assert.deepEqual([3, 7, 11].map(i => plans[i].crossings.length), [1, 1, 1])
  assert.deepEqual([2, 5, 10, 11].map(i => top(plans[i])), [1, 2, 2, 2])
})

test('bad tracks are refused, with the tile and the reason', () => {
  for (const [text, reason] of [['S', /./], ['S R1 S R1', /./], ['Q', /./], ['S D', /./], ['3S Y( S | R1 ) S', /./], ['999999999S', /Unknown/], ['99S 99S 99S', /too many/]]) assert.throws(() => load(text), e => reason.test(e.message) && e.message.length > 8, text)
  const { problems } = layout(parse('R1 R1 S R1 2S R1 S'))
  assert.ok(problems.length && problems.every(p => p.reason), 'a corner on top of another road is a problem')
})

test('the builder can find its own way home', () => {
  for (const text of ['3S R1 4S', 'S R2 U 2S', '2S L1 S R3']) {
    const start = parse(text), rest = findReturn(start)
    assert.ok(rest, text); assert.doesNotThrow(() => load(stringify([...start, ...rest])))
  }
})

test('a bridge has a road under it, and each keeps its own height', () => {
  const path = paths[2], up = path.layout.cells.filter(c => c.lo === 1 && path.layout.cells.some(d => d.x === c.x && d.z === c.z && d.hi === 0))
  assert.ok(up.length)
  const { x, z } = up[0], [ox, oz] = path.layout.offset, at = [(x + ox + 0.5) * 8, (z + oz + 0.5) * 8]
  assert.ok(path.ceiling(at[0], 0.5, at[1]) < LEVEL && path.ceiling(at[0], 0.5, at[1]) > 2.5)
  assert.equal(path.ceiling(at[0], LEVEL + 0.5, at[1]), Infinity)
  assert.ok(HALF > 3)
})
