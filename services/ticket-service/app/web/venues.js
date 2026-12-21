/* The two seated venues share the hall's pick targets and camera controls. */
function createVenue({T,scene,mesh,matte,neon,box,mode,V,reduced}){
  const cinema=mode==='cinema'
  const clockwork=[]
  const PI=Math.PI, TAU=2*PI
  const metal=new T.MeshStandardMaterial({color:0xffc775,metalness:.35,roughness:.32})
  const velvet=matte(0x861532), carbon=matte(0x0f1327), blue=matte(0x26385e)
  const brass=neon(0xffc784), cyan=neon(0x6ae6ff), ivory=matte(0xd2e4ef)
  const frame=matte(0x3b345d), glow=neon(0xfff5d3), rail=matte(0x546a92)
  const addLight=(x,y,z,color,power)=>{
    const lamp=new T.PointLight(color,power,18,1.6)
    lamp.position.set(x,y,z)
    scene.add(lamp)
    return lamp
  }
  function rod(a,b,r,m,p=scene){
    const start=V(...a),end=V(...b),d=end.clone().sub(start)
    const obj=mesh(new T.CylinderGeometry(r,r,d.length(),12),m,...start.lerp(end,.5).toArray(),p)
    obj.quaternion.setFromUnitVectors(V(0,1,0),d.normalize())
    return obj
  }
  function ring(x,y,z,r,t,m,horizontal=false){
    const obj=mesh(new T.TorusGeometry(r,t,8,60),m,x,y,z)
    if(horizontal)obj.rotation.x=PI/2
    return obj
  }
  function canvasMap(w,h,paint){
    const canvas=document.createElement('canvas')
    canvas.width=w; canvas.height=h
    const ctx=canvas.getContext('2d')
    paint(ctx,w,h)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    return {ctx,map,mat:new T.MeshBasicMaterial({map})}
  }
  function balls(coords,size,m){
    const geo=new T.SphereGeometry(size,8,6)
    const cluster=new T.InstancedMesh(geo,m,coords.length)
    const transform=new T.Matrix4()
    coords.forEach(([x,y,z],i)=>cluster.setMatrixAt(i,transform.makeTranslation(x,y,z)))
    scene.add(cluster)
  }
  const sideX=cinema?6.4:7.5
  const accent=cinema?neon(0x768bff):brass
  box(26,.2,30,carbon,0,-.22,3)
  box(26,.44,4,cinema?carbon:matte(0x562837),0,.06,-2.57)
  box(2*sideX,.07,.04,accent,0,.22,-.555)
  box(2*sideX+1,14,.3,carbon,0,5,-5)
  for(const sign of [-1,1]){
    box(.35,14,22,carbon,sign*(sideX+1),4,1)
    for(let i=0;i<7;i++){
      const z=-3.3+i*2.31
      if(cinema){
        box(.72,7.6,1.99,i%2?blue:frame,sign*(sideX+.59),3.5,z)
        box(.036,5.7,.042,accent,sign*(sideX+.21),3.7,z-.91)
        box(.25,3.2,.62,carbon,sign*(sideX+.13),3.2,z-.15)
        box(.07,.035,.51,cyan,sign*(sideX-.005),2,z-.13)
      }else{
        rod([sign*(sideX+.08),0,z],[sign*(sideX+.08),7,z],.18,metal)
        for(const y of [2.8,5.4]){
          box(1.28,.8,2.29,velvet,sign*(sideX+.22),y,z+1.12)
          box(1.34,.079,2.32,metal,sign*(sideX+.21),y+.4,z+1.12)
          box(1.34,.048,2.32,brass,sign*(sideX+.21),y-.4,z+1.12)
          balls(Array.from({length:7},(_,k)=>[sign*(sideX-.47),y,z+.12+k*.32]),.047,glow)
        }
      }
    }
    for(let r=0;r<6;r++){
      const z=.42+1.42*r,h=.32*r
      box(.76,.023,.058,accent,sign*(sideX-.7),h+.018,z-.61)
      box(.63,.025,.061,accent,sign*.39,h+.018,z-.61)
    }
  }
  if(cinema){
    // Original silent trailer. A moon eclipses a sunrise and the camera clears the rings.
    const w=1200,h=500
    const {ctx:c,map,mat}=canvasMap(w,h,()=>{})
    map.generateMipmaps=false;map.minFilter=T.LinearFilter
    box(12.42,5.56,.34,blue,0,3.26,-4.67)
    mesh(new T.PlaneGeometry(12.02,5.01),mat,0,3.26,-4.45)
    const stars=Array.from({length:620},(_,i)=>[i*139.23%w,Math.sin(i*i)*h/2+h/2,(i%3+1)*.57])
    let last=-1
    const spill=addLight(0,3,-2.9,0x5bafff,42)
    clockwork.push(t=>{
      const frame=Math.floor(t*26)
      if(frame===last)return
      last=frame
      const a=(t*.89)%TAU
      const x=630+Math.cos(a)*155,y=267+Math.sin(a)*29
      const g=c.createRadialGradient(x-65,y-45,9,x,y,622)
      ;['#fff3ca','#e58769','#65539b','#142653','#030619'].forEach((v,i)=>g.addColorStop(i/4,v))
      c.fillStyle=g;c.fillRect(0,0,w,h)
      for(const [u,v,r] of stars){
        c.globalAlpha=.48+.44*Math.sin(u+t)
        c.fillStyle='#fff';c.fillRect((u+t*12)%w,v,r,r)
      }
      c.globalAlpha=1
      c.save();c.translate(x,y);c.rotate(-.26)
      c.scale(1,.23)
      for(let i=0;i<20;i++){
        c.beginPath();c.arc(0,0,255+i*9,PI,TAU)
        c.strokeStyle='rgba(255,205,154,'+(.33+.25*Math.sin(i))+')';c.lineWidth=i%3?2:6;c.stroke()
      }
      c.restore()
      const moon=c.createRadialGradient(x+76,y+70,14,x+15,y+30,196)
      ;['#050920','#111335','#362346','#ffa977','#ffefbc'].forEach((v,i)=>moon.addColorStop([0,.7,.9,.98,1][i],v))
      c.fillStyle=moon;c.beginPath();c.arc(x,y,165,0,TAU);c.fill()
      c.save();c.translate(x,y);c.rotate(-.26);c.scale(1,.23)
      for(let i=0;i<20;i++){
        c.beginPath();c.arc(0,0,255+i*9,0,PI)
        c.strokeStyle='rgba(255,221,192,'+(.4+.29*Math.sin(i))+')';c.lineWidth=i%3?2:7;c.stroke()
      }
      c.restore()
      for(let k=0;k<3;k++){
        c.fillStyle=['#493a68','#242044','#0a1027'][k];c.beginPath();c.moveTo(0,h)
        for(let j=0;j<=w;j+=3){
          const v=j+t*(k+1)*10
          c.lineTo(j,h-106+k*38+Math.sin(v*.012+k)*24+Math.cos(v*.038+k)*8+Math.sin(v*.16)*3)
        }
        c.lineTo(w,h);c.fill()
      }
      c.fillStyle='white';c.textAlign='center'
      c.globalAlpha=reduced?1:Math.min(1,Math.max(0,1.6*Math.cos(a)+.52))
      c.font='600 53px Georgia';c.shadowColor='#000';c.shadowBlur=16
      c.fillText('З А   Г О Р И З О Н Т О М',w/2,269)
      c.font='bold 15px Arial';c.fillText('T I C K E T O N     /     O R I G I N A L S',w/2,313)
      c.globalAlpha=1;c.shadowBlur=0
      spill.intensity=41+11*Math.sin(a);map.needsUpdate=true
    })
  }else{
    const backdrop=canvasMap(1000,500,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'#0a1641');g.addColorStop(.62,'#743979');g.addColorStop(1,'#f8945a')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      c.fillStyle='#ffe4a2'
      for(let i=0;i<480;i++)c.fillRect(i*71.28%w,Math.sin(i*2.6)**2*400,2,2)
      c.shadowBlur=26;c.shadowColor='#ffba6b';c.beginPath();c.arc(512,193,102,0,TAU);c.fill()
      c.shadowBlur=0
      for(let i=0;i<14;i++){
        const x=i*85, y=h-105-Math.sin(i*6.9)**2*82
        c.fillStyle='#181337';c.fillRect(x-51,y,106,h-y)
        c.beginPath();c.moveTo(x-50,y);c.bezierCurveTo(x-57,y-57,x-4,y-42,x,y-103)
        c.bezierCurveTo(x+5,y-42,x+55,y-57,x+50,y);c.fill()
        c.fillStyle='#ffc266'
        for(let j=0;j<4;j++)c.fillRect(x-37+j*19,y+16,8,32)
      }
    })
    mesh(new T.PlaneGeometry(12,6),backdrop.mat,0,3.25,-4.64)
    const curtains=[]
    for(const side of [-1,1]){
      const panel=new T.Group();scene.add(panel);curtains.push(panel)
      for(let i=0;i<16;i++){
        rod([side*i*.46,.33,0],[side*i*.46,6.72,0],.32,i%2?velvet:matte(0xb8173a),panel)
        box(.51,.085,.67,metal,side*i*.46,.53,0,panel)
      }
      for(const q of [5.96,6.83]){
        rod([side*q,.18,-2.16],[side*q,7.22,-2.16],.31,metal)
        for(const y of [.51,.81,5.94,6.21])ring(side*q,y,-2.16,.35,.08,brass,true)
      }
    }
    for(let i=-3;i<=3;i++){
      const drape=mesh(new T.SphereGeometry(1,22,14),velvet,i*1.88,6.71,-2.5)
      drape.scale.set(1.49,.91,.39)
    }
    box(14,.18,.48,metal,0,7.11,-2.29)
    balls(Array.from({length:49},(_,i)=>[-6.6+i*.275,7.12,-2.02]),.056,glow)
    for(let n=0;n<3;n++){
      const r=.48+n*.32,y=7+n*.39
      ring(0,y,1,r,.041,metal,true)
      balls(Array.from({length:20},(_,i)=>[Math.sin(i*PI/10)*r,y-.12,1+Math.cos(i*PI/10)*r]),.081,glow)
    }
    addLight(0,6,1,0xffc579,60)
    let start
    clockwork.push(t=>{
      start??=t
      const u=reduced?1:Math.min(1,(t-start)/1.68)
      curtains.forEach((p,i)=>{
        p.position.set((i?1:-1)*(.12+4.53*u*u*(3-2*u)),0,-3.29)
        p.scale.x=1-u*.53
      })
    })
  }
  return {
    animate(t){for(const fn of clockwork)fn(t)},
    camera(dst,look,s,preview,aspect){
      if(preview&&s){
        dst.set(s.x,s.h+1.48,s.z-.05)
        look.set(0,3.21,-4.48)
        return Math.min(105,Math.max(68,85/aspect))
      }
      const pad=Math.max(0,(cinema?11.1:13.9)/aspect-11)
      dst.set(0,10.44+pad*.56,17.44+pad*.86)
      look.set(0,1.55,1.48)
      return 47
    }
  }
}
