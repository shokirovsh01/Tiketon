/* Ticketon concert hall. Coordinates in metres, with the audience facing -Z. */
function createStage(canvas,busy,choose,mode,width,event={},onExterior=()=>{}){
  const T=THREE,vip=mode==='private',flying=vip||mode==='flight'
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(48,1,.08,mode==='rail'||mode==='bus'?265:95)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  scene.background=new T.Color(0x060615)
  scene.fog=new T.FogExp2(0x0e0927,.017)
  const V=(...args)=>new T.Vector3(...args)
  const matte=color=>new T.MeshStandardMaterial({color,roughness:.58})
  const neon=color=>new T.MeshBasicMaterial({color})
  function mesh(geo,mat,x,y,z,parent=scene){
    const obj=new T.Mesh(geo,mat)
    obj.position.set(x,y,z)
    parent.add(obj)
    return obj
  }
  const cube=new T.BoxGeometry()
  function box(w,h,d,mat,x,y,z,parent){
    const obj=mesh(cube,mat,x,y,z,parent)
    obj.scale.set(w,h,d)
    return obj
  }
  function light(color,power,x,y,z){
    const l=new T.PointLight(color,power,24,1.5)
    l.position.set(x,y,z)
    scene.add(l)
  }
  scene.add(new T.HemisphereLight(0xebe7ff,0x5036ac,1.45))
  light(0xff468b,70,0,5,-4)
  light(0x997aff,80,0,9,4)
  for(const side of [-1,1])light(0x416cff,45,side*7,4,3)
  const ink=matte(0x100e24),trim=matte(0x2a2445),dark=matte(0x171427)
  const edge=neon(0xffb0b5),lilac=neon(0x8b7eff),blue=neon(0x4239a0)
  const beams=[]
  const bus=mode==='bus',rail=mode==='rail',ground=bus||rail
  const venue=['cinema','opera'].includes(mode)?createVenue({T,scene,mesh,matte,neon,box,mode,V,reduced}):null
  const vehicle=bus?createCoach({T,scene,mesh,matte,neon,box,V,event}):!venue&&mode!=='jazz'?createTransport({T,scene,mesh,matte,neon,box,mode,V}):null
  if(!vehicle&&!venue){
  const screen=document.createElement('canvas')
  screen.width=1600;screen.height=640
  const ctx=screen.getContext('2d')
  const sky=ctx.createRadialGradient(800,375,15,800,320,795)
  ;['#ffba81','#ff4665','#981679','#381487','#0a0835'].forEach((c,i)=>sky.addColorStop(i/4,c))
  ctx.fillStyle=sky;ctx.fillRect(0,0,1600,640)
  for(let i=0;i<1100;i++){
    ctx.fillStyle='rgba(250,211,255,'+Math.random()*.8+')'
    ctx.fillRect(Math.random()*1600,Math.random()*550,2,2)
  }
  for(let i=0;i<15;i++){
    ctx.strokeStyle='rgba(255,181,219,.34)'
    ctx.beginPath();ctx.arc(800,337,238+i*19,0,Math.PI*2);ctx.stroke()
  }
  const sun=ctx.createLinearGradient(0,90,0,450)
  sun.addColorStop(0,'#fff7ba');sun.addColorStop(.45,'#ffac59');sun.addColorStop(1,'#ff2475')
  ctx.fillStyle=sun;ctx.beginPath();ctx.arc(800,327,219,0,7);ctx.fill()
  for(let n=0;n<42;n++){
    ctx.beginPath()
    for(let x=0;x<=1600;x+=4){
      const y=395+Math.sin(x*.009+n*.05)*45+80*Math.cos(x*.005)+n*6
      ctx.lineTo(x,y)
    }
    ctx.lineTo(1600,650);ctx.lineTo(0,650)
    ctx.fillStyle='#190c4a';ctx.fill()
    ctx.strokeStyle='hsl('+(290-n)+',90%,'+(69-n)+ '%)';ctx.lineWidth=1.8;ctx.stroke()
  }
  ctx.fillStyle='white';ctx.textAlign='center';ctx.shadowColor='#280039';ctx.shadowBlur=26
  ctx.font='italic bold 212px Georgia';ctx.fillText('Jazz Nights',800,369)
  ctx.font='bold 29px Arial';ctx.fillText('T I C K E T O N     ×     L I V E',800,444)
  const texture=new T.CanvasTexture(screen)
  texture.colorSpace=T.SRGBColorSpace
  mesh(new T.PlaneGeometry(13,5.2),new T.MeshBasicMaterial({map:texture}),0,3.35,-5.4)
  box(20,1,5,ink,0,-.03,-3.45)
  box(20,.045,.05,edge,0,.44,-.93)
  box(20,.055,.05,blue,0,.16,-.93)
  box(28,15,.2,ink,0,5,-5.7)
  box(22,.3,25,ink,0,-.21,5)
  // A small jazz ensemble on the stage.
  const brass=new T.MeshStandardMaterial({color:0xffbe58,metalness:.36,roughness:.26,emissive:0x673511})
  const steel=matte(0xaba7c0), ivory=matte(0xffeee4)
  function tube(r,h,mat,x,y,z){
    return mesh(new T.CylinderGeometry(r,r,h,22),mat,x,y,z)
  }
  function stand(x,z,height){
    tube(.024,height,steel,x,.48+height/2,z)
    tube(.22,.04,ink,x,.5,z)
  }
  stand(0,-1.8,1.61)
  tube(.055,.25,steel,0,2.12,-1.8).rotation.z=1.2
  mesh(new T.SphereGeometry(.086,14,10),ink,-.12,2.16,-1.8)
  const piano=new T.Group()
  scene.add(piano)
  piano.position.set(-3.6,.48,-2.9)
  piano.rotation.y=.42
  box(2.5,.42,1.25,ink,0,.92,0,piano)
  box(1.32,.42,.96,ink,-.59,.92,-1,piano)
  for(const [x,z] of [[-1,.44],[1,.44],[-.6,-1.1]]){
    box(.105,.8,.105,ink,x,.4,z,piano)
    box(.11,.07,.11,brass,x,.06,z,piano)
  }
  box(2.46,.07,1.4,ink,-.16,1.63,0,piano).rotation.z=.39
  box(.04,.81,.04,brass,.55,1.53,.52,piano)
  for(let k=0;k<36;k++){
    box(.06,.04,.24,ivory,k*.063-1.1,.94,.72,piano)
    if(![2,6].includes(k%7))box(.03,.05,.12,ink,k*.063-1.07,.98,.68,piano)
  }
  tube(.55,.5,ink,3.3,1.05,-2.9).rotation.x=Math.PI/2
  tube(.48,.03,ivory,3.3,1.05,-2.63).rotation.x=Math.PI/2
  for(const x of [2.79,3.8,4.3]){
    stand(x,-3.2,1.07)
    tube(.3,.33,brass,x,1.54,-3.2)
    tube(.31,.05,steel,x,1.73,-3.2)
  }
  for(const x of [2.2,4.6]){
    stand(x,-3.56,1.78)
    tube(.48,.035,brass,x,2.28,-3.56).rotation.z=x>4?.16:-.16
  }
  for(const side of [-1,1]){
    box(.4,14,30,ink,side*10,5,5)
    for(let i=0;i<18;i++){
      box(.45,10,.6,trim,side*9.9,3,i-5)
      box(.02,.045,.46,lilac,side*9.65,1+i*.14,i-5)
    }
    for(let i=0;i<9;i++){
      const x=side*(6.7+i*.32)
      box(.09,5-i*.24,.15,i%2?blue:lilac,x,3,-5.2)
    }
    for(let i=0;i<3;i++){
      box(.75,.62,.7,dark,side*6.9,.8+i*.62,-2.2)
      mesh(new T.CircleGeometry(.24,28),ink,side*6.9,.8+i*.62,-1.84)
    }
    for(let i=0;i<3;i++){
      const geo=new T.ConeGeometry(1.35,1,30,1,true)
      geo.translate(0,-.5,0)
      const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{tint:{value:new T.Color(i===1?0xff62b1:0x9784ff)}},
        vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 v; uniform vec3 tint;void main(){gl_FragColor=vec4(tint,0.58*pow(v.y,1.4));}'
      })
      const b=mesh(geo,mat,side*(3.8+i*2.1),6.4,-4.7)
      beams.push({b,i,side})
      mesh(new T.SphereGeometry(.13,12,10),neon(0xfffaff),...b.position.toArray())
    }
  }
  }
  // Reusable bevelled upholstery, separate cushions and armrests.
  function cushion(w,h,d,r){
    const s=new T.Shape()
    const x=w/2,y=h/2
    s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r)
    s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(-x+r,y)
    s.quadraticCurveTo(-x,y,-x,y-r);s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y)
    return new T.ExtrudeGeometry(s,{depth:d,bevelSize:.038,bevelThickness:.04,bevelSegments:3,curveSegments:4}).center()
  }
  const back=cushion(.83,.78,.14,.14),pad=cushion(.8,.69,.1,.1)
  const seats=[],targets=[],floor=matte(0x171329)
  const colors=[matte(0x6553d1),matte(0x25243d),matte(0xc6fb49),matte(0xb6aaff)]
  const piping=[neon(0xb2a2ff),neon(0x4a4867),neon(0xeaff90),neon(0xffffff)]
  if(venue){
    colors[0].color.setHex(mode==='opera'?0xd5183d:0x8252ef)
    piping[0].color.setHex(mode==='opera'?0xffcb81:0xcabcff)
  }
  if(vehicle)colors[0].color.setHex(vip?0xe7c087:flying?0x902457:0x16bca1)
  colors[2].emissive.setHex(0x6d9308)
  for(let row=1;row<=(vip?4:6);row++){
    const z=vip?(row-2.5)*2.7:vehicle||bus?(row-3.5)*1.85:(row-1)*1.42+.42,h=vehicle||bus?0:(row-1)*.32
    if(!vehicle&&!bus)box(20,h+.12,1.42,floor,0,h/2-.06,z)
    if(!vehicle&&!venue)for(const side of [-1,1]){
      box(.78,.022,.036,edge,side*3.72,h+.015,z-.65)
      box(.08,.025,1.42,blue,side*7.95,h+.02,z)
    }
    for(let n=1;n<=width;n++){
      const x=vehicle||bus||venue?(n-(width+1)/2)*1.1+(n<=width/2?-.47:.47):(n-6.5)*1.08+(n<4?-.95:n>9?.95:0)
      const id=row+'-'+n
      const group=new T.Group()
      if(vip)group.scale.set(1.36,1.04,1.28)
      group.position.set(x,h,z)
      const parent=vehicle?.cabin||scene
      parent.add(group)
      const shell=mesh(back,colors[0],0,.91,.34,group)
      shell.rotation.x=.13
      const seat=mesh(pad,colors[0],0,.48,-.09,group)
      seat.rotation.x=-Math.PI/2
      box(.57,.4,.45,ink,0,.21,.08,group)
      for(const s of [-1,1])box(.105,.19,.81,trim,s*.47,.655,0,group)
      const line=box(.58,.027,.023,lilac,0,1.15,.469,group)
      if(vehicle||bus){
        box(.65,.19,.28,matte(0xe7eefe),0,1.34,.403,group)
        box(.64,.37,.042,ink,0,.89,.49,group)
        box(.56,.29,.048,neon(vip?0x977544:flying?0x72153d:0x377c80),0,.895,.50,group)
      }
      const hit=box(1,1.39,1.17,ink,0,.7,0,group)
      hit.visible=false
      hit.userData.id=id
      targets.push(hit)
      seats.push({id,shell,seat,line,x,h,z})
    }
  }
  let selected='',groupSeats=new Set(),hover='',preview=false,paused=false
  function repaint(){
    for(const s of seats){
      const index=busy.has(s.id)?1:groupSeats.has(s.id)?2:s.id===hover?3:0
      s.shell.material=s.seat.material=colors[index]
      s.line.material=piping[index]
    }
  }
  const destination=V(),target=V(),focus=V(0,2,1)
  const pointer=new T.Vector2(),ray=new T.Raycaster()
  let fov=48,dirty=true
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    configure()
  }
  function configure(){
    const s=seats.find(x=>x.id===selected)
    if(venue){
      fov=venue.camera(destination,target,s,preview,camera.aspect)
    }else if(vehicle){
      fov=vehicle.camera(destination,target,s,preview,camera.aspect)
    }else if(preview&&s){
      destination.set(s.x,s.h+1.46,s.z-.04)
      target.set(0,3.1,-5.4)
      fov=Math.min(110,Math.max(66,82/camera.aspect))
    }else{
      const extra=Math.max(0,15.7/camera.aspect-10)
      destination.set(0,11+extra*.79,16+extra*.85)
      target.set(0,camera.aspect<.85?2:1.12,1.45)
      fov=camera.aspect<.85?48:52
    }
    dirty=true
  }
  resize()
  camera.position.copy(destination)
  let intro=Boolean(vehicle&&!reduced&&camera.aspect>.92)
  function approach(){
    if(flying){
      camera.position.set(-27,9,-42)
      focus.set(0,0,0)
    }else{
      camera.position.set(-15,4,-21)
      focus.set(0,0,-4)
    }
  }
  if(intro)approach()
  else if(!reduced){camera.position.x-=2;camera.position.y+=3.8;camera.position.z+=2}
  window.addEventListener('resize',resize)
  function pick(e){
    if(intro||orbit)return ''
    const rect=canvas.getBoundingClientRect()
    pointer.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height)
    ray.setFromCamera(pointer,camera)
    return ray.intersectObjects(targets,false)[0]?.object.userData.id||''
  }
  let anchor, yaw=0,pitch=0, orbit=false,angleX=0,angleY=0
  canvas.onpointerdown=e=>{
    if(!preview&&!orbit)return
    canvas.setPointerCapture(e.pointerId)
    anchor=[e.clientX,e.clientY,orbit?angleX:yaw,orbit?angleY:pitch]
    canvas.style.cursor='grabbing'
  }
  canvas.onlostpointercapture=()=>{anchor=null;canvas.style.cursor=preview||orbit?'grab':'default'}
  canvas.onpointermove=e=>{
    if(orbit){
      if(anchor){
        angleX=anchor[2]+(e.clientX-anchor[0])*.006
        angleY=T.MathUtils.clamp(anchor[3]+(e.clientY-anchor[1])*.004,ground?.055:-.25,1.25)
        dirty=true
      }
      return
    }
    if(preview){
      if(anchor){
        yaw=T.MathUtils.clamp(anchor[2]+(e.clientX-anchor[0])*.003,-1.25,1.25)
        pitch=T.MathUtils.clamp(anchor[3]+(e.clientY-anchor[1])*.003,-.6,.6)
        dirty=true
      }
      return
    }
    const id=pick(e)
    if(hover!==id){
      hover=id;repaint();dirty=true
      canvas.style.cursor=!id?'default':busy.has(id)?'not-allowed':'pointer'
      canvas.title=id?seatText(id)+(busy.has(id)?' · Занято':''):''
    }
  }
  canvas.onpointerleave=()=>{hover='';repaint();dirty=true}
  canvas.onclick=e=>{
    if(preview||orbit)return
    const id=pick(e)
    if(id&&!busy.has(id))choose(id)
  }
  // Project all eight corners into the camera frustum. Keep clearance for the controls
  // above and the purchase bar below, including during a manual orbit in portrait mode.
  function groundCamera(azimuth,elevation){
    const half=rail?[3.14,3,23.95]:[2.86,2.92,9.08]
    const ax=Math.sin(azimuth),az=-Math.cos(azimuth)
    const c=Math.cos(elevation),s=Math.sin(elevation)
    const tan=Math.tan(21*Math.PI/180)
    const usableHeight=Math.min(.615,Math.max(.38,1-(innerWidth<761?418:338)/canvas.clientHeight))
    const maxX=tan*camera.aspect*.89,maxY=tan*usableHeight
    let distance=0
    for(const x of [-half[0],half[0]])for(const y of [-half[1],half[1]])for(const z of [-half[2],half[2]]){
      const along=ax*x+az*z
      const edge=Math.max(Math.abs(az*x-ax*z)/maxX,Math.abs(c*y-s*along)/maxY)
      distance=Math.max(distance,edge+c*along+s*y)
    }
    focus.set(0,rail?.56:1.39,rail?8.21:-.2)
    camera.position.set(c*ax,s,c*az).multiplyScalar(distance).add(focus)
    camera.fov=42
  }
  const hold=flying?4700:5350
  let last=0,started=performance.now(),showing=false,manual=false
  function frame(now){
    if(!canvas.isConnected)return
    requestAnimationFrame(frame)
    if(paused||document.hidden||(!dirty&&reduced)||now-last<30)return
    const dt=Math.min(.065,(now-last)/1000)
    last=now
    if(intro&&ground&&now-started<hold){
      const progress=T.MathUtils.clamp((now-started)/hold,0,1)
      const p=progress*progress*(3-2*progress)
      const angle=camera.aspect<.84?.27+.53*p:.56+1.33*p
      groundCamera(-angle,.175+.13*Math.cos(p*2*Math.PI)+.19*p)
    }
    if(intro && (preview||now-started>hold+2900))intro=false
    const k=reduced?1:1-Math.exp(-dt*(intro?Math.max(0,Math.min(3,(now-started-hold)*.0019)):4.2))
    if(intro&&flying&&now-started<hold){
      const p=(now-started)/hold
      const angle=.64+p*.57
      if(vip)camera.position.set(-34*Math.sin(angle),14-3*p,-34*Math.cos(angle))
      else camera.position.set(50*Math.sin(angle),24-10*p,-50*Math.cos(angle))
      focus.set(0,vip?2.4:.75,0)
      camera.position.multiplyScalar(Math.max(1,1.42/camera.aspect))
    }
    camera.position.lerp(destination,k)
    focus.lerp(target,k)
    camera.fov+=(fov-camera.fov)*k
    if(orbit&&ground)groundCamera(angleX,angleY)
    else if(orbit){
      const radius=(vip?37:56)*Math.max(1,1.48/camera.aspect)
      camera.position.set(radius*Math.cos(angleY)*Math.sin(angleX),radius*Math.sin(angleY),-radius*Math.cos(angleY)*Math.cos(angleX))
      focus.set(0,vip?2.2:.95,0)
      camera.fov=44
    }
    camera.lookAt(focus)
    if(preview){
      camera.rotateY(yaw)
      camera.rotateX(pitch)
    }
    camera.updateProjectionMatrix()
    const t=reduced?0:now*.00056
    for(const {b,i,side} of beams){
      const dir=V(side*(i*2.4+2*Math.sin(t+i)),-.1,2+i*1.8).sub(b.position)
      b.scale.y=dir.length()
      b.quaternion.setFromUnitVectors(V(0,-1,0),dir.normalize())
    }
    venue?.animate(t)
    const exterior=orbit||Boolean(intro&&now-started<hold+(flying?520:260))
    if(showing!==exterior||manual!==orbit){
      showing=exterior;manual=orbit
      queueMicrotask(()=>onExterior(exterior,manual))
    }
    vehicle?.animate(t,camera,exterior)
    renderer.render(scene,camera)
    dirty=false
  }
  frame(Math.max(32,performance.now()))
  return {orbit(){
    orbit=true
    intro=false
    angleX=ground?(camera.aspect<.84?-.38:-.91):vip?-.79:.85
    angleY=ground?.22:vip?.36:.52
    canvas.style.cursor='grab'
    dirty=true
  },skip(){intro=false;dirty=true},replay(){
    if(venue&&!reduced){camera.position.copy(destination);camera.position.y+=4;camera.position.x-=6;camera.position.z+=3;dirty=true;return}
    if(!vehicle||reduced)return
    intro=true
    started=performance.now()
    approach()
    if(camera.aspect<.92)camera.position.multiplyScalar(flying?1.7:1.4)
  },dispose(){
    window.removeEventListener('resize',resize)
    const resources=new Set()
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry)
      if(o.material)resources.add(o.material)
      if(o.material?.map)resources.add(o.material.map)
    })
    resources.forEach(resource=>resource.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
  },set(id,pov,map,group=new Set([id])){
    groupSeats=group
    orbit=false
    if(id||pov||map)intro=false
    if(!orbit)anchor=null
    selected=id;preview=pov;paused=map
    yaw=0;pitch=0
    canvas.title=''
    canvas.style.cursor=preview?'grab':'default'
    if(!paused)resize()
    repaint()
  }}
}
