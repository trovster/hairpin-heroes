import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { after, beforeEach, test } from 'node:test'
import { modules } from './harness.mjs'

const store = new Map()
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
const { server, result: [{ Profile, SLOTS, MODE_KEYS }, { RACING, CITY }] } = await modules(['game/Storage', 'track/Kit'])
after(() => server.close())
beforeEach(() => store.clear())
const open = (p, mode = 'beginner') => Array.from({ length: 12 }, (_, i) => p.open(i, mode)).filter(Boolean).length

test('a fresh profile has only the first track open', () => { for (const mode of MODE_KEYS) assert.equal(open(new Profile(), mode), 1) })
test('a win opens the next track in the same mode and easier ones, and is still there after a reload', () => {
  const p = new Profile()
  assert.equal(p.finish(0, 'beginner', 2, 20), false); assert.equal(open(p), 1)
  assert.equal(p.finish(0, 'expert', 1, 18), true); assert.equal(p.finish(0, 'beginner', 1, 19), false)
  assert.deepEqual(MODE_KEYS.map(mode => open(p, mode)), [2, 2, 1])
  p.finish(0, 'expert', 4, 16)
  const again = new Profile()
  assert.equal(open(again), 2); assert.deepEqual(again.best(0, 'expert'), { place: 1, lap: 16 })
  assert.equal(again.finish(0, 'pro', 1, 17), true); assert.equal(open(again, 'pro'), 2)
})
test('winning track 4 opens Rally, winning track 8 opens Circuit, winning the last opens nothing', () => {
  const p = new Profile()
  for (let i = 0; i < 12; i++) { assert.ok(p.open(i, 'beginner') && !p.open(i + 1, 'beginner')); assert.equal(p.finish(i, 'beginner', 1, 30), i < 11) }
})
test('a mode is complete once every track is won in it or a harder one', () => {
  const p = new Profile(), done = () => MODE_KEYS.map(mode => p.complete(mode))
  for (let i = 0; i < 11; i++) p.finish(i, 'beginner', 1, 30)
  p.finish(11, 'beginner', 2, 30); assert.deepEqual(done(), [false, false, false])
  p.finish(11, 'expert', 1, 30); assert.deepEqual(done(), [true, false, false])
  assert.ok(new Profile().complete('beginner'))
})
test('unlocking opens every track in every mode, and is not saved', () => {
  const p = new Profile()
  p.unlocked = true
  assert.deepEqual(MODE_KEYS.map(mode => open(p, mode)), [12, 12, 12]); assert.ok(!p.open(12, 'pro'))
  p.finish(4, 'pro', 3, 30)
  assert.equal(open(new Profile()), 1)
})
test('unreadable or wrong saved data starts a fresh profile', () => {
  for (const bad of ['{', 'null', '7', '[]', '"x"', '{"bests":[1],"colour":"red","tracks":{}}', '{"bests":{"0:beginner":{"place":0,"lap":-1},"x":1},"colour":99,"mode":"god","tracks":[{"name":1},null]}']) {
    store.set('hh:profile', bad)
    const p = new Profile()
    assert.deepEqual([open(p), p.colour, p.mode, p.tracks.length], [1, 0, 'beginner', 0], bad)
  }
  store.set('hh:ghost:x', '{"lap":1,"path":[1,2,"3"]}'); assert.equal(new Profile().ghost('x'), null)
})
test('six built tracks are kept', () => {
  const p = new Profile()
  p.tracks = Array.from({ length: SLOTS + 2 }, (_, i) => ({ name: 'T' + i, theme: 'rally', layout: 'S' })); p.save()
  assert.equal(new Profile().tracks.length, SLOTS)
})
test('every kit model is there and parses', () => {
  for (const file of [...RACING.map(n => 'racing/' + n), ...CITY.map(n => 'city/' + n)]) {
    const data = readFileSync(`public/assets/models/${file}.glb`), size = data.readUInt32LE(12)
    assert.equal(data.toString('ascii', 0, 4), 'glTF'); assert.equal(data.readUInt32LE(8), data.length)
    const json = JSON.parse(data.toString('utf8', 20, 20 + size))
    assert.ok(json.meshes.length, file)
    for (const { uri } of json.images ?? []) if (uri) assert.ok(existsSync(`public/assets/models/${file.split('/')[0]}/${decodeURIComponent(uri)}`), uri)
  }
})
