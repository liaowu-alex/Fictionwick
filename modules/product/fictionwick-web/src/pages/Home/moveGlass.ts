import { reduceMotion } from '../Profile/preferences'
import { waterSurface } from './water'

const flightMs = 2400
const returnMs = 1600
function smooth(t: number, from: number, to: number) {
  const u = Math.max(0, Math.min(1, (t - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

// Place destinations in the full rectangle. A few candidates per bead are
// enough to leave breathing room without producing a regular grid.
function droplets(a: DOMRect, b: DOMRect, seed: number, dormant: boolean) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const compact = b.width < 365
  const count = Math.max(32, Math.min(108, Math.round(b.width*b.height / (compact ? 2400 : 3300))))
  const pitch = Math.sqrt(b.width*b.height / count)
  const sites: {tx:number;ty:number}[] = []
  for (let i=0; i<count; i++) {
    let tx=0, ty=0, best=-1
    // Anchor the four corners, with jitter. Every other landing can vary.
    for (let n=0; n<(i<4 ? 1 : 14); n++) {
      const px = i<4 ? (i%2 ? .91 : .09) + .06*(random()-.5) : .055 + .89*random()
      const py = i<4 ? (i<2 ? .09 : .91) + .06*(random()-.5) : .055 + .89*random()
      const x=b.left+b.width*px, y=b.top+b.height*py
      let clearance = Infinity
      for (const site of sites) clearance = Math.min(clearance, (x-site.tx)**2 + (y-site.ty)**2)
      if (clearance>best) { best=clearance; tx=x; ty=y }
    }
    sites.push({tx,ty})
  }
  // Neighbouring beads leave the glass in small streams. Their shared
  // lateral drift keeps them in contact until the lighter tips break away.
  return sites.map(({tx,ty},i) => {
    const px = (tx-b.left)/b.width, py = (ty-b.top)/b.height
    const lane = Math.round((.73*px+.27*(1-py))*6)
    const across = lane/6
    const volume = i<4 ? .63+.29*random() : random()**1.35
    const radius = Math.min(pitch*.39, 3+18*volume**1.45)
    const u = .82*across + .18*random(), v = .65*py + .35*random()
    const x = a.left + radius + u*(a.width-2*radius)
    const y = a.top + radius + v*(a.height-2*radius)
    const wave = dormant ? .35*(1-px) + .65*py : .42*px + .58*(1-py)
    const lag = dormant ? .085*wave : .14*(compact ? v : 1-across)
    const start = (dormant ? .008 : .035) + lag + random()*.052 + .04*(1-volume)
    const end = i<4 ? .42 + .046*random() : .36 + .15*wave + .08*random() + .044*(1-volume)
    const arcX = dormant ? -(14+random()*48)*py : (Math.sin(lane*2.4)*34 + 28*(random()-.5))*(compact ? .55 : 1)
    const arcY = dormant ? (random()-.32)*46 :
      -(48 + 24*Math.cos(lane*2) + random()*34 + (1-volume)*48)*Math.min(1, (y-b.top)/500)
    const phase = random()*Math.PI*2
    const drift = (3+random()*9)*(1.4-volume)
    const spread = Math.max(end-.065, .375+.15*wave+.06*random()-.055*volume)
    const bead = pitch*(.14+.27*volume)
    const reach = pitch*(.69+.24*volume)
    return {radius,start,end,x,y,tx,ty,arcX,arcY,phase,drift,spread,bead,reach}
  })
}

export function moveGlass(home: HTMLElement, card: HTMLElement, closing: boolean, seed: number, finish: () => void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  if (reduceMotion() || reduced.matches) { finish(); return }
  const source = home.querySelector<HTMLElement>('.fwStart')!
  const glass = card.querySelector<HTMLElement>('.homeGlass')!
  const form = card.querySelector<HTMLElement>('.homeAuthScroll')!
  const scene = home.querySelector<HTMLImageElement>('.fwScene img')!
  // Before the first scene click the writing glass does not exist visually.
  // Let the bubbles gather from the sign-in control, without flashing a field.
  const dormant = source.dataset.state !== 'open'
  const anchor = home.querySelector<HTMLElement>('.writerHome .writerEntry')?.getBoundingClientRect()
  const mast = home.querySelector<HTMLElement>('.fwMenu')!.getBoundingClientRect()
  const start = anchor?.width ? anchor : mast
  const a = dormant ? new DOMRect(start.left + start.width / 2 - 23, start.top + start.height / 2 - 23, 46, 46)
    : source.getBoundingClientRect()
  const b = card.getBoundingClientRect()
  const left = Math.max(0, Math.min(a.left, b.left) - 110)
  const top = Math.max(0, Math.min(a.top, b.top) - 125)
  const right = Math.min(innerWidth, Math.max(a.right, b.right) + 110)
  const bottom = Math.min(innerHeight, Math.max(a.bottom, b.bottom) + 65)
  const bounds = new DOMRect(left, top, right - left, bottom - top)
  const canvas = document.createElement('canvas')
  canvas.className = 'homeWater'
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {left:left+'px', top:top+'px', width:bounds.width+'px', height:bounds.height+'px'})
  const drops = droplets(a, b, seed, dormant)
  const startRadius = parseFloat(getComputedStyle(source).borderTopLeftRadius)
  const water = waterSurface(canvas, scene, bounds, dormant ? [] : drops, b, getComputedStyle(glass), dormant ? undefined : a)
  if (!water) { finish(); return }
  // The live backdrop must sample the coast, never an already tinted water
  // frame. The form stays on top and the liquid dissolves over the glass.
  card.after(canvas)

  const draw = (t: number) => {
    const frost = smooth(t, .765, .81)
    const text = smooth(t, .81, 1)
    const waterOpacity = smooth(t, 0, .06) * (1 - smooth(t, .81, .92))
    if (!dormant) source.style.opacity = String(1 - smooth(t, .018, .078))
    // The actual card is always its final size. Only the water shapes move.
    glass.style.opacity = String(frost)
    form.style.opacity = String(text)
    form.style.transform = 'translateY(' + 8 * (1 - text) + 'px)'
    canvas.style.opacity = String(waterOpacity)
    if (waterOpacity === 0) return

    if (!dormant) {
      const split = smooth(t, .035, .30)
      water.pool(a.x+a.width/2, a.y+a.height/2-10*split, a.width*(1-.045*split), a.height*(1-.32*split),
        startRadius + split*36, split)
    }
    for (const d of drops) {
      const u = smooth(t, d.start, d.end)
      const rise = 4 * u * (1 - u)
      const phase = d.phase + u * 5
      const dx = d.tx - d.x, dy = d.ty - d.y
      const arcX = d.arcX + d.drift * Math.sin(phase)
      const arcY = d.arcY + .5 * d.drift * Math.cos(phase)
      // Follow the tangent in flight, then carry a little momentum past
      // the landing point. The last ripple dies out inside the joined film.
      const vx = dx + 4*(1-2*u)*arcX, vy = dy + 4*(1-2*u)*arcY
      const angle = Math.atan2(vy, vx)
      const settle = smooth(t, d.end-.065, d.end+.215)
      const ripple = Math.sin(settle * Math.PI * 2) * (1-settle)
      const overshoot = ripple * (5 + d.drift)
      const x = d.x + dx*u + arcX*rise + Math.cos(angle)*overshoot
      const y = d.y + dy*u + arcY*rise + Math.sin(angle)*overshoot
      const release = dormant ? smooth(t,d.start,d.start+.125) :
        smooth(t,.04,.125) * (1+.68*(1-smooth(t,d.start-.03,d.start+.15)))
      const flight = d.radius*release
      const bead = flight + (d.bead-flight)*smooth(t,d.end-.085,d.end+.045)
      const merge = smooth(t, d.spread, d.spread+.275)
      const radius = bead + (d.reach-bead)*merge
      const speed = Math.hypot(vx,vy) / ((d.end-d.start)*(dormant ? 1450 : flightMs))
      const stretch = 1 + Math.min(.46, speed*.48)*rise + .11*Math.abs(ripple)
      water.drop(x, y, radius, angle, stretch)
    }
    const sourceFilm = dormant ? 0 : 1-smooth(t,.06,.245)
    water.paint(sourceFilm + smooth(t,.41,.78), smooth(t,.06,.21)*(1-smooth(t,.38,.75)),
      smooth(t,.52,.77), smooth(t,.67,.785))
  }

  let t = closing ? 1 : 0
  let last = performance.now()
  let backward = closing
  let done = finish
  let running = true
  let request: number
  function stop() {
    if (!running) return
    running = false
    cancelAnimationFrame(request)
    window.removeEventListener('resize', complete)
    reduced.removeEventListener('change', complete)
    canvas.remove()
  }
  function cancel() {
    stop()
    source.style.removeProperty('opacity')
    for (const el of [form, glass]) {
      el.style.removeProperty('opacity')
      el.style.removeProperty('transform')
    }
  }
  function complete() {
    if (!running) return
    // The router / React may commit on a later frame. Keep the destination
    // visible until HomeAuth has committed ready or unmounted on return.
    draw(backward ? 0 : 1)
    stop()
    done()
  }
  function frame(now: number) {
    const dt = Math.max(0, now - last)
    last = now
    t += backward ? -dt / (dormant ? 950 : returnMs) : dt / (dormant ? 1450 : flightMs)
    if (backward ? t <= 0 : t >= 1) return complete()
    draw(t)
    request = requestAnimationFrame(frame)
  }
  window.addEventListener('resize', complete)
  reduced.addEventListener('change', complete)
  draw(t)
  request = requestAnimationFrame(frame)
  return { cancel, reverse(callback: () => void) {
    if (!running) return false
    done = callback
    backward = true
    return true
  } }
}
