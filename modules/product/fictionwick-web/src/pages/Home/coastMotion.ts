import { lantern } from './lantern'
import { meadow } from './meadow'
import { seaSurface } from './seaSurface'
import { shoreTree } from './shoreTree'
import type { Mood } from './scenePicker'

// All layers share the painting's coordinates, from the waves in the bay
// to the moving crown. Wind rolls down the hill and through the near grass.
const {sin, cos} = Math
function smooth(x:number) {
  const t = Math.min(1, Math.max(0,x))
  return t*t*(3-2*t)
}
export function wind(t:number,x:number) {
  const u = t - (x-1300)*.0025
  const gust = Math.max(0,cos(u*.95-1.2))**4
  return .75*sin(u*1.86-.7) + .24*sin(u*3.45+1.5) + .12*sin(u*5.3) + .78*gust
}

// Project two passing cloud banks onto the ground. Their shadows
// compress towards the horizon, leaving the masthead in open sky.
function sunlight(tall:boolean, mood:Mood) {
  const night = mood === 'night'
  // A broad penumbra keeps the painted colours visible in open shade.
  const [r,g,b,shadow] = night ? [8,17,46,44] : [30,60,108,58]
  const [warmR,warmG,warmB,glow] = night ? [106,131,229,12] : [255,226,128,20]
  const plane = document.createElement('canvas')
  const w = plane.width = tall ? 112 : 216
  const h = plane.height = tall ? 210 : 130
  const c = plane.getContext('2d')!
  const map = c.createImageData(w,h)
  const phase = new Float32Array(w*h), distance = new Float32Array(w*h)
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const k=j*w+i, u=i/w, v=j/h
    const x=tall ? .22+u*.64 : u, y=tall ? (v-.52)*1.4+.48 : v
    const z = Math.sqrt(Math.max(0,y-.26))
    const eddy = .32*sin(x*6-z*10)+.17*cos(z*14+x*10)+.08*sin(x*15-z*18)
    phase[k] = 6.4*x + 5.2*z + eddy
    distance[k] = smooth((y-.27)/.5)
  }
  return (t:number) => {
    const pixels=map.data
    for(let k=0;k<phase.length;k++) {
      const u=phase[k]
      const sun = .74*sin(.64*t-u) + .22*sin(.83*t-1.4*u+.4) + .25*cos(t*.48-.38)
      const lit = smooth(.5+sun*.45), p=4*k
      pixels[p]=r+(warmR-r)*lit
      pixels[p+1]=g+(warmG-g)*lit
      pixels[p+2]=b+(warmB-b)*lit
      pixels[p+3]=distance[k]*(shadow*(1-lit)**2 + glow*lit*lit)
    }
    c.putImageData(map,0,0)
    return plane
  }
}

export function animateCoast(canvas:HTMLCanvasElement,image:HTMLImageElement,tall:boolean,mood:Mood,still:boolean) {
  const ctx=canvas.getContext('2d')
  if (!ctx) return
  const width = tall ? 887 : 1672, height = tall ? 1774 : 941
  const night=mood==='night'
  // Keep the original grass and stars independent of the foliage.
  let seed = 1248163347
  const random = () => (seed=seed*16807%2147483647)/2147483647
  ctx.resetTransform()
  const tree=shoreTree(ctx,mood,wind)
  const grass=meadow(ctx,image,tall,mood,wind), water=seaSurface(ctx,tall,mood)
  const light=sunlight(tall,mood)
  const beacon=night ? lantern(ctx,tall,random) : null
  const rootX=tall ? 660 : 1292, rootY=tall ? 1256 : 658
  const size=tall ? .97 : 1
  let request=0, last=0, time=0
  function draw() {
    if (!ctx) return
    ctx.clearRect(0,0,width,height)
    water(time)
    ctx.save()
    ctx.translate(rootX,rootY)
    ctx.rotate(tall ? -.34 : -.25)
    ctx.scale(size*2.8,size*.49)
    const shadow=ctx.createRadialGradient(0,0,0,0,0,47)
    const shade=night ? '#080f34' : mood==='clear' ? '#233821' : '#114960'
    shadow.addColorStop(0,shade+'8c')
    shadow.addColorStop(.47,shade+'42')
    shadow.addColorStop(1,shade+'00')
    ctx.fillStyle=shadow
    ctx.fillRect(-47,-47,94,94)
    ctx.restore()
    tree(time,rootX,rootY,size)
    grass(time)
    ctx.drawImage(light(time),0,0,width,height)
    beacon?.(time)
  }
  const resize = (force=false) => {
    const density = Math.min(devicePixelRatio,1.6,Math.sqrt(2000000/(canvas.clientWidth*canvas.clientHeight||1)))
    const w=Math.round(canvas.clientWidth*density), h=Math.round(canvas.clientHeight*density)
    if(!force && canvas.width===w && canvas.height===h) return
    canvas.width=w
    canvas.height=h
    ctx.setTransform(w/width,0,0,h/height,0,0)
    draw()
  }
  const frame = (now:number) => {
    request = requestAnimationFrame(frame)
    if(now-last < 32) return
    if(last) time += Math.min(.15,(now-last)/1000)
    last=now
    draw()
  }
  function visibility() {
    cancelAnimationFrame(request)
    last=0
    if(!document.hidden && !still) request=requestAnimationFrame(frame)
  }
  const observer=new ResizeObserver(()=>resize())
  observer.observe(canvas)
  resize(true)
  document.addEventListener('visibilitychange',visibility)
  visibility()
  return () => {
    observer.disconnect()
    document.removeEventListener('visibilitychange',visibility)
    cancelAnimationFrame(request)
  }
}
