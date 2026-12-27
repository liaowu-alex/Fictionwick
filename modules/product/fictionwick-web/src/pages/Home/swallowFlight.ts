// Each placement owns its arrival and replay timing (ms). The short trip to
// the masthead needs fewer wing beats, not a sped-up studio animation.
const arrivals = {
  home: {
    travel: 2200, inkStart: 780, inkDuration: 1600, inkStep: 30,
    wings: {
      duration: 2300,
      beats: [0, .65, .04, .83, .05, .47, .02, .16, 0],
      timing: [0, .09, .18, .29, .4, .54, .67, .8, 1],
    },
  },
  studio: {
    travel: 4000, inkStart: 1600, inkDuration: 2650, inkStep: 50,
    wings: {
      duration: 4220,
      beats: [0, .58, .04, .89, .06, .49, .02, .78, .04, .53, .02, .28, .02, .12, 0],
      timing: [0, .05, .095, .15, .21, .275, .34, .43, .49, .55, .615, .71, .79, .885, 1],
    },
  },
}
export type FlightScene = keyof typeof arrivals
const hover = { duration: 670, beats: [0, .50, 0, .15, 0], timing: [0, .29, .55, .79, 1] }

// Everything flies in a single coordinate system. The trail always moves
// with the beak, even while the swallow brakes and settles into its mark.
export function fly(svg: SVGSVGElement, scene: FlightScene | 'hover', settle: () => void) {
  if (!svg.animate) { settle(); return }
  const animations: Animation[] = []
  function move(target: string | Element, frames: Keyframe[], duration: number, delay = 0) {
    const node = typeof target === 'string' ? svg.querySelector(target)! : target
    const track = node.animate(frames, { duration, delay, fill: 'both' })
    animations.push(track)
    return track
  }

  // Flap in short pairs, then glide. Hover plays only a small wing beat.
  const entry = scene === 'hover' ? undefined : arrivals[scene]
  const { beats, timing, duration } = entry?.wings ?? hover
  // Opposite projections of the two wing planes around the shoulder.
  const stroke = (angle: number, tilt: number) => beats.map((v, i) => ({
    offset: timing[i], easing: 'cubic-bezier(.4,0,.48,1)',
    transform: `rotate(${v*angle}deg) rotateX(${v*tilt}deg)`,
  }))
  move('.fwNearWing', stroke(-24, 34), duration)
  move('.fwBackWing', stroke(16, 26), duration, 26)
  // Lift the tail a fraction after the downstroke, hinged about the bill.
  let last = move('.fwPlumage', stroke(2.4, 0), duration, 64)
  if (entry) {
    const box = svg.getBoundingClientRect()
    // Start outside the upper left of the visible scene. The studio scroll
    // pane starts below the header and to the right of the project rail.
    const pane = scene === 'studio' ? svg.closest('.welcome')?.getBoundingClientRect() : undefined
    const units = svg.viewBox.baseVal.width / (box.width || svg.viewBox.baseVal.width)
    const dx = 260 + Math.max(0, box.left - (pane?.left ?? 0)) * units
    const dy = 195 + Math.max(0, box.top - (pane?.top ?? 0)) * units
    const dip = Math.min(110, dy * .18)
    // A single descending arc with a shallow pull-up before landing.
    const path = Array.from({ length: 121 }, (_, index) => {
      const remaining = (1 - index / 120) ** 1.9
      const x = -dx * remaining
      const y = -dy * remaining ** 2 + 4 * dip * remaining * (1 - remaining)
      const angle = 36 * remaining - 10 * Math.sin(Math.PI * remaining)
      return { transform: `translate(${x}px,${y}px) rotate(${angle}deg) scale(${1 - .19 * remaining})` }
    })
    move('.fwArrival', path, entry.travel)
    // A translucent point leads the fuller brush strokes. A long gap hides
    // both round caps until the pen actually reaches the beak.
    const strokes = svg.querySelectorAll<SVGPathElement>('.fwInk')
    const length = strokes[0].getTotalLength()
    strokes.forEach((ink, i) => {
      ink.style.strokeDasharray = `${length} ${2*length}`
      last = move(ink, [
        { strokeDashoffset: length + 1, easing: 'cubic-bezier(.28,.05,.46,.94)' },
        { strokeDashoffset: 0 },
      ], entry.inkDuration, entry.inkStart + i * entry.inkStep)
    })
  }
  last.onfinish = settle
  return () => {
    last.onfinish = null
    animations.forEach(track => track.cancel())
  }
}
