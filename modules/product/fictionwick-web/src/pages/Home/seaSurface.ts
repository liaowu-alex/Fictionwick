import type { Mood } from './scenePicker'

// Trace the bay in the same coordinates as the lighthouse and meadow.
// The mask stops short of the rocks so even the brightest crests stay offshore.
const shore = {
  wide: 'M380 464 H603 L600 487 L490 473 L442 489 Z ' +
    'M648 464 L880 462 L924 449 L1040 442 H1690 V501 ' +
    'Q1490 577 1360 609 L1180 637 L1035 665 L869 700 L725 713 L607 732 ' +
    'L326 697 L474 675 L535 674 L493 655 L461 637 L586 621 L743 599 ' +
    'L873 587 L874 576 L792 559 L750 533 L688 507 L651 495 Z',
  tall: 'M64 917 L409 914 L460 904 L910 898 V1085 L750 1154 L563 1197 ' +
    'L388 1285 L232 1303 L-20 1250 V1217 L171 1195 L101 1176 L70 1154 ' +
    'L178 1142 L229 1120 L349 1105 L425 1087 L423 1075 L332 1059 ' +
    'L289 1022 L220 982 L210 929 H157 L154 962 Z',
}

// Plane waves reach the headland at slightly different angles. Long swells
// travel faster than short wind ripples (deep water dispersion, g = 9.81).
const waves = [
  // wavelength in metres, direction in radians from the shore normal
  [12.4, -.23], [7.3, .41], [4.8, -.68], [3.15, .19], [1.86, -.44], [1.22, .97],
].map(([length,angle])=>({
  x:Math.sin(angle)/length, z:Math.cos(angle)/length,
  frequency:Math.sqrt(9.81/(2*Math.PI*length)),
}))
const cycle = 4096
const wrap = cycle-1
const cosine = Float32Array.from({length:cycle},(_,i)=>Math.cos(i*2*Math.PI/cycle))

export function seaSurface(ctx:CanvasRenderingContext2D, tall:boolean, mood:Mood) {
  const night=mood==='night'
  const [left,top,width,height] = tall ? [0,896,887,420] : [320,438,1352,300]
  const sunX = tall ? (night ? 374 : 444) : (night ? 926 : 1100)
  const plane = document.createElement('canvas')
  // Retain vertical detail for the thin distant ripples. The longer axis
  // of a painted stroke needs fewer samples, especially on narrow phones.
  const w = plane.width = Math.ceil(width/2)
  const h = plane.height = height
  const c = plane.getContext('2d')!
  c.setTransform(w/width,0,0,1,-left*w/width,-top)
  const bay=new Path2D(tall ? shore.tall : shore.wide)
  c.fill(bay)
  // Fade the last few metres inside the shore, never blur across it.
  c.globalCompositeOperation='destination-out'
  c.lineJoin='round'
  for (const thickness of [24,18,12,8,4,2]) {
    c.lineWidth=thickness
    c.globalAlpha=4/(thickness+4)
    c.stroke(bay)
  }
  const frame=c.getImageData(0,0,w,h)
  const pixels=frame.data
  const wet=new Uint32Array(w*h)
  const reflection=new Float32Array(w*h)
  const weight=new Float32Array(w*h)
  const phases=waves.map(()=>new Uint16Array(w*h))
  let count=0
  for(let y=0;y<h;y++) {
    // Back-project each wet pixel to its fixed position on the water plane.
    // Projected wavelengths shorten and pack together towards the horizon.
    const scale=.43+.57*y/h
    const z=y/(.43*scale*7)
    for(let x=0;x<w;x++) {
      const p=4*(y*w+x)
      const coverage=pixels[p+3]/255
      if(!coverage) continue
      const dx=left+x*width/w - sunX
      const u=dx/(scale*26)
      wet[count]=p
      weight[count]=coverage*Math.min(1,.28+y/82)
      reflection[count]=1/(1+(dx/(night?76:118))**2)
      // Wind crosses the incoming swell. Small variations in depth break
      // up the parallel crests as they wrap around the headland.
      const drift=.66*Math.sin(u*.19+z*.14)+.38*Math.sin(u*.47-z*.21)
        +.17*Math.cos(u*.91+z*.52)
      for(let i=0;i<waves.length;i++) {
        const wave=waves[i]
        phases[i][count]=cycle*(wave.x*u+wave.z*(z+drift)+i*.27)
      }
      count++
    }
  }
  const [a,b,cross,d,e,f]=phases
  const [r,g,blue]=night ? [8,32,72] : mood==='clear' ? [23,103,124] : [5,67,146]
  const [lr,lg,lb]=night ? [123,185,228] : [157,244,239]
  return (t:number)=>{
    // Shade the moving facets. The two broad swells drive bands of cool
    // and warm colour. Only short ripples facing the light catch a glint.
    const [ta,tb,tc,td,te,tf]=waves.map(w=>Math.round(t*w.frequency*cycle))
    for(let i=0;i<count;i++) {
      const swell=.55*cosine[(a[i]-ta)&wrap]+.44*cosine[(b[i]-tb)&wrap]
      const chop=.38*cosine[(cross[i]-tc)&wrap]+.46*cosine[(d[i]-td)&wrap]
      const detail=.42*cosine[(e[i]-te)&wrap]+.32*cosine[(f[i]-tf)&wrap]
      const face=swell+chop+detail*.55
      const glint=Math.max(0,face*.65+detail-.57)
      const sun=reflection[i]
      const shine=Math.min(1,glint*glint*(.92+sun*2.5))
      const p=wet[i]
      if(face>0) {
        pixels[p]=lr+(255-lr)*shine
        pixels[p+1]=lg+(247-lg)*shine
        pixels[p+2]=lb-25*shine
        pixels[p+3]=weight[i]*(face*(night ? 36 : 56)+shine*186)
      } else {
        pixels[p]=r
        pixels[p+1]=g
        pixels[p+2]=blue
        pixels[p+3]=-face*weight[i]*(63+sun*34)
      }
    }
    c.putImageData(frame,0,0)
    ctx.drawImage(plane,left,top,width,height)
  }
}
