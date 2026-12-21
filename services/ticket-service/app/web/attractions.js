/* Compact procedural dioramas. One renderer per booking, freed on scene change. */
function createAttraction(canvas,mode){
  const T=THREE,reef=mode==='ocean', reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(47,1,.06,120)
  const V=(...xyz)=>new T.Vector3(...xyz),TAU=Math.PI*2,PI=Math.PI
  const shapes=new Map(),paints=new Map(),tick=[]
  function geom(key,build){
    if(!shapes.has(key))shapes.set(key,build())
    return shapes.get(key)
  }
  function paint(c){
    if(typeof c==='object')return c
    if(!paints.has(c))paints.set(c,typeof c==='string'
      ?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,roughness:.46}))
    return paints.get(c)
  }
  function add(o,p,x,y,z){p.add(o);o.position.set(x,y,z);return o}
  const group=(p,x,y,z)=>add(new T.Group(),p,x,y,z)
  function mesh(g,c,p,x,y,z){return add(new T.Mesh(g,paint(c)),p,x,y,z)}
  function scale(o,x,y,z){o.scale.set(x,y,z);return o}
  function orb(p,c,x,y,z,w,h=w,d=w){
    return scale(mesh(geom('ball',()=>new T.SphereGeometry(1,16,10)),c,p,x,y,z),w,h,d)
  }
  function box(p,c,x,y,z,w,h,d){
    return scale(mesh(geom('box',()=>new T.BoxGeometry()),c,p,x,y,z),w,h,d)
  }
  function cyl(p,c,x,y,z,r,h,q=r){
    return scale(mesh(geom('c'+q/r,()=>new T.CylinderGeometry(q/r,1,1,24)),c,p,x,y,z),r,h,r)
  }
  function ring(p,c,x,y,z,r,t,flat=false){
    const o=mesh(geom('r'+r+':'+t,()=>new T.TorusGeometry(r,t,6,64)),c,p,x,y,z)
    if(flat)o.rotation.x=PI/2
    return o
  }
  function line(p,c,a,b,r){
    const d=b.clone().sub(a)
    const o=cyl(p,c,...a.clone().lerp(b,.5).toArray(),r,d.length())
    o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize())
    return o
  }
  function tube(p,c,curve,r,n=48,closed=false){
    return mesh(new T.TubeGeometry(curve,n,r,6,closed),c,p,0,0,0)
  }
  function dots(parent,c,coords,r){
    const g=geom('lamp',()=>new T.SphereGeometry(1,8,6))
    const lamps=new T.InstancedMesh(g,paint(c),coords.length)
    const temp=new T.Matrix4()
    coords.forEach(([x,y,z],i)=>lamps.setMatrixAt(i,temp.makeScale(r,r,r).setPosition(x,y,z)))
    parent.add(lamps)
    return lamps
  }
  function light(c,power,x,y,z){add(new T.PointLight(c,power,23,1.7),scene,x,y,z)}
  function circle(r,n,z){return Array.from({length:n},(_,i)=>[Math.cos(i*TAU/n)*r,Math.sin(i*TAU/n)*r,z])}
  function sky(){
    const art=document.createElement('canvas')
    art.width=1600;art.height=1040
    const ctx=art.getContext('2d'),g=ctx.createLinearGradient(0,0,0,1040)
    const stops=reef?['#073960','#1178a0','#065489','#063b68','#021c3c']:['#202052','#704199','#ee7690','#ffc38d','#753774']
    stops.forEach((v,i)=>g.addColorStop(i/4,v))
    ctx.fillStyle=g;ctx.fillRect(0,0,1600,1040)
    for(let i=1;i<750;i++){
      ctx.fillStyle='rgba(243,249,255,'+(.12+(i%7)*.075)+')'
      ctx.beginPath();ctx.arc((i*268.838)%1600,Math.cos(i*i)*520+520,1+i%3*.55,0,TAU);ctx.fill()
    }
    if(!reef){
      ctx.fillStyle='#ffeebb';ctx.shadowBlur=48;ctx.shadowColor='#ffc377'
      ctx.beginPath();ctx.arc(1165,344,68,0,TAU);ctx.fill();ctx.shadowBlur=0
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.moveTo(0,1040)
        for(let x=0;x<=1600;x+=6)ctx.lineTo(x,540+i*78+Math.sin(x*.012+i)*58+Math.cos(x*.019+i*5)*31+Math.sin(x*.14)*5)
        ctx.lineTo(1600,1040);ctx.fillStyle=['#a65279','#693f75','#373268','#191e4c'][i];ctx.fill()
      }
    }else{
      for(let i=0;i<60;i++){
        ctx.fillStyle='rgba(94,237,255,'+(i%6*.007)+')'
        const x=i*85.67%1950
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+30,0);ctx.lineTo(x-290,820);ctx.lineTo(x-380,820);ctx.fill()
      }
    }
    const texture=new T.CanvasTexture(art);texture.colorSpace=T.SRGBColorSpace
    scene.background=texture
  }
  sky()
  scene.fog=new T.FogExp2(reef?0x00527a:0x735288,reef?.043:.014)
  scene.add(new T.HemisphereLight(reef?0x9ef5ff:0xffe8eb,reef?0x094c98:0x73579d,2.05))
  add(new T.DirectionalLight(reef?0x9effff:0xffd293,2.15),scene,5,9,6)
  const peach='#ffe2a3', ice='#72fcff', lilac='#df9aff', rose='#ff578c'
  const gold=0xfdb055, navy=0x192754
  const views=[]
  if(!reef){
    light(0xff644c,68,-5,6,4);light(0x38a3ff,76,5,6,3)
    const base=group(scene,0,-.1,-1)
    cyl(base,navy,0,-.4,0,13.1,.91,13.44)
    ring(base,lilac,0,-.25,0,13.32,.045,true)
    for(let i=0;i<3;i++)ring(base,i===1?rose:peach,0,.05,0,8+i*1.65,.028,true)
    // The cars stay upright as the wheel rotates around its axle.
    const wheel=group(scene,-1.1,5.24,-2.25)
    wheel.rotation.y=.26
    cyl(wheel,0x773975,0,-5.04,0,3.34,.34)
    ring(wheel,ice,0,-4.85,0,3.22,.05,true)
    for(const s of [-1,1]){
      for(const k of [-1,1]){
        line(wheel,0xb34a92,V(s*2.53,-4.87,k*1.28),V(0,0,k*.48),.155)
        line(wheel,peach,V(s*2.55,-4.87,k*1.44),V(0,0,k*.66),.034)
      }
    }
    const rotor=group(wheel,0,0,0)
    const cars=[]
    for(const s of [-1,1]){
      for(const [r,t,c] of [[4.52,.08,0xb3296d],[4.25,.04,lilac],[3.76,.04,peach],[1.15,.07,ice],[.7,.09,rose]]){
        ring(rotor,c,0,0,s*.38,r,t)
      }
      dots(rotor,peach,circle(4.55,128,s*.47),.061)
      dots(rotor,ice,circle(3.97,76,s*.43),.044)
    }
    for(let i=0;i<16;i++){
      const a=i*TAU/16,x=Math.cos(a)*4.47,y=Math.sin(a)*4.47
      const tint=[0xf6417c,0xff9741,0x3865fd,0x812fdc][i%4]
      line(rotor,i%2?rose:peach,V(0,0,0),V(x,y,.19),.032)
      line(rotor,0xec85af,V(Math.cos(a-.38)*3.82,Math.sin(a-.38)*3.82,.19),V(x,y,.19),.041)
      const car=group(rotor,x,y,.68)
      cars.push(car)
      line(car,gold,V(0,0,-.27),V(0,0,0),.052)
      cyl(car,tint,0,-.62,0,.32,.39,.4)
      cyl(car,navy,0,-.24,0,.33,.35)
      cyl(car,tint,0,-.025,0,.43,.16,.27)
      ring(car,peach,0,-.43,0,.388,.028,true)
      ring(car,peach,0,-.085,0,.416,.031,true)
      for(const k of [-1,1])box(car,peach,k*.23,-.23,.25,.035,.32,.034)
    }
    orb(wheel,0xf63570,0,0,.89,.79,.79,.27)
    ring(wheel,peach,0,0,1.04,.68,.05)
    ring(wheel,ice,0,0,1.15,.35,.038)
    tick.push(t=>{rotor.rotation.z=t*.24;cars.forEach(o=>o.rotation.z=-rotor.rotation.z)})
    const carousel=group(scene,-6.26,0,2.61)
    cyl(carousel,0x502764,0,.33,0,2.49,.65)
    for(let i=0;i<3;i++)ring(carousel,i===1?rose:peach,0,.21+i*.18,0,2.48,.043,true)
    cyl(carousel,gold,0,1.91,0,.29,3.34)
    for(let i=0;i<16;i++){
      mesh(new T.CylinderGeometry(.09,2.54,1.47,3,1,true,i*TAU/16,TAU/16),
        i%2?0xf63467:0xffdfac,carousel,0,4,0)
    }
    orb(carousel,peach,0,4.85,0,.19)
    ring(carousel,peach,0,3.26,0,2.56,.058,true)
    dots(carousel,peach,circle(2.45,48,0).map(([x,y])=>[x,3.12,y]),.078)
    const dance=group(carousel,0,0,0),rides=[]
    for(let i=0;i<9;i++){
      const a=i*TAU/9,x=1.84*Math.cos(a),z=1.84*Math.sin(a)
      cyl(dance,gold,x,1.94,z,.04,2.68)
      const ride=group(dance,x,1.52,z)
      ride.rotation.y=-a+PI/2
      rides.push(ride)
      orb(ride,0xfff0ce,0,0,0,.45,.2,.18)
      orb(ride,gold,.33,.2,0,.11,.28,.13).rotation.z=-.41
      orb(ride,0xffe1bd,.45,.4,0,.22,.12,.11)
      for(const k of [-1,1])cyl(ride,0xffd68e,k*.27,-.22,0,.047,.4).rotation.z=k*.55
    }
    tick.push(t=>{
      dance.rotation.y=t*.59
      rides.forEach((o,i)=>o.position.y=1.55+.32*Math.sin(t*2.8+i*2))
    })
    const coaster=group(scene,4.57,0,2.48)
    const path=new T.CatmullRomCurve3([
      V(-3.62,1.55,0),V(-2,1.79,-2),V(1.68,4.16,-1.8),V(3.97,2.23,-.64),
      V(3.73,1.6,1.26),V(1,1.22,1.83),V(-1.86,2.6,1.6)
    ],true)
    tube(coaster,0xf44374,path,.16,108,true)
    tube(coaster,ice,path,.066,108,true).position.y=.157
    for(let i=0;i<22;i++){
      const v=path.getPointAt(i/22)
      line(coaster,0x4286bd,V(v.x,0,v.z),v,.056)
      line(coaster,0x436397,V(v.x,0,v.z),path.getPointAt((i+1)/22),.042)
    }
    for(let i=0;i<4;i++){
      const car=group(coaster,0,0,0)
      box(car,i===0?0xf64a63:gold,0,.35,0,.48,.37,.62)
      box(car,peach,0,.29,0,.49,.065,.63)
      box(car,navy,0,.58,-.19,.41,.23,.1)
      tick.push(t=>{
        const u=(t*.22+i*.037)%1
        car.position.copy(path.getPointAt(u));car.lookAt(car.position.clone().add(path.getTangentAt(u)))
      })
    }
    const tower=group(scene,6.63,0,-3.62)
    cyl(tower,0x764ddd,0,4.34,0,.58,8.69,.39)
    for(let i=0;i<8;i++)cyl(tower,i%2?peach:ice,.49*Math.cos(i*PI/4),4.45,.49*Math.sin(i*PI/4),.034,8.72)
    cyl(tower,0xf7436e,0,8.78,0,1.12,.48,.32)
    orb(tower,peach,0,9.16,0,.21)
    const drop=group(tower,0,2,0)
    cyl(drop,0x3368ea,0,0,0,1.18,.64)
    for(let i=0;i<2;i++)ring(drop,peach,0,i*.51-.24,0,1.18,.046,true)
    tick.push(t=>{drop.position.y=1.25+6.18*Math.pow(.5-.5*Math.cos(t*1.23),.53)})
    for(let i=0;i<33;i++){
      const a=i*.194,r=11.97,x=Math.cos(a)*r,z=Math.sin(a)*r
      const size=z>4?.27:.75
      cyl(scene,0x25466e,x,size,z,size*.73,size*2,0)
      cyl(scene,0x095372,x,size*1.57,z,size*.55,size*1.58,0)
    }
    views.push(
      [[1,6.52,19.1],[-.4,4.35,0]], [[-2.54,4.62,12.39],[-5.44,2.43,2.4]],
      [[7.41,5.63,12.64],[4.44,2.11,2.3]],[[11.84,6.33,11.24],[6.53,4.18,-3.43]]
    )
  }else{
    light(0x12f4ee,62,1,6,-1);light(0xa15aff,84,-5,2,-4);light(0x00c5ff,74,6,2,-4)
    box(scene,0x0c2752,0,-.84,0,85,1,74)
    const glass=new T.MeshPhongMaterial({transparent:true,depthWrite:false,color:0x88dfff,opacity:.085,side:T.DoubleSide,shininess:130})
    const tunnel=group(scene,0,0,0)
    box(tunnel,0x193451,0,-.08,0,4.44,.19,36)
    for(let i=-17;i<=17;i++)box(tunnel,0x346e8b,0,.027,i,4.38,.03,.016)
    for(const s of [-1,1]){
      box(tunnel,navy,2.15*s,.32,0,.26,.64,36)
      box(tunnel,ice,2.01*s,.52,0,.025,.051,36)
      box(tunnel,ice,1.56*s,.037,0,.048,.018,36)
      for(let i=-7;i<7;i++)cyl(tunnel,0x5ba8ba,1.97*s,.84,i*2.5,.03,.55)
      line(tunnel,0xa7d9de,V(1.97*s,1.11,17.8),V(1.97*s,1.11,-17.8),.051)
    }
    const vault=mesh(new T.CylinderGeometry(2.24,2.24,36,48,1,true,PI/2,PI),glass,tunnel,0,.68,0)
    vault.rotation.x=PI/2
    for(let i=-5;i<=5;i++){
      const z=i*3.52
      mesh(geom('arch',()=>new T.TorusGeometry(2.24,.103,8,48,PI)),0x205171,tunnel,0,.68,z)
      mesh(geom('archLine',()=>new T.TorusGeometry(2.135,.021,6,48,PI)),i%2?ice:lilac,tunnel,0,.68,z)
    }
    // Small schools swim independently. Larger fish use a tapered fuselage and hinged tail.
    const fin=new T.BufferGeometry()
    fin.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.43,.68,0,.46,0,0,.46,0,0,-.43,.68,0,0,0,0],3))
    fin.computeVertexNormals()
    function fish(size,shade,shark=false){
      const f=group(scene,0,0,0)
      f.scale.setScalar(size)
      if(shark){
        const profile=[[-1.86,.038],[-1.65,.102],[-.65,.225],[.22,.34],[.84,.29],[1.24,.17],[1.43,.07],[1.47,0]]
        const g=geom('shark',()=>new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),24))
        mesh(g,shade,f,0,0,0).rotation.z=-PI/2
        orb(f,0xbeecf2,.25,-.128,0,1.08,.214,.289)
        for(const s of [-1,1]){
          const wing=mesh(fin,shade,f,.22,-.12,.22*s)
          wing.rotation.x=s*1.94;wing.scale.set(1.18,1.27,1)
          for(let i=0;i<4;i++)orb(f,navy,.65+i*.07,-.03,s*(.307-i*.006),.012,.085,.009)
        }
        mesh(fin,shade,f,.01,.24,0).scale.set(1.25,.91,1)
      }else{
        orb(f,shade,0,0,0,.81,.39,.19)
        orb(f,0xffedba,.09,-.04,0,.096,.392,.2).rotation.z=.3
        mesh(fin,shade,f,.07,.27,0).scale.y=.51
      }
      for(const s of [-1,1]){
        const x=shark?1.1:.51,z=s*(shark?.225:.15)
        orb(f,0x09212e,x,.04,z,shark?.038:.071)
        orb(f,'#e9ffff',x+.016,.06,z+s*(shark?.036:.064),.018)
      }
      const tail=group(f,shark?-1.74:-.62,0,0)
      for(const side of [-1,1]){
        const blade=mesh(fin,shade,tail,-.18,0,0)
        blade.scale.set(.77,side*(shark?side>0?1.12:.71:.59),1)
      }
      return {f,tail}
    }
    for(let i=0;i<16;i++){
      const {f,tail}=fish(.31+.11*(i%4),[0xff9646,0xff5764,0xffcc24,0x00e6dc][i%4])
      tick.push(t=>{
        const a=t*.47+i*2.41
        f.position.set(Math.cos(a)*6.87,2.63+i%5*.62+Math.sin(a*3+i)*.33,-2.76+Math.sin(a)*3.52)
        f.rotation.y=-a-PI/2
        tail.rotation.y=.58*Math.sin(12*t+i*2)
      })
    }
    for(let i=0;i<2;i++){
      const {f,tail}=fish(i===0?1.52:1.14,i===0?0x567b92:0x2c6991,true)
      tick.push(t=>{
        const a=.26*t+PI/2+i*PI
        f.position.set(Math.cos(a)*6.22,4.47+i*1.41+Math.sin(t+i)*.42,-2.4+Math.sin(a)*3.28)
        f.rotation.y=Math.atan2(-3.28*Math.cos(a),-6.22*Math.sin(a))
        f.rotation.z=Math.sin(t)*.059
        tail.rotation.y=Math.sin(t*5)*.46
      })
    }
    // Branching reef, drifting medusae and slowly rising air bubbles.
    for(let i=0;i<42;i++){
      const s=i%2===0?1:-1,x=s*(2.8+i%6*.63),z=Math.sin(i*57.11)*8-2
      const h=.38+Math.cos(i*28)**2*1.25
      orb(scene,0x195474,x,-.17,z,.95,h*.55,1.05)
      if(i%3===0)continue
      const shade=[0xff5171,0xea6ffa,0xff7d21,0x00d7cb][i%4]
      for(let k=0;k<3;k++){
        const a=V(x,.16,z),b=V(x+(k-1)*.38,.38+h*.68,z+.23*k)
        line(scene,shade,a,b,.071)
        line(scene,shade,b,b.clone().add(V(k%2?.14:-.18,.25,0)),.037)
        orb(scene,shade,b.x,b.y,b.z,.109,.16,.105)
      }
    }
    const bell=new T.MeshPhongMaterial({color:0xe67bfc,emissive:0x7232ad,shininess:85,transparent:true,opacity:.76,side:T.DoubleSide})
    for(let i=0;i<6;i++){
      const jelly=group(scene,4.55+Math.cos(i*3)*.93,0,Math.sin(i*3.8)*1.96-3.64)
      const hood=mesh(geom('bell',()=>new T.SphereGeometry(.47,24,14,0,TAU,0,PI*.5)),bell,jelly,0,0,0)
      ring(jelly,lilac,0,.01,0,.46,.019,true)
      orb(jelly,'#ffc2fa',0,.12,0,.19,.11,.18)
      for(let k=0;k<7;k++){
        const points=Array.from({length:6},(_,j)=>V(Math.cos(k)*.32+.08*Math.sin(j*2),-j*.22,Math.sin(k)*.32))
        tube(jelly,k%2?0xfc84fe:lilac,new T.CatmullRomCurve3(points),.015,12)
      }
      tick.push(t=>{
        jelly.position.y=1.83+i*.47+.22*Math.sin(t*1.8+i)
        hood.scale.y=.83+.22*Math.sin(t*3.6+i)
        jelly.rotation.y=.42*t+i
      })
    }
    const bubbles=dots(scene,'#91efff',Array.from({length:210},(_,i)=>[
      (i%2?1:-1)*(2.65+i%7*.71),Math.sin(i*42)*6+4,Math.sin(i*7)*8-3
    ]),.021)
    tick.push(t=>bubbles.position.y=Math.sin(.66*t)*1.24)
    views.push(
      [[0,1.48,6.62],[0,1.91,-6]], [[-6.45,2.43,4.75],[-4.35,1.45,-1.56]],
      [[5.4,2.69,2.11],[4.5,2.71,-3.6]], [[0,4.18,8.22],[0,4.72,-1.3]]
    )
  }
  let active=0,preview=false,paused=false,dirty=true,disposed=false,last=-100
  let drag=null,yaw=0,pitch=0
  const dst=V(),target=V(),focus=V()
  function configure(){
    const [eye,center]=views[active]
    dst.set(...eye);target.set(...center)
    const k=preview?.66:!reef&&camera.aspect<1.15?Math.min(1.88,1.09/camera.aspect):1
    dst.sub(target).multiplyScalar(k).add(target)
    if(!preview)target.y-=reef?.31:active===0?1.66:1.02
    camera.fov=reef?(preview?78:68):49
    camera.updateProjectionMatrix();dirty=true
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.55))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    const imageAspect=1600/1040
    scene.background.repeat.set(Math.min(1,camera.aspect/imageAspect),Math.min(1,imageAspect/camera.aspect))
    scene.background.offset.set((1-scene.background.repeat.x)/2,(1-scene.background.repeat.y)/2)
    configure()
  }
  resize()
  camera.position.copy(dst);focus.copy(target)
  if(!reduce){camera.position.y+=1.22;camera.position.z+=3.45}
  window.addEventListener('resize',resize)
  canvas.style.cursor='grab'
  canvas.onpointerdown=e=>{
    drag=[e.clientX,e.clientY,yaw,pitch];canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor='grabbing'
  }
  canvas.onlostpointercapture=()=>{drag=null;canvas.style.cursor='grab'}
  canvas.onpointermove=e=>{
    if(!drag)return
    yaw=T.MathUtils.clamp(drag[2]+(e.clientX-drag[0])*.003,-1.48,1.48)
    pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.003,-.66,.66)
    dirty=true
  }
  function frame(now){
    if(disposed||!canvas.isConnected)return
    requestAnimationFrame(frame)
    if(paused||document.hidden||(!dirty&&reduce)||now-last<32)return
    const k=reduce?1:1-Math.exp(-4.8*Math.min(.075,(now-last)/1000))
    last=now
    camera.position.lerp(dst,k)
    focus.lerp(target,k)
    camera.lookAt(focus)
    camera.rotateY(yaw);camera.rotateX(pitch)
    for(const fn of tick)fn(reduce?0:now*.00068)
    renderer.render(scene,camera)
    dirty=false
  }
  frame(0)
  return {
    set(id,pov,map,picked,index){
      paused=map;active=index-1;preview=pov;yaw=0;pitch=0
      if(!paused)resize()
    },
    dispose(){
      disposed=true;window.removeEventListener('resize',resize)
      const all=new Set([scene.background])
      scene.traverse(o=>{
        if(o.geometry)all.add(o.geometry)
        if(o.material)all.add(o.material)
        if(o.isInstancedMesh)all.add(o)
      })
      all.forEach(o=>o.dispose());renderer.dispose();renderer.forceContextLoss()
    }
  }
}
