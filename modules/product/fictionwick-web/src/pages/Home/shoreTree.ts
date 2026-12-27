// Each leaf spray grows on a twig. The tree bends at its forks, with a
// separate, faster response at the outer leaves. Keep the roots planted.
import type { Mood } from './scenePicker'

type Brush = CanvasRenderingContext2D
type Knot = [number, number, number] // joint x, y and girth
type Wind = (t: number, x: number) => number
const { cos, sin, PI } = Math
const palettes = {
  clear: {
    bark: ['#435061','#716053','#a57851','#d29b60','#ebc581','#fff2c3'],
    leaf: ['#186057','#1a7758','#3e904b','#75ac42','#a9ca48','#d5e45d','#f1ed89','#fff8c5'],
  },
  monet: {
    bark: ['#504678','#845f7d','#b6745d','#e39b55','#ffc877','#ffe5a0'],
    leaf: ['#165e93','#127c82','#319748','#6fb036','#aaca30','#d7df42','#ffe56a','#fff5b0'],
  },
  night: {
    bark: ['#111e4d','#243667','#344882','#5868a6','#6e9bca','#c6e8ff'],
    leaf: ['#0c2258','#123772','#105081','#006783','#118489','#389f99','#6ac2ae','#a2e2cc'],
  },
}

export function shoreTree(ctx: Brush, mood: Mood, wind: Wind) {
  let seed = 332
  const rnd = () => (seed=seed*16807%2147483647)/2147483647
  const { leaf, bark } = palettes[mood]
  const barkWidth = 3.8

  // Local space for one bough. A high-resolution brush atlas keeps the frame
  // cost proportional to the number of moving limbs, not the number of dabs.
  function paint(x:number, y:number, w:number, h:number, render:(c:Brush)=>void) {
    const tile = document.createElement('canvas')
    tile.width = w * 2
    tile.height = h * 2
    const c = tile.getContext('2d')!
    c.setTransform(2,0,0,2,-2*x,-2*y)
    c.lineCap = c.lineJoin = 'round'
    render(c)
    return () => ctx.drawImage(tile,x,y,w,h)
  }
  function dab(c:Brush,x:number,y:number,dx:number,dy:number,width:number,col:string) {
    c.lineWidth = width
    c.strokeStyle = col
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+dx,y+dy)
    c.stroke()
  }

  // Reveal the painting's own grass through the base of both wood tiles.
  // Cut the same sloping edge into each once, before the limbs start moving.
  function sinkIntoGrass(c:Brush) {
    c.globalCompositeOperation = 'destination-out'
    c.globalAlpha = 1
    const fade = c.createLinearGradient(-3,-10,1.8,6)
    fade.addColorStop(0,'transparent')
    fade.addColorStop(.45,'#0003')
    fade.addColorStop(1,'#000')
    c.fillStyle = fade
    c.fillRect(-50,-30,100,60)
    c.fillStyle = '#000'
    for(let i=0;i<26;i++){
      const x = -39 + i*2.8 + 2.3*sin(i*1.7)
      const y = 6 - .3*x, h = 14 + 5*sin(i*2.4) + 3*cos(i*1.6)
      const dx = h*(.64 + .26*cos(i*4))
      const width = (mood === 'monet' ? 5 : 2.6)*(.9+.46*sin(i*2))
      c.globalAlpha = .79+.2*cos(i*5)
      c.beginPath()
      c.moveTo(x,y)
      c.quadraticCurveTo(x+dx*.25,y-h*.65,x+dx,y-h)
      c.quadraticCurveTo(x+dx*.25+width,y-h*.65,x,y)
      c.fill()
    }
  }

  // Keep the grain running through the knots. The bark is made of continuous
  // tapered strands along a Catmull-Rom spine, then broken up with short marks.
  function limb(path: Knot[], grounded = false) {
    const xs = path.map(k=>k[0]), ys = path.map(k=>k[1])
    const pad = Math.ceil(Math.max(...path.map(k=>k[2]))*.7)+4
    return paint(Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)-Math.min(...xs)+pad*2,
      Math.max(...ys)-Math.min(...ys)+pad*2, c=>{
        const wide = path[0][2]>4
        const spine: Knot[] = []
        for(let i=1;i<path.length;i++){
          const a = path[i-2] ?? path[i-1], b=path[i-1], d=path[i], e=path[i+1] ?? d
          const steps=wide ? Math.ceil(Math.hypot(d[0]-b[0],d[1]-b[1])/3) : 2
          for(let n=0;n<steps;n++){
            const t=n/steps, u=1-t
            spine.push(b.map((v,j)=>v*u*u*(1+2*t)+d[j]*t*t*(3-2*t)
              +.43*(t*u*u*(d[j]-a[j])-t*t*u*(e[j]-v))) as Knot)
          }
        }
        spine.push(path.at(-1)!)
        const stations = spine.map(([x,y,d],i)=>{
          const a=spine[Math.max(i-1,0)], b=spine[Math.min(i+1,spine.length-1)]
          const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
          return {x,y,d,dx:sin(angle)*d,dy:-cos(angle)*d}
        })
        const grain = (start:number, length:number, f:number, w:number, shade:number) => {
          c.strokeStyle=bark[shade]
          c.beginPath()
          for (let j=start;j<=start+length && j<stations.length;j++){
            const {x,y,dx,dy}=stations[j]
            const q=f+.045*sin(.47*j+f*5)+.035*sin(.12*j-f*8)
            c.lineTo(x+q*dx,y+q*dy)
          }
          c.lineWidth=w
          c.stroke()
        }
        for(let i=1;i<spine.length;i++){
          const [x,y,d]=spine[i-1], [u,v,e]=spine[i]
          dab(c,x,y,u-x,v-y,(d+e)*.48,bark[0])
        }
        const sign=xs.at(-1)!<xs[0] ? -1 : 1
        for(let i=0;i<28;i++){
          const f=rnd()-.5
          grain(0,spine.length,sign*f*.85,wide ? 1.7 : .7,f>.25 ? 3 : f>0?2:1)
        }
        for(let k=0;k<stations.length*(wide ? 3 : 1);k++) {
          const i=Math.floor(rnd()*(stations.length-1)), f=rnd()-.5
          const {d}=stations[i]
          const tone=f>.24 ? (rnd()<.55 ? 4 : 2) : rnd()<.65 ? 0 : 2
          c.globalAlpha=.7+rnd()*.3
          grain(i,1+Math.floor(rnd()*5),sign*f,.44+rnd()*Math.min(barkWidth,d*.25),rnd()<.18?tone+1:tone)
        }
        if (grounded) sinkIntoGrass(c)
      })
  }

  // A pointed, two-colour brush mark. Model the sprays as overlapping
  // domes, lit from the upper left, with cool reflected light underneath.
  function spray(exposure:number) {
    return paint(-64,-55,128,102,c=>{
      const marks: {x:number;y:number;z:number;light:number;angle:number;size:number}[]=[]
      const spin = rnd()*2*PI
      for(let i=0;i<40;i++) {
        const a = i*2.4 + spin, r = Math.sqrt(i/40)*(.72+.43*rnd())
        const x=40*r*cos(a), y=27*r*sin(a), z=Math.sqrt(1-Math.min(1,r*r))
        const brightness=exposure+1.9*z-2.3*y/28-1.3*x/41+rnd()*2.35
        for(let n=0;n<11;n++){
          const u=rnd()*2*PI,d=Math.sqrt(rnd())
          const dx=cos(u)*d*10, dy=sin(u)*d*8
          marks.push({x:x+dx,y:y+dy,z:z+.22*rnd(),light:brightness-.11*dy-.055*dx+1.9*(rnd()-.5),
            angle:-.5+.4*cos(a)+.86*sin(u)+.6*(rnd()-.5),size:5+9*rnd()})
        }
      }
      marks.sort((a,b)=>a.z-b.z)
      for(const {x,y,angle,light,size} of marks) {
        const shade=Math.min(7,Math.max(0,Math.round(light)))
        const dx=size*cos(angle),dy=size*sin(angle)
        const fat=.32+.45*rnd()
        const u=x-dy*fat,v=y+dx*fat
        c.globalAlpha=.78+.2*rnd()
        c.fillStyle=leaf[shade]
        c.beginPath()
        c.moveTo(x-dx*.53,y-dy*.53)
        c.quadraticCurveTo(u,v,x+dx*.53,y+dy*.53)
        c.quadraticCurveTo(x+dy*.45,y-dx*.45,x-dx*.53,y-dy*.53)
        c.fill()
        if(rnd()>.67) dab(c,x-dx*.32,y-dy*.32,dx*.53,dy*.53,1.65,leaf[Math.min(7,shade+1)])
      }
    })
  }
  const sprays=Array.from({length:18},(_,i)=>spray((i%3-1)*1.45))

  // Each group of leaves has a position, volume and sun exposure. Paint
  // foliage back to front so the forks show through the gaps in the crown.
  type Shoot = [x:number, y:number, size:number, light:number]
  function branch(path:Knot[], tips:Shoot[], delay:number) {
    const wood=limb(path)
    const [x,y]=path[0]
    const [tx,ty]=path.at(-1)!
    const twigs=tips.map(([u,v,size,light])=>{
      const dx=u-tx,dy=v-ty
      const twig=limb([[0,0,3],[Math.round(dx*.54),Math.round(.38*dy),2],[dx,dy,1]])
      return {dx,dy,twig,size:size*.87,angle:rnd()*.82-.46,phase:rnd()*2*PI,
        leaves:sprays[3*Math.floor(rnd()*6)+light]}
    })
    return (t:number,rootX:number,size:number)=>{
      const force=wind(t-delay,rootX+size*tx)
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(.037*force+.009*sin(2.7*t+delay*13))
      ctx.translate(-x,-y)
      wood()
      ctx.translate(tx,ty)
      for(const {twig,phase} of twigs) {
        ctx.save()
        ctx.rotate(.075*force+.045*sin(3.2*t+phase))
        twig()
        ctx.restore()
      }
      for(const {dx,dy,leaves,size,angle,phase} of twigs) {
        const flutter=sin(3.2*t+phase)
        ctx.save()
        ctx.rotate(.075*force+.045*flutter)
        ctx.translate(dx,dy)
        ctx.rotate(angle+.08*force+.06*flutter)
        ctx.scale(size,size*(.94+.06*cos(phase+2.6*t)))
        leaves()
        ctx.restore()
      }
      ctx.restore()
    }
  }

  const root=limb([[-33,8,1],[-18,4,11],[-2,-5,27],[15,-6,14],[33,-11,1]],true)
  const trunk=limb([[0,-7,34],[-18,-45,27],[-30,-76,23],[-32,-105,20],
    [-29,-132,18],[-38,-162,15],[-59,-196,12],[-64,-220,9],[-50,-245,6],[-52,-281,2]],true)
  const rear=[
    branch([[-30,-110,12],[2,-144,10],[35,-171,6],[69,-183,3],[93,-206,2]],[
      [116,-244,1.12,1],[159,-231,1.08,2],[81,-213,1.01,0],[131,-205,.95,0],[186,-224,.61,1],[176,-205,.71,1],
    ],.41),
    branch([[-36,-153,10],[-64,-174,9],[-91,-194,5],[-131,-212,2]],[
      [-165,-238,.93,1],[-132,-244,1.18,0],[-114,-246,.9,0],[-134,-215,.64,1],
    ],.34),
    branch([[-61,-203,9],[-21,-232,7],[6,-256,5],[53,-266,3],[68,-279,2]],[
      [113,-289,.83,2],[94,-313,.68,1],[57,-280,1.04,1],[97,-273,.85,0],[48,-263,.76,0],
    ],.3),
    branch([[-57,-216,8],[-76,-249,7],[-79,-293,4],[-107,-307,2]],[
      [-155,-299,.96,1],[-119,-326,1.15,2],[-84,-354,.93,2],[-74,-303,1.26,1],[-114,-294,.84,0],[-91,-270,.7,0],
    ],.18),
  ]
  const front=[
    branch([[-32,-137,10],[-60,-150,8],[-102,-144,7],[-146,-151,5],[-171,-166,3],[-200,-170,2]],[
      [-235,-180,.88,2],[-210,-184,.97,2],[-187,-161,.79,0],[-154,-166,.81,1],[-247,-154,.64,1],[-269,-163,.42,1],
    ],.23),
    branch([[-38,-165,12],[-19,-199,9],[6,-207,6],[24,-232,3],[21,-241,2]],[
      [-19,-274,1.08,1],[15,-255,1.11,0],[17,-230,.84,1],[-36,-248,.98,2],[-6,-210,.65,0],
    ],.14),
    branch([[-50,-248,6],[-34,-281,4],[-35,-313,2]],[
      [-35,-317,1.12,1],[15,-308,1.15,1],[-41,-365,1.13,2],[-8,-351,.88,2],[43,-326,.82,1],[-15,-385,.6,2],
    ],.23),
    branch([[-65,-220,8],[-84,-246,7],[-122,-265,4],[-167,-266,2]],[
      [-195,-273,.92,2],[-177,-288,.99,2],[-135,-266,1.04,1],[-158,-241,.79,0],[-210,-242,.6,1],[-235,-249,.5,2],
    ],.12),
  ]
  return (t:number,x:number,y:number,size:number)=>{
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(size,size)
    root()
    ctx.save()
    ctx.rotate(.019*wind(t-.27,x))
    for(const draw of rear) draw(t,x,size)
    trunk()
    for(const draw of front) draw(t,x,size)
    ctx.restore()
    ctx.restore()
  }
}
