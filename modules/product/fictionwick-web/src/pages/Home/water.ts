// A compact density field gives adjacent droplets one continuous surface.
// The same field supplies the normal for the glint, meniscus and refracted view.
export function waterSurface(canvas: HTMLCanvasElement, landscape: HTMLImageElement, bounds: DOMRect,
  drops: { x: number; y: number; radius: number }[], card: DOMRect, glass: CSSStyleDeclaration, origin?: DOMRect) {
  const scale = Math.min(devicePixelRatio, 1.65, Math.sqrt(640000 / (bounds.width * bounds.height)))
  const w = canvas.width = Math.ceil(bounds.width * scale)
  const h = canvas.height = Math.ceil(bounds.height * scale)
  const out = canvas.getContext('2d')
  if (!out) return
  const image = out.createImageData(w, h)
  const rgba = image.data
  const field = new Float32Array(w * h)

  // Read only the local painting and its animated foliage, never the author's text.
  // Keep enough fine detail for the landscape to stay legible through a bead.
  const tex = document.createElement('canvas')
  const spacing = 1.5
  const tw = tex.width = Math.ceil(w / spacing)
  const th = tex.height = Math.ceil(h / spacing)
  const bg = tex.getContext('2d')
  if (!bg) return
  const rect = landscape.getBoundingClientRect()
  const ox = (rect.x - bounds.x) * scale / spacing
  const oy = (rect.y - bounds.y) * scale / spacing
  const height = rect.height * scale / spacing
  const width = rect.width * scale / spacing
  const source = landscape.naturalWidth ? landscape : landscape.closest('.fwScene')?.querySelector<HTMLImageElement>('.fwPreview img')
  if (source?.naturalWidth) bg.drawImage(source, ox, oy, width, height)
  const foliage = landscape.parentElement?.querySelector('canvas')
  if (foliage?.width && foliage.height) bg.drawImage(foliage, ox, oy, width, height)
  const sky = landscape.closest('.fwScene')!.getBoundingClientRect()
  // Replicate the scene's own atmospheric overlay before sampling it.
  // Only this original backdrop supplies colour to the water.
  const shade = bg.createLinearGradient(0, (sky.top-bounds.top)*scale/spacing, 0, (sky.bottom-bounds.top)*scale/spacing)
  const mood = landscape.closest<HTMLElement>('.fwHome')?.dataset.mood
  if (mood==='night') {
    shade.addColorStop(0, '#05092285')
    shade.addColorStop(.17, '#0916304a')
    shade.addColorStop(.29, '#09163000')
    shade.addColorStop(.75, '#030f2800')
    shade.addColorStop(1, '#030f2899')
  } else {
    const monet = mood==='monet'
    shade.addColorStop(0, monet ? '#fffbf39e' : '#fcfbf8de')
    shade.addColorStop(.16, monet ? '#fff9ed61' : '#fcfbf89c')
    shade.addColorStop(.31, '#fff9ed00')
    shade.addColorStop(.70, '#04142600')
    shade.addColorStop(.86, monet ? '#04142644' : '#071e1c31')
    shade.addColorStop(1, monet ? '#081929bc' : '#071c19ac')
  }
  bg.fillStyle = shade
  bg.fillRect(0, 0, tw, th)
  // If the illustration ever moves to a different origin, keep login usable
  // even when the browser disallows reading the texture.
  let scene: Uint8ClampedArray
  try { scene = bg.getImageData(0, 0, tw, th).data }
  catch { return }

  // As bubbles meet, refracted detail softens into the same tinted painting
  // as the live CSS glass. Cache it once rather than filtering every frame.
  const filmCanvas = document.createElement('canvas')
  filmCanvas.width = tw
  filmCanvas.height = th
  const layer = filmCanvas.getContext('2d')
  if (!layer) return
  const filter = glass.backdropFilter || glass.getPropertyValue('-webkit-backdrop-filter')
  const unit = scale/spacing
  function gradient(ctx: CanvasRenderingContext2D, box: DOMRect, degrees: number) {
    // Match CSS linear-gradient, whose angle runs clockwise from the top.
    const radians = degrees * Math.PI/180
    const dx = Math.sin(radians), dy = -Math.cos(radians)
    const half = (box.width*Math.abs(dx) + box.height*Math.abs(dy))*unit/2
    const x = (box.x + box.width/2 - bounds.x)*unit, y = (box.y + box.height/2 - bounds.y)*unit
    return ctx.createLinearGradient(x-dx*half, y-dy*half, x+dx*half, y+dy*half)
  }
  function tintFilm(ctx: CanvasRenderingContext2D, box: DOMRect) {
    const tint = gradient(ctx,box,100)
    tint.addColorStop(0,glass.getPropertyValue('--glass-left').trim())
    tint.addColorStop(.65,glass.getPropertyValue('--glass-middle').trim())
    tint.addColorStop(1,glass.getPropertyValue('--glass-right').trim())
    ctx.fillStyle = tint
    ctx.fillRect(0,0,tw,th)
    const sheen = gradient(ctx,box,113)
    sheen.addColorStop(0,'#ffffff10')
    sheen.addColorStop(.26,'#ffffff00')
    sheen.addColorStop(.76,'#ffffff00')
    sheen.addColorStop(1,'#ffffff14')
    ctx.fillStyle = sheen
    ctx.fillRect(0,0,tw,th)
    return ctx.getImageData(0,0,tw,th).data
  }
  let landing: Uint8ClampedArray, departure: Uint8ClampedArray
  if (filter && filter!=='none') {
    layer.filter = filter.replace(/([\d.]+)px/, (_, size) => Number(size)*unit + 'px')
    layer.drawImage(tex, 0, 0)
    layer.filter = 'none'
    // The same tint spans two different rectangles. Reuse the filtered
    // painting; change between gradients only while the beads are clear.
    const backdrop = origin && layer.getImageData(0,0,tw,th)
    landing = tintFilm(layer,card)
    if (origin && backdrop) {
      layer.putImageData(backdrop,0,0)
      departure = tintFilm(layer,origin)
    } else departure = landing
  } else {
    layer.fillStyle = glass.getPropertyValue('--glass-solid').trim()
    layer.fillRect(0, 0, tw, th)
    departure = landing = layer.getImageData(0, 0, tw, th).data
  }

  function sample(q: number, u: number, v: number) {
    const next = q + 4 * tw
    return (scene[q] * (1 - u) + scene[q + 4] * u) * (1 - v)
      + (scene[next] * (1 - u) + scene[next + 4] * u) * v
  }

  function drop(cx: number, cy: number, radius: number, angle: number, stretch: number) {
    if (radius < .8) return
    const x = (cx - bounds.x) * scale, y = (cy - bounds.y) * scale
    // An isolated bead crosses 1/8 at its nominal radius. Its softer outer
    // field reaches beyond the visible rim, so a neck forms *before* contact.
    // Taper to zero at sqrt(8) radii to keep each splat local.
    const r = radius * scale * Math.sqrt(8)
    const c = Math.cos(angle) / r, s = Math.sin(angle) / r
    const ex = c / stretch, ey = s / stretch, fx = -s * stretch, fy = c * stretch
    const size = r * stretch
    const left = Math.max(0, Math.floor(x - size)), right = Math.min(w, x + size)
    const bottom = Math.min(h, y + size)
    for (let j = Math.max(0, Math.floor(y - size)); j < bottom; j++) {
      let u = ex * (left - x) + ey * (j - y)
      let v = fx * (left - x) + fy * (j - y)
      for (let i = left; i < right; i++, u += ex, v += fx) {
        const q = u * u + v * v
        if (q >= 1) continue
        const f = 1 - q
        field[j * w + i] += f * f * f / (1 + 34.875 * q)
      }
    }
  }

  // The sheet thins first in the gaps between beads. Use their actual origins
  // so the remaining film breaks into rounded lobes around the departing drops.
  for (const bead of drops) drop(bead.x, bead.y, 20 + bead.radius * 1.65, 0, 1)
  const origins = drops.length ? field.slice() : null
  field.fill(0)

  // Let the edge nearest the login card release first. Flat areas between
  // drops would otherwise cross the density threshold on the same frame.
  let separating = false
  let film = landing
  function pool(cx: number, cy: number, width: number, height: number, radius: number, split = 0) {
    separating = split > 0 && split < 1
    film = split < 1 ? departure : landing
    if (!origins || width < 1 || height < 1 || split >= 1) return
    const x = (cx - bounds.x) * scale, y = (cy - bounds.y) * scale
    const rx = width * scale / 2, ry = height * scale / 2
    const r = Math.min(rx, ry, radius * scale)
    const soft = Math.min(18 * scale, rx, ry)
    const left = Math.max(0, Math.floor(x - rx - soft)), right = Math.min(w, x + rx + soft)
    const bottom = Math.min(h, y + ry + soft)
    for (let j = Math.max(0, Math.floor(y - ry - soft)); j < bottom; j++) {
      const dy = Math.abs(j - y) - ry + r
      for (let i = left; i < right; i++) {
        const dx = Math.abs(i - x) - rx + r
        const d = (dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy)) - r
        const f = Math.min(1, .5 - d / (2 * soft))
        if (f <= 0) continue
        const wave = split * (1 + .23*(i-x)/rx - .08*(j-y)/ry)
        const thickness = Math.max(0, Math.min(1, 1.55 - wave * (1.85 + 1.4 / (.32 + origins[j * w + i]))))
        field[j * w + i] += thickness * f * f * f
      }
    }
  }

  // Distances let the edge travel a few pixels as the film settles.
  // Clipping a dense patch to a binary outline would make it snap into place.
  const corner = parseFloat(glass.borderTopLeftRadius) * scale
  const outline = new Float32Array(w * h)
  const cx = (card.x + card.width/2 - bounds.x) * scale
  const cy = (card.y + card.height/2 - bounds.y) * scale
  for (let j=0; j<h; j++) {
    const dy = Math.abs(j-cy) - card.height*scale/2 + corner
    for (let i=0; i<w; i++) {
      const dx = Math.abs(i-cx) - card.width*scale/2 + corner
      const dist = (dx>0 && dy>0 ? Math.sqrt(dx*dx + dy*dy) : Math.max(dx,dy)) - corner
      outline[j*w+i] = .5 - dist/(36*scale)
    }
  }

  const paint = (mist: number, air: number, contain: number, seal: number) => {
    if (contain > 0) {
      // Gradually transfer the outline from the moving lobes to the glass.
      // Avoid clipping late droplets against an invisible rectangular edge.
      const slack = (1-contain)*1.7
      const restraint = Math.min(1, contain * 3)
      for (let k=0; k<field.length; k++) {
        if (!field[k] && !seal) continue
        const edge = Math.min(1, Math.max(0, outline[k]+slack))
        const limit = edge*edge*edge
        const delta = limit - field[k]
        field[k] += delta * (delta < 0 ? restraint : seal)
      }
    }
    const thinFilm = separating ? .3 * (1 - air) : 0
    // Surface at density 1/8. A central difference follows newly joined edges,
    // avoiding overlapping bright rims when two beads touch.
    for (let j = 1; j < h - 1; j++) {
      for (let i = 1, k = j * w + 1; i < w - 1; i++, k++) {
        const f = field[k]
        const p = 4 * k
        if (f < .008) { rgba[p + 3] = 0; continue }
        const dx = field[k - 1] - field[k + 1]
        const dy = field[k - w] - field[k + w]
        const slope = Math.sqrt(dx * dx + dy * dy) + .00001
        // Fade the thinning sheet without washing out curved bead edges.
        const coverage = Math.max(slope, thinFilm)
        const cover = Math.min(1, Math.max(0, .5 + 1.6 * (f - .125) / coverage))
        if (!cover) { rgba[p + 3] = 0; continue }
        const nx = dx / slope, ny = dy / slope
        // Suppress internal highlights as soon as two surfaces have joined.
        const rim = Math.max(0, 1 - Math.max(0, f - .125) * (1.9 - .76*mist))
          * Math.min(1, slope / (.016 + .18 * thinFilm))
        // Transmitted light dominates the centre. A small sky reflection and
        // a softer sunlit crescent travel along opposite sides of the curved rim.
        const light = -.55 * nx - .835 * ny
        const spec = Math.max(0, 1 - 20 * (rim - .74) ** 2 - 6 * (1 - light))
        const reflection = Math.max(0, -light)
        const glint = spec ** 3 + .79 * reflection**4 * reflection * rim ** 3
        const edge = rim**4 * rim**4 * rim**2
        const white = Math.min(1, .04*(1-mist) + (.72 * edge + glint + .115 * rim * light)*(1-.68*mist))
        const bend = Math.min(18 * scale, (1.05 - .35 * air) / slope) * rim * (1 - mist)
        const x = Math.min(tw - 2, Math.max(0, (i - nx * bend) / spacing))
        const y = Math.min(th - 2, Math.max(0, (j - ny * bend) / spacing))
        const u = x - Math.floor(x), v = y - Math.floor(y)
        const q = 4 * (Math.floor(y) * tw + Math.floor(x))
        const through = (1-white) * (1-.36*rim*rim) * (1-mist)
        const tint = (1-white) * mist
        const shine = 255*white + (3+4*light*rim)*(1-mist)
        rgba[p] = sample(q, u, v)*through + shine + film[q]*tint
        rgba[p+1] = sample(q+1, u, v)*through + shine + film[q+1]*tint
        rgba[p+2] = sample(q+2, u, v)*through + shine + film[q+2]*tint
        const opacity = Math.min(1, .43 + .43 * rim + .23 * edge + glint)
        rgba[p + 3] = cover * 255 * (1 - air * (1 - opacity))
      }
    }
    out.putImageData(image, 0, 0)
    field.fill(0)
  }
  return { drop, pool, paint }
}
