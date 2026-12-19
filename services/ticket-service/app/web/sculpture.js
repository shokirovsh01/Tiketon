// A twisted ribbon projected in perspective, drawn from back to front.
function drawSculpture(canvas,seed){
  const ctx=canvas.getContext('2d')
  const {sin,cos,PI}=Math
  const hue=222+(seed%5)*14
  const bg=ctx.createLinearGradient(0,0,900,680)
  bg.addColorStop(0,'#06134d')
  bg.addColorStop(.6,'hsl('+hue+' 89% 48%)')
  bg.addColorStop(1,'#271677')
  function draw(t){
    ctx.fillStyle=bg
    ctx.fillRect(0,0,900,680)
    const lines=[]
    const tilt=.52+.28*sin(t)
    for(let i=0;i<270;i++){
      const a=i*PI/135
      const twist=1.5*a+t
      const point=d=>{
        const radius=278+d*cos(twist)
        const x=radius*cos(a)
        const y=radius*sin(a)
        const z=d*sin(twist)+76*sin(3*a)
        const depth=y*sin(tilt)+z*cos(tilt)
        const scale=1170/(1120-depth)
        return [572+scale*(x+.32*y),345+scale*(y*cos(tilt)-z*sin(tilt)-.38*x),depth]
      }
      lines.push([point(-146),point(146),a])
    }
    lines.sort(([a,b],[c,d])=>a[2]+b[2]-c[2]-d[2])
    for(const [p,q,a] of lines){
      const shine=(1+sin(a*3+t*2))/2
      ctx.strokeStyle='hsla('+(hue-45+shine*95)+',100%,'+(48+shine*42)+'%,.92)'
      ctx.lineWidth=3.4+(p[2]+q[2])/280
      ctx.beginPath()
      ctx.moveTo(p[0],p[1])
      ctx.lineTo(q[0],q[1])
      ctx.stroke()
    }
  }
  draw(.8)
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  let last=0
  function frame(now){
    if(!canvas.isConnected)return
    if(now-last>55){
      const rect=canvas.getBoundingClientRect()
      if(rect.bottom>0 && rect.top<innerHeight)draw(.8+now*.00035)
      last=now
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
