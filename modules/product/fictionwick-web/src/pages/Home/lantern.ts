// The two night paintings have different lantern rooms. These coordinates
// stay attached to the painted windows even when the scene is cropped.
export function lantern(ctx:CanvasRenderingContext2D, tall:boolean, random:()=>number) {
  const [x,y] = tall ? [184,959] : [626,475]
  const stars=Array.from({length:70},()=>({x:random()*(tall?887:1672),
    y:(.19+.19*random())*(tall?1774:941),phase:random()*6,r:random()+.5}))

  const halo=ctx.createRadialGradient(0,0,0,0,0,1)
  halo.addColorStop(0,'#fffed7')
  halo.addColorStop(.07,'#ffe38bf5')
  halo.addColorStop(.19,'#ffbd57a8')
  halo.addColorStop(.45,'#ff983743')
  halo.addColorStop(1,'#ff963900')
  const flare=ctx.createRadialGradient(0,0,0,0,0,1)
  flare.addColorStop(0,'#fffff4')
  flare.addColorStop(.2,'#fff6c3ce')
  flare.addColorStop(1,'#ffd37700')

  function glow(fill:CanvasGradient, width:number, height:number, alpha:number) {
    ctx.save()
    ctx.scale(width,height)
    ctx.globalAlpha=alpha
    ctx.fillStyle=fill
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }

  return (t:number) => {
    ctx.save()
    ctx.fillStyle='#fff5da'
    for (const star of stars) {
      ctx.globalAlpha=.45*(.5+.5*Math.sin(star.phase+t*(star.r+.2)))**3
      ctx.fillRect(star.x,star.y,star.r,star.r)
    }
    ctx.translate(x,y)
    if (tall) ctx.scale(1.45,1.45)
    // The painted window is already lit. Make the air around it brighten
    // first, with a shorter glint as the rotating lens faces the viewer.
    const angle=(t-1.3)*Math.PI/2
    const light=(.5+.5*Math.cos(angle))**4
    const radius=20+light*60
    glow(halo,radius,radius,.23+.77*light)
    ctx.translate(Math.sin(angle)*2,0)
    glow(flare,10+light*4,5+light*3,.38+.62*light)
    glow(flare,70,3.6,.82*light**3)
    ctx.restore()
  }
}
