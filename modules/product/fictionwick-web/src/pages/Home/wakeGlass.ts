import { reduceMotion } from '../Profile/preferences'
import { waterSurface } from './water'

const duration = 1050

function ease(t: number, from: number, to: number) {
  const v = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return v * v * (3 - 2 * v)
}

export function wakeGlass(root: HTMLElement, card: HTMLElement, point: { x: number; y: number },
  done: () => void): () => void {
  function skip() {
    done()
    return () => {}
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const image = root.querySelector<HTMLImageElement>('.fwPreview img') ?? root.querySelector<HTMLImageElement>('.fwScene img')
  const box = card.getBoundingClientRect()
  if (reduceMotion() || reduced.matches || !image?.naturalWidth || !box.width || !box.height) return skip()

  const cx = box.left + box.width / 2, cy = box.top + box.height / 2
  const size = Math.min(32, box.height * .31, box.width * .073)
  const rise = Math.min(74, point.y * .43)
  const drift = Math.max(-54, Math.min(54, 14 + (cx - point.x) * .11))
  const left = Math.max(0, Math.min(box.left, point.x) - 120)
  const top = Math.max(0, Math.min(box.top, point.y) - 170)
  const right = Math.min(innerWidth, Math.max(box.right, point.x) + 120)
  const bottom = Math.min(innerHeight, Math.max(box.bottom, point.y) + 70)
  const bounds = new DOMRect(left, top, right-left, bottom-top)
  const canvas = document.createElement('canvas')
  const water = waterSurface(canvas, image, bounds, [], box, getComputedStyle(card))
  if (!water) return skip()
  canvas.className = 'fwWakeWater'
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {
    position:'fixed', zIndex:'2', pointerEvents:'none',
    width:bounds.width+'px', height:bounds.height+'px', left:left+'px', top:top+'px',
  })
  card.after(canvas)
  const content = [...card.children].filter((el): el is HTMLElement => el instanceof HTMLElement)
  let request = 0
  let active = true
  const start = performance.now()
  function cancel() {
    if (!active) return
    active = false
    cancelAnimationFrame(request)
    window.removeEventListener('resize', finish)
    reduced.removeEventListener('change', finish)
    canvas.remove()
    card.style.removeProperty('opacity')
    for (const el of content) {
      el.style.removeProperty('opacity')
      el.style.removeProperty('transform')
    }
  }
  function finish() {
    if (!active) return
    cancel()
    done()
  }

  // Smaller droplets follow the same arc with a lag. Their rims join and
  // separate in the same field that later becomes the surface of the glass.
  const bead = (t: number, lag: number, side: number, radius: number) => {
    const u = ease(t, .075+lag, .59+lag)
    const arc = 4*u*(1-u)
    const x = point.x + (cx-point.x)*u + (drift + side*size*1.48)*arc
    const y = point.y + (cy-point.y)*u - rise*ease(t,0,.23)*(1-u) - (38+side*8)*arc
    const angle = Math.atan2(cy-point.y + rise - 152*(1-2*u), cx-point.x + 4*drift*(1-2*u))
    const stretch = 1 + .2*arc + .05*Math.sin(t*31)*(1-u)
    water.drop(x,y, radius*ease(t,lag,.145+lag)*(1-ease(t,.56,.68)),angle,stretch)
  }

  const halfCount = Math.max(3, Math.round(box.width / (1.34*box.height)))
  const draw = (now: number) => {
    if (!active) return
    const t = Math.max(0,(now-start)/duration)
    if (t >= 1) return finish()
    canvas.style.opacity = String(1-ease(t,.885,.97))
    card.style.opacity = String(ease(t,.84,.885))
    if (t < .97) {
      if (t < .68) {
        bead(t,0,0,size)
        bead(t,.044,-1,size*.39)
        bead(t,.092,1,size*.24)
      }
      // A shallow wave travels out from the impact point. The two fronts
      // reach the ends at slightly different times and settle into the rim.
      if (t > .48) {
        for (let i = -halfCount; i <= halfCount; i++) {
          const u = i / halfCount
          const phase = Math.abs(u)*.035 + .023*Math.sin(i*4)
          const spread = ease(t,.48+phase,.78+phase)
          const swell = 4*spread*(1-spread)
          const x = cx + u*(box.width*.5 - box.height*.31)*spread
          const y = cy + box.height*(.22*Math.sin(i*2.2)*swell - .12*(1-spread))
          const r = box.height*(.55+.09*Math.cos(i*4))*ease(t,.49+phase,.86+phase)
          water.drop(x,y,r + size*.19*swell,0,1+.26*swell)
        }
      }
      water.paint(ease(t,.56,.88),1-ease(t,.43,.77),ease(t,.68,.86),ease(t,.79,.867))
    }
    content.forEach((el,i) => {
      const show = ease(t,.823+.026*i,.95+.02*i)
      el.style.opacity = String(show)
      el.style.transform = 'translateY(' + 5*(1-show) + 'px)'
    })
    request = requestAnimationFrame(draw)
  }
  window.addEventListener('resize', finish)
  reduced.addEventListener('change', finish)
  draw(start)
  return cancel
}
