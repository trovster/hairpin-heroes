// Orthographic miniature used for course selection, construction and the lap preview.
class CourseView {
  constructor(canvas) {
    this.canvas = canvas
    this.staticLayer = document.createElement('canvas')
    this.ctx = this.staticLayer.getContext('2d')
    this.g = canvas.getContext('2d')
  }

  set({ points, columns, rows, theme, editing = false, closed = true }) {
    this.theme = theme
    this.editing = editing
    this.closed = closed
    this.columns = columns
    this.rows = rows
    this.points = points
    this.randomSeed = 101 + columns * 31 + rows
    // Camera looks down on a model with a horizontal, square-tiled working surface.
    const angle = editing ? 0.24 : 0.365
    const a = Math.cos(angle),
      b = Math.sin(angle)
    const tilt = editing ? 0.77 : 0.69
    this.width = columns * a + rows * b + 0.45
    this.height = (columns * b + rows * a) * tilt + 1.55
    this.projection = [a, -b * tilt, b, a * tilt, 0.22, columns * b * tilt + 0.86]
    this.scale = Math.min(165, 2048 / this.width)
    for (const c of [this.canvas, this.staticLayer]) {
      c.width = Math.ceil(this.width * this.scale)
      c.height = Math.ceil(this.height * this.scale)
    }
    this.generateRoute()
    this.drawModel()
  }

  rand() {
    this.randomSeed = (this.randomSeed * 16807) % 2147483647
    return this.randomSeed / 2147483647
  }

  world(z = 0) {
    const [a, b, c, d, e, f] = this.projection
    this.ctx.setTransform(...[a, b, c, d, e, f - z * 0.81].map((v) => v * this.scale))
  }

  point(x, y, z = 0) {
    const [a, b, c, d, e, f] = this.projection
    return [a * x + c * y + e, b * x + d * y + f - z * 0.81]
  }

  flat() {
    this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0)
  }

  poly(points, fill, stroke = null, width = 0.01) {
    const c = this.ctx
    c.beginPath()
    for (const p of points) c.lineTo(...this.point(...p))
    c.closePath()
    c.fillStyle = fill
    c.fill()
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke()
    }
  }

  // Sample the same rounded path for the tarmac and distance-based car motion.
  generateRoute() {
    const pts = this.points,
      total = pts.length,
      loop = this.closed
    const samples = []
    const line = (x, y) => {
      const last = samples.at(-1)
      const length = last ? Math.hypot(x - last.x, y - last.y) : 0
      if (!last || length > 0.0001) samples.push({ x, y, s: (last?.s || 0) + length })
    }
    for (let i = 0; i < total; i++) {
      const cur = pts[i],
        prev = pts[(i + total - 1) % total],
        next = pts[(i + 1) % total]
      const tangent = (p) => {
        const dx = p[0] - cur[0],
          dy = p[1] - cur[1],
          l = Math.hypot(dx, dy)
        const k = Math.min(0.5, (this.editing ? 0.48 : 1.12) / l)
        return [cur[0] + dx * k, cur[1] + dy * k]
      }
      if (!loop && (i === 0 || i === total - 1)) {
        line(...cur)
        continue
      }
      const r = tangent(prev),
        q = tangent(next)
      for (let k = 0; k <= 20; k++) {
        const t = k / 20,
          u = 1 - t
        line(...cur.map((v, j) => r[j] * u * u + 2 * u * t * v + t * t * q[j]))
      }
    }
    if (loop) line(samples[0].x, samples[0].y)
    this.path = new Path2D()
    this.steps = []
    let last
    for (const p of samples) {
      this.path.lineTo(p.x, p.y)
      if (last) {
        const count = Math.max(1, Math.ceil((p.s - last.s) * 12))
        const angle = Math.atan2(p.y - last.y, p.x - last.x)
        for (let i = 0; i < count; i++) {
          const t = i / count
          this.steps.push({
            x: last.x + (p.x - last.x) * t,
            y: last.y + (p.y - last.y) * t,
            s: last.s + (p.s - last.s) * t,
            angle,
          })
        }
      }
      last = p
    }
    this.distance = last.s
    if (loop) this.path.closePath()
  }
  at(fraction) {
    const s = (((fraction % 1) + 1) % 1) * this.distance
    let lo = 0,
      hi = this.steps.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (this.steps[mid].s > s) hi = mid
      else lo = mid
    }
    const p = this.steps[lo]
    return [p.x + Math.cos(p.angle) * (s - p.s), p.y + Math.sin(p.angle) * (s - p.s), p.angle]
  }

  drawModel() {
    const c = this.ctx,
      w = this.columns,
      h = this.rows
    const rally = this.theme === 1,
      street = this.theme === 0
    const grass = rally ? ['#ffce75', '#ee9241'] : street ? ['#bce944', '#74c835'] : ['#86e785', '#42bd7d']
    this.world()
    c.lineJoin = 'round'
    const floor = new Path2D()
    floor.roundRect(0, 0, w, h, 0.52)
    // Moulded plinth, two-tone lower lip and sunlit top.
    for (let i = 50; i >= 0; i--) {
      this.world(-i / 100)
      c.fillStyle =
        i > 44
          ? '#091b45'
          : i > 39
            ? '#17356a'
            : i > 34
              ? '#2271bb'
              : i > 18
                ? '#092857'
                : i > 12
                  ? '#fff7d3'
                  : rally
                    ? '#bb633a'
                    : '#54972d'
      c.fill(floor)
    }
    this.world()
    const wash = c.createLinearGradient(0, h * 0.35, w, h * 0.7)
    wash.addColorStop(0, grass[0])
    wash.addColorStop(1, grass[1])
    c.fillStyle = wash
    c.fill(floor)
    c.save()
    c.clip(floor)
    for (let i = 0; i < w; i++)
      for (let j = 0; j < h; j++) {
        c.fillStyle = (i + j) % 2 ? '#ffe97016' : '#12312105'
        c.fillRect(i, j, 1, 1)
        if (this.editing) {
          c.strokeStyle = '#255f473a'
          c.lineWidth = 0.016
          c.strokeRect(i, j, 1, 1)
          c.fillStyle = '#ffffffaa'
          c.fillRect(i - 0.028, j - 0.028, 0.056, 0.056)
        }
      }
    c.restore()
    c.strokeStyle = '#f6ffb077'
    c.lineWidth = 0.045
    c.stroke(floor)
    const road = this.editing ? 0.76 : 1.04
    c.lineCap = 'butt'
    const stripe = (width, colour, dash = []) => {
      c.strokeStyle = colour
      c.setLineDash(dash)
      c.lineWidth = width
      c.stroke(this.path)
      c.setLineDash([])
    }
    this.world(-0.065)
    stripe(road + 0.21, '#25362e52')
    this.world()
    stripe(road + 0.19, street ? '#acb5b7' : rally ? '#ffdf8a' : '#42a88f')
    stripe(road + 0.115, '#fff7da')
    stripe(road + 0.115, '#fb4130', [0.205, 0.21])
    stripe(road - 0.058, '#f8f6e8')
    stripe(road - 0.105, rally ? '#b86136' : '#474e60')
    stripe(road - 0.176, rally ? '#cd7442' : '#555e6e')
    if (!rally) stripe(0.022, '#fff6daab', [0.21, 0.18])
    if (this.editing) {
      for (const [x, y] of this.points) {
        c.fillStyle = '#ffffff52'
        c.beginPath()
        c.arc(x, y, 0.045, 0, 2 * Math.PI)
        c.fill()
      }
    }
    const [sx, sy, dir] = this.at(0)
    this.world()
    c.save()
    c.translate(sx, sy)
    c.rotate(dir)
    const sq = (road - 0.045) / 10
    for (let i = 0; i < 3; i++)
      for (let j = -5; j < 5; j++) {
        c.fillStyle = (i + j) % 2 ? '#fefbf0' : '#111e34'
        c.fillRect((i - 1) * sq, sq * j, sq + 0.004, sq + 0.004)
      }
    c.restore()
    this.props = []
    this.decorate()
    this.finishLine = [sx, sy, dir]
    this.props.sort((a, b) => this.point(a.x, a.y)[1] - this.point(b.x, b.y)[1])
    this.flat()
    for (const prop of this.props) prop.draw()
    if (this.editing && !this.closed) {
      const [x, y] = this.points.at(-1),
        [px, py] = this.points.at(-2)
      this.world()
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(y - py, x - px))
      c.fillStyle = '#06173a'
      c.beginPath()
      c.arc(0, 0, 0.36, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#ffda15'
      c.beginPath()
      c.arc(0, 0, 0.3, 0, Math.PI * 2)
      c.fill()
      c.beginPath()
      c.moveTo(-0.15, -0.16)
      c.lineTo(0.18, 0)
      c.lineTo(-0.15, 0.16)
      c.lineTo(-0.085, 0)
      c.closePath()
      c.fillStyle = '#091737'
      c.fill()
      c.restore()
    }
  }

  box(x, y, z, w, d, h, paints) {
    const [top, side, front] = paints
    const x0 = x - w / 2,
      x1 = x + w / 2,
      y0 = y - d / 2,
      y1 = y + d / 2
    const layer = (t) => [
      [x0, y0, t],
      [x1, y0, t],
      [x1, y1, t],
      [x0, y1, t],
    ]
    const a = layer(z),
      b = layer(z + h)
    this.poly([a[0], a[3], b[3], b[0]], side, side, 0.006)
    this.poly([a[3], a[2], b[2], b[3]], front, front, 0.006)
    this.poly(b, top, top, 0.005)
  }

  shadow(x, y, r, t) {
    const c = this.ctx
    this.world()
    c.beginPath()
    c.ellipse(x + t * 0.21, y + t * 0.05, r + t * 0.19, r * 0.83, 0.32, 0, Math.PI * 2)
    c.fillStyle = '#11384b32'
    c.fill()
    c.beginPath()
    c.ellipse(x, y, r * 0.84, r * 0.65, 0, 0, Math.PI * 2)
    c.fillStyle = '#16274238'
    c.fill()
  }

  tree(x, y, r, id) {
    this.box(x, y, 0, r * 0.27, r * 0.27, r * 1.15, ['#ad5734', '#a45333', '#683332'])
    const shades = [
      ['#d9ea41', '#b7db31', '#93be25', '#68a327', '#457e26', '#56ab32', '#b6cf44', '#e3f060'],
      ['#8ddd50', '#6dc644', '#4bab3e', '#2b843c', '#23695a', '#267050', '#4b9741', '#66c351'],
      ['#ffee48', '#efb427', '#e38a13', '#db7220', '#b15832', '#d78030', '#ef9823', '#ffbe2a'],
    ][id]
    const ring = (radius, z) =>
      Array.from({ length: 8 }, (_, i) => {
        const angle = (i / 4 - 0.12) * Math.PI
        return [x + Math.cos(angle) * r * radius, y + Math.sin(angle) * r * radius, z * r]
      })
    for (let l = 0; l < 3; l++) {
      const z = 1 + l * 0.63,
        size = 1 - l * 0.16
      const lower = ring(size, z),
        upper = ring(l === 2 ? 0.08 : size * 0.46, z + (l === 2 ? 1.27 : 1))
      for (const i of [6, 5, 7, 4, 0, 3, 1, 2]) {
        const j = (i + 1) % 8
        this.poly(
          [lower[i], lower[j], upper[j], upper[i]],
          shades[(4 - i + 8) % 8],
          shades[(4 - i + 8) % 8],
          0.008,
        )
      }
      this.poly(upper, shades[0])
    }
  }

  shop(x, y, size, tone, tall) {
    const wall = ['#fffbdb', '#ede6d4', '#cdd5e4']
    const trim = [
      ['#ff6852', '#ed392d', '#b42b31'],
      ['#68b7ff', '#3283e9', '#2e57b4'],
      ['#ffdc40', '#ff9d19', '#ee663e'],
    ][tone]
    const glass = ['#91ddfb', '#479ac9', '#2e6185']
    const w = 1.12 * size,
      d = 0.99 * size,
      h = tall * size
    this.box(x, y, 0, w + 0.24, d + 0.24, 0.045, ['#e3e2d0', '#b0b0bd', '#959798'])
    this.box(x, y, 0.045, w, d, h, wall)
    for (let k = 0; k < tall; k++) {
      const z = 0.155 + k * 0.44 * size
      for (let i = -1; i <= 1; i++) {
        this.box(x + w * i * 0.3, y + d * 0.5, z, w * 0.23, 0.023, 0.24 * size, glass)
        this.box(x - w / 2, y + d * i * 0.3, z, 0.022, d * 0.22, 0.24 * size, glass)
      }
    }
    this.box(x, y, h + 0.045, w + 0.095, d + 0.095, 0.11, trim)
    this.box(x, y, h + 0.155, w * 0.82, d * 0.8, 0.032, wall)
    this.box(x + 0.11, y - 0.12, h + 0.18, w * 0.36, d * 0.38, 0.12, ['#ecf1ee', '#bdd0dc', '#7a8a96'])
    if (tall < 1) {
      for (let i = 0; i < 7; i++)
        this.box(x + w * (i / 7 - 0.43), y + d * 0.57, 0.45, w / 7, 0.25, 0.105, i % 2 ? wall : trim)
    }
  }

  stand(x, y, s) {
    const wall = ['#f8f7e6', '#b3c8d6', '#8994af']
    for (let i = 0; i < 4; i++) {
      const z = 0.17 * (4 - i)
      this.box(x, y + (i - 1.5) * 0.23, 0, 1.48 * s, 0.23, z, wall)
      this.box(x, y + (i - 1.5) * 0.23, z, 1.38 * s, 0.22, 0.08, ['#ff5349', '#e22e2b', '#bb2934'])
    }
    for (const sign of [-1, 1]) this.box(x + sign * 0.68 * s, y - 0.42, 0, 0.06, 0.08, 1.06, wall)
    this.box(x, y - 0.3, 1.04, 1.62 * s, 0.78, 0.09, ['#fff8db', '#ced6e4', '#a4aec9'])
  }

  decorate() {
    const w = this.columns,
      h = this.rows,
      editing = this.editing,
      theme = this.theme
    const busy = []
    const room = (x, y, r) => {
      if (x < r || y < r || x > w - r || y > h - r) return false
      if (busy.some(([a, b, s]) => Math.hypot(x - a, y - b) < s + r)) return false
      return this.steps.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > (r + (editing ? 0.48 : 0.63)) ** 2)
    }
    const put = (x, y, r, t, draw) => {
      busy.push([x, y, r])
      this.shadow(x, y, r, t)
      this.props.push({ x, y, draw })
    }
    if (!editing && theme === 0) {
      // Paired streetlights at the road shoulders.
      for (let i = 0; i < 7; i++) {
        const [x, y, dir] = this.at(i / 7 + 0.045)
        const px = x + Math.sin(dir) * 0.775,
          py = y - Math.cos(dir) * 0.775
        if (!room(px, py, 0.105)) continue
        put(px, py, 0.1, 0.65, () => {
          const grey = ['#dae5f0', '#61748c', '#384864']
          this.box(px, py, 0, 0.115, 0.115, 0.125, grey)
          this.box(px, py, 0.1, 0.047, 0.047, 0.61, grey)
          this.box(px, py, 0.71, 0.22, 0.12, 0.08, ['#fff6d6', '#ffd661', '#345178'])
        })
      }
    }
    if (!editing && theme !== 1) {
      let buildings = 0
      for (let i = 0; i < 90; i++) {
        const isShop = theme === 0
        const x = Math.round((w / 2 + ((i % 5) - 2) * 1.56) * 10) / 10
        const y = h / 2 + [0, -1.55, 1.55, -0.9, 0.9][Math.floor(i / 5) % 5]
        if (y > h * 0.74 || !room(x, y, 0.82)) continue
        const tone = buildings % 3,
          height = [0.68, 1.22, 0.75, 1.3][buildings % 4]
        buildings++
        put(x, y, 0.82, 1.3, () => (isShop ? this.shop(x, y, 1, tone, height) : this.stand(x, y, 1)))
      }
    }
    for (let i = 0; i < 240; i++) {
      const x = 0.29 + this.rand() * (w - 0.58),
        y = 0.28 + this.rand() * (h - 0.56)
      if (editing && x > 1 && y > 1 && x < w - 1 && y < h - 1) continue
      const r = (0.18 + 0.22 * this.rand()) * (editing ? 0.75 : 1)
      if (!room(x, y, r + 0.04) || this.rand() < 0.34) continue
      if ((y > h - 0.85 || (x > w - 1 && y < 1)) && r > 0.265) continue
      const tone = theme === 1 && this.rand() > 0.56 ? 2 : this.rand() > 0.54 ? 0 : 1
      put(x, y, r, 3 * r, () => this.tree(x, y, r, tone))
      if (this.props.length > (editing ? 17 : theme === 1 ? 48 : 28)) break
    }
  }

  gate(x, y, angle) {
    const post = ['#d5ebfc', '#6486a0', '#243a56']
    const along = Math.abs(Math.sin(angle)) > 0.65
    const w = along ? 1.46 : 0.15,
      d = along ? 0.15 : 1.46
    for (const side of [-1, 1])
      this.box(x + (along ? side * 0.65 : 0), y + (along ? 0 : side * 0.65), 0, 0.09, 0.09, 0.66, post)
    this.box(x, y, 0.63, w, d, 0.22, ['#f5f1df', '#122343', '#16294b'])
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 13; i++) {
        if ((i + j) % 2) continue
        this.box(
          x + (along ? (i - 6) * 0.11 : -0.08),
          y + (along ? 0.08 : (i - 6) * 0.11),
          0.632 + j * 0.11,
          along ? 0.11 : 0.01,
          along ? 0.01 : 0.11,
          0.107,
          ['#fff', '#fff', '#fff'],
        )
      }
  }

  paint(t = 0, player = '#f32c21', running = false) {
    this.g.resetTransform()
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.g.drawImage(this.staticLayer, 0, 0)
    if (this.editing && !running) return
    const palette = [
      player,
      ...['#ffc000', '#418cff', '#ed5282', '#10dad7', '#b479ff', '#fe5f22'].filter((c) => c !== player),
    ]
    this.ctx = this.g
    const racers = Array.from({ length: 6 }, (_, i) => {
      let f = t - i * 0.058 + (i ? 0.004 * Math.sin(t * 10 + i) : 0)
      const [x, y, angle] = this.at(f + (running ? 0 : 0.093))
      return { x, y, angle, i }
    })
    racers.sort((a, b) => this.point(a.x, a.y)[1] - this.point(b.x, b.y)[1])
    for (const { x, y, angle, i } of racers) {
      const c = this.ctx
      this.world(0.018)
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.translate(0, i % 2 ? 0.117 : -0.117)
      if (this.editing) c.scale(0.8, 0.8)
      const col = palette[i]
      const block = (x, y, w, h, fill) => {
        c.fillStyle = fill
        c.fillRect(x, y, w, h)
      }
      block(-0.31, -0.14, 0.61, 0.32, '#1a102b79')
      for (const a of [-0.225, 0.118])
        for (const b of [-0.183, 0.084]) {
          block(a, b, 0.136, 0.1, '#10192c')
          block(a + 0.02, b + 0.012, 0.052, 0.075, '#37445c')
        }
      block(-0.26, -0.09, 0.4, 0.18, col)
      block(-0.3, -0.17, 0.075, 0.34, col)
      block(0.07, -0.046, 0.22, 0.092, col)
      block(0.232, -0.14, 0.052, 0.28, col)
      block(-0.28, -0.02, 0.56, 0.04, '#fff9da')
      c.beginPath()
      c.arc(-0.025, 0, 0.09, 0, Math.PI * 2)
      c.fillStyle = '#0d1c38'
      c.fill()
      c.beginPath()
      c.arc(-0.046, 0, 0.068, 0, Math.PI * 2)
      c.fillStyle = col
      c.fill()
      block(-0.09, -0.017, 0.09, 0.034, '#fff')
      c.restore()
    }
    if (!this.editing) {
      this.flat()
      this.gate(...this.finishLine)
    }
    this.ctx = this.staticLayer.getContext('2d')
  }
}
