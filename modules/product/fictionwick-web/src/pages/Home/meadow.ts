import type { Mood } from './scenePicker'

const {sin,cos}=Math
type Stem = { x:number; y:number; size:number; tone:number; width:number; tilt:number; ear:boolean }
type Tuft = { x:number; delay:number; phase:number; stems:Stem[] }

// Coordinates of the grass line (x,y), and of the footpath (y,left,right).
// The path widens and doubles back differently in the portrait painting.
const landscape = {
  edge: [[0,644],[104,680],[230,710],[392,729],[620,758],[715,752],
    [828,731],[1020,697],[1200,658],[1380,618],[1520,580],[1672,539]],
  path: [[766,760,811],[780,800,919],[810,922,1062],[843,964,1104],
    [860,897,1104],[887,801,1072],[941,636,980]],
}
const portrait = {
  edge: [[0,1260],[90,1317],[179,1352],[314,1324],[538,1254],[750,1187],[887,1149]],
  path: [[1452,337,402],[1480,377,507],[1512,430,594],[1547,451,607],
    [1600,436,601],[1650,326,548],[1710,256,504],[1774,168,434]],
}

function interpolate(points:number[][], value:number, channel=1) {
  let i=1
  while(i<points.length-1 && value>points[i][0]) i++
  const a=points[i-1], b=points[i]
  const u=Math.max(0,Math.min(1,(value-a[0])/(b[0]-a[0])))
  return a[channel]+u*(b[channel]-a[channel])
}

// Sunlit edges, shadow greens and the moonlit sheen have different pigments.
// Pick the local value from a small copy of the actual painting once on load.
const pigments = {
  clear: ['#183b25','#355419','#658023','#96a435','#c6c753','#e3d878','#fff2ba'],
  monet: ['#124a60','#1b6b58','#598625','#a1ab22','#f3c832','#ffe568','#fff6c6'],
  night: ['#081c39','#0f3c45','#225655','#536e51','#8a9459','#b9b77d','#f6e1ae'],
}

export function meadow(ctx:CanvasRenderingContext2D, image:HTMLImageElement, tall:boolean, mood:Mood,
  wind:(t:number,x:number)=>number) {
  const {edge,path}=tall ? portrait : landscape
  const width = tall ? 887 : 1672, height = tall ? 1774 : 941
  const monet = mood==='monet'
  const swatch=document.createElement('canvas')
  const w=swatch.width=Math.ceil(width/8), h=swatch.height=Math.ceil(height/8)
  const sampler=swatch.getContext('2d')!
  sampler.drawImage(image,0,0,w,h)
  const pixels=sampler.getImageData(0,0,w,h).data
  let seed=1248163347
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const tufts:Tuft[]=[]
  function plant(x:number,y:number,length:number,near:number,depth:number,distant=false) {
    const p=4*(Math.min(h-1,Math.floor((y-length*.23)/8))*w+Math.min(w-1,Math.floor(x/8)))
    const r=pixels[p], g=pixels[p+1], b=pixels[p+2]
    // Let the painted flowers and the darker woody shrubs show through.
    if(r>g*1.22 || (b>g*.86 && r>197) || (g<62 && random()<.49)) return
    const value=(.3*r+.6*g+.1*b)/46
    const bend=.3+.51*random()
    const phase=6.28*random()
    const stems=Array.from({length:distant ? 2 : 3},()=>{
      const size=length*(.51+random()*.67)
      const tone=Math.min(6,Math.max(0,Math.round(value+3.8*random()-2)))
      return {x:x+random()*9-4, y:y+random()*6, size, tone,
        width:(distant ? 4 : monet ? 4.6 : 3.3)*(.68+.86*random())*(1-.33*near),
        tilt:bend+random()*.51-.25, ear:!distant && random()<.17 && tone>=2}
    })
    tufts.push({x, delay:depth*.003+.13*sin(x*.026+y*.05), phase, stems})
  }

  // Root each tuft at a fixed spot. Break up the spacing so neighbouring
  // tufts share a gust, but not their precise inclination or recovery time.
  const spacing=20
  for(let row=edge.at(-1)![1];row<height+35;row+=spacing) {
    for(let col=0;col<width;col+=spacing) {
      const x=col+random()*spacing, y=row+random()*spacing
      const depth=y-interpolate(edge,x)
      if(depth<0) continue
      const near=Math.min(1,depth/(tall?365:224))
      const length=(monet ? 27+35*near : 34+51*near)*(.67+.67*random())
      if(random()<.36*near) continue
      // Leave the winding path open, including space for tips on the left.
      if(y>path[0][0]-6) {
        const above=y-length*.78
        const left=Math.min(interpolate(path,y),interpolate(path,above)-length*.77)
        const right=Math.max(interpolate(path,y,2),interpolate(path,above,2))
        if(x>left && x<right+6) continue
      }
      plant(x,y,length,near,depth)
    }
  }

  // A second bank flanks the lighthouse. The shorter grass there catches
  // the wind a little earlier, with much less travel than the near hillside.
  const banks=tall ? [[8,144,1027,1004,31],[5,65,1300,1340,38]]
    : [[0,202,437,488,55],[0,254,520,562,52],[21,136,604,607,44],
        [328,487,518,555,26],[471,605,554,525,22],[630,695,526,537,11]]
  for(const [left,right,start,end,depth] of banks) {
    for(let y=0;y<depth;y+=10) for(let x=left;x<right;x+=10) {
      const ground=start+(end-start)*(x-left)/(right-left)
      plant(x+random()*9,ground+y+random()*9,9+random()*10,0,-160,true)
    }
  }

  const palette=pigments[mood]
  return (time:number)=>{
    const paths=palette.map(()=>new Path2D())
    for(const tuft of tufts) {
      const u=time-tuft.delay
      const force=wind(u,tuft.x)
      const sway=.29*force+.055*sin(3.2*u+tuft.phase)
      for(const {x,y,size,width,tilt,tone,ear} of tuft.stems) {
        // Stiff at the base, flexible at the tip. The leaning stem follows
        // an arc, so its length stays stable as its height changes.
        const angle=tilt+sway
        const dx=size*sin(angle), dy=size*cos(angle)
        const px=x+dx, py=y-dy, mx=x+dx*.31, my=y-dy*.66
        const blade=paths[tone]
        blade.moveTo(x,y)
        blade.quadraticCurveTo(mx-width*.5,my-width*.35,px,py)
        blade.quadraticCurveTo(mx+width*.5,my+width*.35,x,y)
        if(ear) {
          const tip=paths[Math.min(6,tone+2)]
          tip.moveTo(px,py)
          tip.quadraticCurveTo(px+dx*.09,py-dy*.14,px+dx*.23+2,py-dy*.18)
          tip.quadraticCurveTo(px+dx*.12+2,py-dy*.06,px,py)
        }
      }
    }
    ctx.save()
    ctx.globalAlpha=monet ? .39 : .48
    paths.forEach((path,i)=>{
      ctx.fillStyle=palette[i]
      ctx.fill(path)
    })
    ctx.restore()
  }
}
