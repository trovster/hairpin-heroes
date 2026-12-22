export interface EngineState { speed: number /* m/s, 0..30 */; top: number /* m/s */; slide: number /* 0..1 how hard the tyres are sliding */; airborne: boolean; dirt: boolean /* rally surface */ }

const MASTER = 0.8
const IDLE = 90 // engine note (Hz) at rest: the oscillators start here, not at the 440 Hz default, or the first update glides down audibly
const GEARS = 6

/** Synthesised engine, tyres and effects. Storing the mute choice is the caller's job. */
export class Sound {
  private ctx = new AudioContext()
  private master = this.ctx.createGain()
  /** Engine, tyres and knocks: silenced in menus, while beeps and jingles stay on the master. */
  private drive = this.ctx.createGain()
  private voices: { osc: OscillatorNode; scale: number }[]
  private engineGain = this.ctx.createGain()
  private engineFilter: BiquadFilterNode
  private shiftGain = this.ctx.createGain()
  private rumble: GainNode
  private rumbleFilter: BiquadFilterNode
  private scrub: GainNode
  private scrubFilter: BiquadFilterNode
  private screech = this.ctx.createGain()
  private screechOsc: OscillatorNode
  private noise: AudioBuffer
  private gear = 0
  private active = false
  private nextHit = 0
  private nextLand = 0
  private resume = () => { if (this.ctx.state !== 'closed') void this.ctx.resume() }

  /** Construct synchronously inside a tap or key gesture for iOS audio unlock. */
  constructor(muted = false) {
    const ctx = this.ctx
    this.master.gain.value = muted ? 0 : MASTER; this.master.connect(ctx.destination)
    this.drive.gain.value = 0; this.drive.connect(this.master)

    // Engine: harmonic-rich note -> soft clip (rasp) -> low-pass that opens with revs -> small-body resonance.
    const imag = new Float32Array(17)
    for (let n = 1; n < imag.length; n++) imag[n] = 1 / n ** 0.8
    const wave = ctx.createPeriodicWave(new Float32Array(imag.length), imag), mix = ctx.createGain()
    // Main note, a detuned copy for roughness, and a quiet sub-octave so it is not all whine.
    this.voices = [[1, 0.6], [1.008, 0.4], [0.5, 0.3]].map(([scale, level]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.setPeriodicWave(wave); osc.frequency.value = IDLE * scale; gain.gain.value = level
      osc.connect(gain).connect(mix); osc.start()
      return { osc, scale }
    })
    const clip = ctx.createWaveShaper(), curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 2.4)
    clip.curve = curve
    this.engineFilter = this.filter('lowpass', IDLE * 4 + 250, 0.7)
    const body = this.filter('peaking', 600, 0.9); body.gain.value = 4
    this.engineGain.gain.value = 0.05
    mix.connect(clip).connect(this.engineFilter).connect(body).connect(this.shiftGain).connect(this.engineGain).connect(this.drive)

    // One looped noise buffer feeds the tyres and the knocks.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource(); source.buffer = this.noise; source.loop = true
    const chain = (type: BiquadFilterType, hz: number, q: number) => {
      const filter = this.filter(type, hz, q), gain = ctx.createGain(); gain.gain.value = 0
      source.connect(filter).connect(gain).connect(this.drive)
      return { filter, gain }
    }
    const rumble = chain('lowpass', 230, 0.7); this.rumble = rumble.gain; this.rumbleFilter = rumble.filter
    const scrub = chain('bandpass', 2000, 1.2); this.scrub = scrub.gain; this.scrubFilter = scrub.filter
    source.start()
    // Tarmac screech: a sawtooth wobbling around 1.1 kHz.
    this.screechOsc = ctx.createOscillator(); this.screechOsc.type = 'sawtooth'; this.screechOsc.frequency.value = 1100
    const wobble = ctx.createOscillator(), depth = ctx.createGain(); wobble.frequency.value = 7; depth.gain.value = 45
    wobble.connect(depth).connect(this.screechOsc.frequency)
    this.screech.gain.value = 0
    this.screechOsc.connect(this.filter('bandpass', 1900, 1.5)).connect(this.screech).connect(this.drive)
    this.screechOsc.start(); wobble.start()

    // Browsers start or later interrupt the context: keep resuming on gestures until disposed.
    this.resume()
    addEventListener('pointerdown', this.resume); addEventListener('keydown', this.resume)
  }

  private filter(type: BiquadFilterType, hz: number, q: number) {
    const filter = this.ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = hz; filter.Q.value = q
    return filter
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03) }

  setActive(active: boolean) {
    this.active = active
    this.drive.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.08)
    if (active) this.resume()
  }

  update({ speed, top, slide, airborne, dirt }: EngineState, throttle: number) {
    const t = this.ctx.currentTime, speed01 = Math.min(1, Math.abs(speed) / Math.max(1, top))
    // Fake gearbox: revs climb through each gear then drop, with a beat of lost power at each change.
    const g = Math.min(0.999, speed01) * GEARS, gear = Math.floor(g)
    if (gear !== this.gear) {
      this.gear = gear
      const shift = this.shiftGain.gain
      shift.cancelScheduledValues(t); shift.setValueAtTime(1, t)
      shift.linearRampToValueAtTime(0.5, t + 0.02); shift.linearRampToValueAtTime(1, t + 0.1)
    }
    // 90 to 330 Hz. Lifting off sags the revs a little; in the air the wheels spin free and it races.
    const base = Math.min(330, IDLE + (gear * 18 + (g - gear) * 150) * (0.9 + 0.1 * throttle) + (airborne ? throttle * 50 : 0))
    for (const voice of this.voices) voice.osc.frequency.setTargetAtTime(base * voice.scale, t, 0.05)
    this.engineFilter.frequency.setTargetAtTime(base * 4 + 250 + throttle * 500, t, 0.08)
    // Kept low: it drones for a whole race and must stay under the effects.
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.035, t, 0.1)

    const skid = airborne ? 0 : Math.max(0, Math.min(1, slide))
    this.rumbleFilter.frequency.setTargetAtTime(dirt ? 320 : 180, t, 0.12)
    this.rumble.gain.setTargetAtTime(airborne ? 0 : speed01 * (dirt ? 0.25 : 0.07), t, 0.1)
    // Tarmac screeches; dirt scrabbles, lower and noisier with no whistle.
    this.scrubFilter.frequency.setTargetAtTime(dirt ? 700 : 2000, t, 0.1)
    this.scrub.gain.setTargetAtTime(skid * (dirt ? 0.5 : 0.2), t, 0.05)
    this.screechOsc.frequency.setTargetAtTime(1000 + speed01 * 350, t, 0.1)
    this.screech.gain.setTargetAtTime(dirt ? 0 : skid * 0.11, t, 0.04)
  }

  hit(impact: number) {
    const t = this.ctx.currentTime
    if (!this.active || !(impact >= 1.2) || t < this.nextHit) return
    this.nextHit = t + 0.12
    const loudness = Math.min(0.3, impact * 0.025)
    this.burst(900, 0.18, loudness)
    this.tone(150, 0, 0.22, loudness, 'sine', this.drive, 50) // body thump under the crunch
  }

  land(impact: number) {
    const t = this.ctx.currentTime
    if (!this.active || !(impact >= 1.2) || t < this.nextLand) return
    this.nextLand = t + 0.2
    const loudness = Math.min(0.32, impact * 0.04)
    this.burst(220, 0.2, loudness)
    this.tone(110, 0, 0.18, loudness, 'sine', this.drive, 45)
  }

  /** Into the water. `force` is 0..1. */
  splash(force: number) { if (this.active) this.burst(2600, 0.4, 0.3 * force) }

  beep(go: boolean) { this.tone(go ? 1046 : 523, 0, go ? 0.55 : 0.18, 0.22, 'square') }

  lap() { this.tone(880, 0, 0.12, 0.25); this.tone(1319, 0.11, 0.3, 0.25) }

  finish(place: number) {
    // [Hz, start, length]
    const notes = place === 1
      ? [[523, 0, 0.14], [659, 0.13, 0.14], [784, 0.26, 0.14], [1046, 0.39, 0.22], [784, 0.62, 0.12], [1046, 0.75, 0.7], [659, 0.75, 0.7]]
      : place === 2 || place === 3
        ? [[523, 0, 0.14], [659, 0.14, 0.14], [784, 0.28, 0.5]]
        : [[587, 0, 0.3], [494, 0.28, 0.3], [392, 0.56, 0.6]]
    for (const [hz, at, len] of notes) this.tone(hz, at, len, place >= 1 && place <= 3 ? 0.2 : 0.16)
  }

  click() { this.tone(1800, 0, 0.035, 0.12) }

  /** One enveloped note; a short attack avoids clicks. `to` bends the pitch over the note. */
  private tone(hz: number, delay: number, len: number, level: number, type: OscillatorType = 'triangle', out: AudioNode = this.master, to = hz) {
    this.resume()
    const t = this.ctx.currentTime + delay, osc = this.ctx.createOscillator(), gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(hz, t); osc.frequency.exponentialRampToValueAtTime(to, t + len)
    gain.gain.setValueAtTime(0, this.ctx.currentTime); gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + 0.008); gain.gain.exponentialRampToValueAtTime(0.001, t + len)
    osc.connect(gain).connect(out)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
    osc.start(t); osc.stop(t + len + 0.02)
  }

  /** Filtered noise crunch for impacts. */
  private burst(hz: number, len: number, level: number) {
    const t = this.ctx.currentTime, source = this.ctx.createBufferSource(), filter = this.filter('lowpass', hz, 1), gain = this.ctx.createGain()
    source.buffer = this.noise
    gain.gain.setValueAtTime(level, t); gain.gain.exponentialRampToValueAtTime(0.001, t + len)
    source.connect(filter).connect(gain).connect(this.drive)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
    source.start(t, t % 1); source.stop(t + len)
  }

  dispose() {
    removeEventListener('pointerdown', this.resume); removeEventListener('keydown', this.resume)
    if (this.ctx.state !== 'closed') void this.ctx.close() // closing stops every source
  }
}
