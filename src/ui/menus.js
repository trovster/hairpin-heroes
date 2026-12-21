const $ = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const pages = $('#pages')
const choices = all('.choice')
const course = new CourseView($('#course'))
const routes = { RA: 'race', GA: 'garage', TB: 'builder' }
const titles = { race: 'Race', garage: 'Garage', builder: 'Track Builder' }
const themes = ['Street', 'Rally', 'Circuit']
const levels = ['Beginner', 'Expert', 'Pro Driver']
const colours = [
  ['Racing Red', '#fc281f'],
  ['Tangerine', '#ff8210'],
  ['Turbo Yellow', '#ffda15'],
  ['Lime Green', '#83e728'],
  ['Aqua', '#00d3dc'],
  ['Cobalt Blue', '#286aff'],
  ['Violet', '#9a63ff'],
  ['Hot Pink', '#ff4d94'],
]
// Each entry defines a preview, with the centre line in tile coordinates.
const circuits = [
  [
    'Corner Shop',
    9,
    6,
    [
      [4, 5],
      [8, 5],
      [8, 1],
      [1, 1],
      [1, 5],
    ],
  ],
  [
    'Roundabout',
    10,
    7,
    [
      [4, 6],
      [9, 6],
      [9, 2],
      [6, 2],
      [5, 1],
      [3, 1],
      [1, 3],
      [1, 6],
    ],
  ],
  [
    'Flyover',
    10,
    7,
    [
      [3, 6],
      [4, 6],
      [6, 1],
      [9, 1],
      [9, 6],
      [6, 6],
      [4, 1],
      [1, 1],
      [1, 6],
    ],
  ],
  [
    'Rush Hour',
    11,
    7,
    [
      [5, 6],
      [10, 6],
      [10, 1],
      [7, 1],
      [7, 4],
      [4, 4],
      [4, 1],
      [1, 1],
      [1, 6],
    ],
  ],
  [
    'Dusty Hollow',
    10,
    7,
    [
      [4, 6],
      [8, 6],
      [9, 4],
      [8, 1],
      [6, 1],
      [4.5, 4],
      [2, 1],
      [1, 2],
      [1, 5],
    ],
  ],
  [
    'Switchback Ridge',
    11,
    7,
    [
      [4, 6],
      [10, 6],
      [10, 1],
      [8, 1],
      [8, 4],
      [6, 4],
      [6, 1],
      [1, 1],
      [1, 3],
      [4, 3],
      [1, 6],
    ],
  ],
  [
    'Forest Fork',
    10,
    7,
    [
      [6, 6],
      [9, 6],
      [9, 1],
      [7, 1],
      [5, 4],
      [3, 1],
      [1, 1],
      [1, 6],
    ],
  ],
  [
    'Rally Knot',
    10,
    7,
    [
      [3, 6],
      [5, 6],
      [9, 2],
      [8, 1],
      [6, 1],
      [4, 4],
      [2, 2],
      [1, 3],
      [1, 6],
    ],
  ],
  [
    'Pit Straight',
    11,
    7,
    [
      [5, 6],
      [10, 6],
      [10, 3.5],
      [6, 3.5],
      [6, 1],
      [1, 1],
      [1, 6],
    ],
  ],
  [
    'Hairpin Alley',
    11,
    7,
    [
      [4, 6],
      [10, 6],
      [10, 1],
      [8, 1],
      [8, 4],
      [5, 4],
      [5, 1],
      [1, 1],
      [1, 6],
    ],
  ],
  [
    'The Corkscrew',
    11,
    7,
    [
      [3, 6],
      [5, 6],
      [6, 1],
      [10, 1],
      [10, 6],
      [8, 6],
      [4, 1],
      [1, 1],
      [1, 6],
    ],
  ],
  [
    'Grand Hairpin Prix',
    12,
    8,
    [
      [5, 7],
      [11, 7],
      [11, 1],
      [8, 1],
      [8, 5],
      [6, 5],
      [6, 1],
      [1, 1],
      [1, 3],
      [3, 3],
      [1, 7],
    ],
  ],
]

let view = '',
  track = 0,
  level = 0,
  theme = 0,
  drive = null,
  frameId = 0
let paint = 0
try {
  const saved = Number(localStorage.getItem('hh.concept.paint'))
  if (colours[saved]) paint = saved
} catch {}
let candidate = paint
const pressed = (el, active) => el.setAttribute('aria-pressed', String(active))
const mark = (b) => choices.forEach((c) => c.toggleAttribute('data-selected', b === c))
const mainButton = () => choices.find((b) => routes[b.dataset.id] === view)

for (const choice of choices) {
  choice.onfocus = () => mark(choice)
  choice.onpointerenter = () => mark(choice)
  choice.onclick = () => {
    location.hash = routes[choice.dataset.id]
  }
}
function home() {
  if (drive) {
    finishDrive()
    return
  }
  location.hash = 'menu'
}
$('.back').onclick = home

function renderPage() {
  const from = mainButton()
  cancelAnimationFrame(frameId)
  drive = null
  pages.classList.remove('is-driving')
  $('#drive').hidden = true
  view = location.hash.slice(1)
  if (!Object.hasOwn(titles, view)) view = ''
  $('.scene').hidden = !!view
  pages.hidden = !view
  pages.dataset.view = view
  document.title = (titles[view] || 'Main menu') + ' • Hairpin Heroes: Pocket Racing'
  for (const key of Object.keys(titles)) {
    $('#' + key).hidden = view !== key
    $('#' + key + 'Heading').hidden = view !== key
  }
  if (!view) {
    from?.focus({ preventScroll: true })
    return
  }
  if (view === 'race') selectStage(Math.floor(track / 4), track)
  if (view === 'garage') setPaint(paint)
  if (view === 'builder') refreshLayout()
  document.activeElement?.blur()
}
function tabBar(owner) {
  const strip = $('#' + owner + ' .themes')
  themes.forEach((name, i) => {
    const b = document.createElement('button')
    b.innerHTML = '<b>' + name + '</b>'
    b.onclick = () => {
      if (owner === 'race') selectStage(i)
      else {
        theme = i
        refreshLayout()
      }
    }
    strip.append(b)
  })
}
tabBar('race')
tabBar('builder')

function selectStage(i, chosen = 4 * i) {
  all('#race .themes button').forEach((b, j) => pressed(b, j === i))
  $('#tracks').replaceChildren()
  circuits.slice(i * 4, i * 4 + 4).forEach(([name], j) => {
    const b = document.createElement('button'),
      index = i * 4 + j
    b.className = 'tile' + (name.length > 13 ? ' long' : '')
    b.innerHTML =
      '<span class="number">' + String(index + 1).padStart(2, '0') + '</span><b>' + name + '</b>'
    b.append($('#race .stats svg').cloneNode(true))
    b.onclick = () => selectCourse(index)
    $('#tracks').append(b)
  })
  selectCourse(chosen)
}
function selectCourse(index) {
  track = index
  const [name, columns, rows, points] = circuits[track]
  all('#tracks button').forEach((b, i) => pressed(b, i === track % 4))
  $('#course').setAttribute('aria-label', name + ' circuit')
  course.set({ points, columns, rows, theme: Math.floor(index / 4) })
  course.paint(0, colours[paint][1])
  difficulty()
}
function difficulty() {
  $('#level').textContent = levels[level]
  $('#laps').textContent = level + 2 + ' laps'
}
for (const b of all('.mode button'))
  b.onclick = () => {
    level = (level + Number(b.dataset.dir) + 3) % 3
    difficulty()
  }

// Only the warm, saturated pigment contributes to this in-browser paint layer.
function setPaint(i) {
  candidate = i
  all('.swatch').forEach((b, j) => pressed(b, j === i))
  $('#colour').textContent = colours[i][0]
  const rgb = colours[i][1]
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255)
  const delta = [rgb[0] - 1, rgb[1] - 0.04, rgb[2] - 0.04]
  for (const sign of [1, -1]) {
    const rows = delta.map((d) => [Math.max(0, d * sign), 0, 0, 0, 0])
    $(sign > 0 ? '#added' : '#removed').setAttribute('values', rows.flat().join(' ') + ' 0 0 0 1 0')
  }
  $('#vehicle').style.filter = i ? 'url(#paint)' : 'none'
}
colours.forEach(([name, hex], i) => {
  const b = document.createElement('button')
  b.className = 'swatch'
  b.setAttribute('aria-label', name)
  b.style.setProperty('--colour', hex)
  b.append($('#apply svg').cloneNode(true))
  b.onclick = () => setPaint(i)
  $('#paints').append(b)
})
$('#apply').onclick = () => {
  paint = candidate
  try {
    localStorage.setItem('hh.concept.paint', String(paint))
  } catch {}
  home()
}

// Editor turns are relative to the current heading. The yellow arrow marks the open end.
const pieces = [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, -1, 0, 0, 1, 0, 0]
const future = []
const vectors = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
// The shortest return path may enter the chequered line only from its left.
let returnPath = []
function findReturn(points, heading, columns, rows) {
  const used = new Set(points.map((p) => p.join(',')))
  const queue = [{ at: points.at(-1), heading, turns: [] }]
  for (const state of queue) {
    for (const turn of [0, -1, 1]) {
      const dir = (state.heading + turn + 4) % 4
      const next = state.at.map((p, i) => p + vectors[dir][i])
      const [x, y] = next
      const turns = [...state.turns, turn]
      if (x === points[0][0] && y === points[0][1] && dir === 0) return turns
      const key = next.join(',')
      if (x < 0 || x >= columns || y < 0 || y >= rows || used.has(key)) continue
      used.add(key)
      queue.push({ at: next, heading: dir, turns })
    }
  }
  return []
}
function refreshLayout() {
  const columns = 12,
    rows = 8
  let x = 3.5,
    y = 4.5,
    h = 0
  const points = [
    [2.5, 4.5],
    [x, y],
  ]
  const next = (t) => {
    const dir = (h + t + 4) % 4
    const [a, b] = vectors[dir]
    return [x + a, y + b, dir]
  }
  for (const t of pieces) {
    const p = next(t)
    x = p[0]
    y = p[1]
    h = p[2]
    points.push([x, y])
  }
  const end = (a, b, c) => a === 2.5 && b === 4.5 && c === 0
  const closed = end(x, y, h)
  const legal = (t) => {
    const [a, b, c] = next(t)
    if (closed || a < 0 || b < 0 || a >= columns || b >= rows) return false
    return end(a, b, c) || !points.some(([u, v]) => u === a && v === b)
  }
  all('#builder .themes button').forEach((b, i) => pressed(b, i === theme))
  all('.pieces button').forEach((b) => (b.disabled = !legal(Number(b.dataset.turn))))
  $('#undo').disabled = $('#reset').disabled = !pieces.length
  $('#redo').disabled = !future.length
  returnPath = closed ? [] : findReturn(points, h, columns, rows)
  const stuck = !closed && !returnPath.length
  $('#count').textContent = pieces.length + 1 + (pieces.length ? ' pieces' : ' piece')
  $('#status').textContent = closed ? 'Complete' : stuck ? 'Undo a piece' : 'Open track'
  $('#test').disabled = stuck
  $('#test').classList.toggle('open', !closed)
  $('#test').setAttribute('aria-label', closed ? 'Test drive' : 'Close track')
  $('#test').title = closed
    ? 'Preview your circuit'
    : stuck
      ? 'Undo a piece to make room'
      : 'Add the shortest route to the finish line'
  if (closed) points.pop()
  $('#course').setAttribute(
    'aria-label',
    'Custom track, ' + $('#count').textContent + ', ' + $('#status').textContent,
  )
  course.set({ points, columns, rows, theme, editing: true, closed })
  course.paint()
}
for (const b of all('.pieces button'))
  b.onclick = () => {
    pieces.push(Number(b.dataset.turn))
    future.length = 0
    refreshLayout()
  }
$('#undo').onclick = () => {
  future.push(pieces.pop())
  refreshLayout()
}
$('#redo').onclick = () => {
  pieces.push(future.pop())
  refreshLayout()
}
$('#reset').onclick = () => {
  future.push(...pieces.reverse())
  pieces.length = 0
  refreshLayout()
}

function startDrive() {
  const testing = view === 'builder'
  const laps = testing ? 1 : level + 2
  drive = { laps, started: performance.now(), ms: testing ? 7000 : 8000 - 1000 * level }
  pages.classList.add('is-driving')
  $('#' + view).hidden = true
  $('#drive').hidden = false
  $('#driving').textContent = testing ? 'Test drive' : circuits[track][0]
  $('#returnLabel').textContent = testing ? 'Edit track' : 'Tracks'
  $('#stop').focus({ preventScroll: true })
  function tick(now) {
    if (!drive) return
    const fraction = Math.max(0, Math.min(laps, (now - drive.started) / drive.ms))
    $('#progress').textContent =
      fraction >= laps ? 'Finish!' : 'Lap ' + (Math.floor(fraction) + 1) + ' / ' + laps
    course.paint(fraction, colours[paint][1], true)
    if (fraction < laps) frameId = requestAnimationFrame(tick)
  }
  tick(performance.now())
}
function finishDrive() {
  cancelAnimationFrame(frameId)
  drive = null
  pages.classList.remove('is-driving')
  $('#drive').hidden = true
  $('#' + view).hidden = false
  course.paint(0, colours[paint][1])
  $(view === 'builder' ? '#test' : '#start').focus({ preventScroll: true })
}
$('#start').onclick = startDrive
$('#test').onclick = () => {
  if (!returnPath.length) {
    startDrive()
    return
  }
  pieces.push(...returnPath)
  future.length = 0
  refreshLayout()
}
$('#stop').onclick = finishDrive

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape' && view) {
    home()
    return
  }
  if (view === 'builder' && !drive) {
    const quick = {
      z: '#undo',
      y: '#redo',
      a: '[data-turn="-1"]',
      w: '[data-turn="0"]',
      d: '[data-turn="1"]',
    }
    const action = quick[e.key.toLowerCase()]
    if (action) {
      $(action).click()
      return
    }
  }
  const selected = view ? document.activeElement : $('[data-selected]')
  if (!view && ['Enter', ' '].includes(e.key)) {
    e.preventDefault()
    if (!e.repeat) selected.click()
    return
  }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
  e.preventDefault()
  const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
  const buttons = view ? all('#pages button:not([disabled])').filter((b) => b.offsetWidth) : choices
  let i = buttons.indexOf(selected)
  if (i < 0) i = step > 0 ? (view ? 0 : -1) : 0
  buttons[(i + step + buttons.length) % buttons.length].focus({ preventScroll: true })
})
window.addEventListener('hashchange', renderPage)
renderPage()
