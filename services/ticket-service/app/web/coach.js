// A single coach model. The roof retracts lengthwise to reveal the actual selectable seats.
function createCoach({T,scene,mesh,matte,neon,box,V,event}){
  const car=new T.Group(),cap=new T.Group(),wheels=[],passing=[]
  scene.add(car)
  car.add(cap)
  const PI=Math.PI
  const steel=new T.MeshStandardMaterial({color:0xb1c6db,roughness:.23,metalness:.42})
  const pearl=new T.MeshStandardMaterial({color:0xe6f1ff,metalness:.15,roughness:.26})
  const jade=new T.MeshStandardMaterial({color:0x057d80,metalness:.22,roughness:.29})
  const ink=matte(0x101c32),black=matte(0x080f19),slate=matte(0x283954)
  const mint=neon(0x78ffdf),amber=neon(0xffbe68),ice=neon(0xe6feff),red=neon(0xff373d)
  const rect=(w,h,d,m,x,y,z,group=car)=>box(w,h,d,m,x,y,z,group)
  function paint(w,h,draw){
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    draw(c.getContext('2d'),w,h)
    const tex=new T.CanvasTexture(c)
    tex.colorSpace=T.SRGBColorSpace
    tex.anisotropy=4
    return tex
  }
  function sign(w,h,tex,x,y,z,angle=0,group=car){
    const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false})
    const o=mesh(new T.PlaneGeometry(w,h),m,x,y,z,group)
    o.rotation.y=angle
    o.renderOrder=4
    return o
  }
  function pipe(points,r,m,parent=car){
    const path=new T.CatmullRomCurve3(points.map(point=>V(...point)))
    return mesh(new T.TubeGeometry(path,Math.max(8,points.length*3),r,8,false),m,0,0,0,parent)
  }
  function ellipse(x,y,z,w,h,d,m,parent=car){
    const node=mesh(new T.SphereGeometry(1,24,16),m,x,y,z,parent)
    node.scale.set(w,h,d)
    return node
  }
  // Rounded rectangular rings with independent front and rear overhang and a raked windscreen.
  function shell(rows,mat,parent=car){
    const xyz=[],index=[],uv=[]
    const n=12,stride=4*(n+1)+1
    rows.forEach(([y,w,front,rear,r],i)=>{
      for(let j=0;j<stride;j++){
        const corner=Math.floor((j%(stride-1))/(n+1))
        const angle=(corner+(j%(n+1))/n)*PI/2
        const x=(corner===0||corner===3?w-r:r-w)+Math.cos(angle)*r
        const z=(corner<2?rear-r:front+r)+Math.sin(angle)*r
        xyz.push(x,y,z);uv.push(j/(stride-1),(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]))
        if(i&&j){
          const b=i*stride+j
          index.push(b-stride-1,b-1,b,b-stride-1,b,b-stride)
        }
      }
    })
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(index);geo.computeVertexNormals()
    return mesh(geo,mat,0,0,0,parent)
  }
  // Drive train, luggage holds and the waist line.
  rect(5.55,1.07,16.38,ink,0,-.59,-.19)
  shell([[-1.15,2.61,-8.59,8.15,.7],[-1.04,2.81,-8.78,8.34,.71],[-.86,2.85,-8.83,8.4,.72],
    [-.37,2.87,-8.87,8.42,.73],[-.14,2.88,-8.88,8.42,.72]],jade)
  shell([[-.15,2.885,-8.89,8.43,.72],[-.09,2.9,-8.91,8.44,.72],
    [.84,2.9,-8.85,8.44,.72],[.93,2.89,-8.81,8.42,.72]],pearl)
  shell([[.925,2.9,-8.83,8.43,.72],[.985,2.9,-8.81,8.43,.72]],jade)
  shell([[.985,2.91,-8.82,8.43,.72],[1.06,2.91,-8.81,8.43,.72]],ink)
  // The glass is opaque from the outside. Looking out from a seat uses its back face.
  const tint=paint(64,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    for(const [a,color] of [[0,'#0f233d'],[.31,'#304968'],[.64,'#18334b'],[.74,'#132437'],[1,'#061528']])g.addColorStop(a,color)
    c.fillStyle=g;c.fillRect(0,0,w,h)
  })
  const glass=new T.MeshPhongMaterial({map:tint,side:T.DoubleSide,transparent:true,specular:0x798fa4,shininess:46})
  shell([[1.045,2.895,-8.76,8.405,.71],[1.97,2.875,-8.62,8.4,.72],
    [2.91,2.85,-8.41,8.375,.72],[3.32,2.82,-8.25,8.32,.74]],glass)
  rect(5.46,.113,.165,ink,0,3.316,-8.172)
  rect(5.46,.113,.165,ink,0,3.316,8.12)
  for(const side of [-1,1]){
    pipe([[side*2.582,.951,-8.535],[side*2.749,2.25,-8.21],[side*2.719,3.36,-7.98]],.096,ink)
  }
  // A moulded, continuous roof with air conditioning and escape hatches.
  shell([[3.29,2.85,-8.29,8.36,.76],[3.4,2.854,-8.26,8.36,.76],
    [3.61,2.78,-8.15,8.28,.76],[3.78,2.56,-7.97,8.1,.69],
    [3.83,2.25,-7.73,7.86,.57],[3.86,.04,-.06,.06,.02]],pearl,cap)
  rect(4.77,.1,15.46,slate,0,3.34,.03,cap)
  for(const side of [-1,1]){
    rect(.067,.062,15.24,ice,side*1.54,3.28,.01,cap)
    rect(.061,.078,15,steel,side*2.28,3.82,.15,cap)
  }
  for(const z of [-5.04,5.2]){
    rect(2.12,.14,1.51,steel,0,3.85,z,cap)
    rect(1.94,.08,1.34,ink,0,3.94,z,cap)
    rect(1.76,.036,1.17,slate,0,3.99,z,cap)
  }
  rect(3.16,.26,4.86,pearl,0,3.92,.2,cap)
  for(const z of [-.88,1.24]){
    mesh(new T.CylinderGeometry(.9,.92,.1,40),steel,0,4.08,z,cap)
    mesh(new T.CylinderGeometry(.78,.78,.09,40),slate,0,4.104,z,cap)
    for(let i=-4;i<=4;i++)rect(Math.sqrt(.77**2-(i*.16)**2)*2,.03,.046,steel,0,4.16,z+i*.16,cap)
  }
  const logo=paint(768,144,(c,w,h)=>{
    c.fillStyle='#082838';c.font='bold 116px Arial';c.textAlign='center'
    c.fillText('ticketon',w/2,113)
    c.fillStyle='#049792'
    for(let k=0;k<3;k++){c.beginPath();c.moveTo(51+k*29,101);c.lineTo(86+k*29,39);c.lineTo(105+k*29,39);c.lineTo(70+k*29,101);c.fill()}
  })
  const line=(event.venue_name||'').match(/(?:автобус|bus)\s+([\wА-ЯЁ-]+)/iu)?.[1]||''
  const city=event.title.split('→').at(-1).trim().toUpperCase()
  const board=paint(1024,144,(c,w,h)=>{
    c.fillStyle='#061318';c.fillRect(0,0,w,h)
    c.fillStyle='#ffda7c';c.font='bold 92px Arial';c.textAlign='center'
    c.shadowBlur=8;c.shadowColor='#ff931c'
    c.fillText([line,city].filter(Boolean).join('  •  '),w/2,104,w-57)
    c.shadowBlur=0;c.fillStyle='#0a191d44'
    for(let i=0;i<w;i+=6)c.fillRect(i,0,1,h)
    for(let i=0;i<h;i+=6)c.fillRect(0,i,w,1)
  })
  sign(3.84,.49,board,0,2.94,-8.481,PI).rotation.x=.28
  sign(3.6,.49,board,0,2.96,-8.05)
  sign(3.14,.44,board,0,2.85,8.418)
  sign(2.6,.49,logo,0,.53,-8.938,PI)
  sign(2.6,.49,logo,0,.51,8.48)
  const flare=paint(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#fff');g.addColorStop(.12,'#e4ffff88');g.addColorStop(1,'#91dfff00')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  })
  const glow=new T.SpriteMaterial({map:flare,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
  for(const side of [-1,1]){
    sign(4.28,.79,logo,side*2.915,.37,-.85,side*PI/2)
    // Panoramic side window mullions and door seals.
    for(let i=0;i<8;i++){
      const z=-6.24+i*1.92
      const strut=rect(.13,2.31,.087,ink,side*2.858,2.17,z)
      strut.rotation.z=side*.031
    }
    rect(.135,.097,15.38,ink,side*2.811,3.295,-.065)
    rect(.046,.035,15.5,mint,side*2.883,3.32,-.13)
    rect(.078,.05,15.36,pearl,side*2.747,3.297,-.06)
    for(const z of [-4.17,-1.73,.7,3.15]){
      rect(.035,.85,.029,slate,side*2.876,-.57,z)
      rect(.026,.082,.28,steel,side*2.902,-.31,z-.3)
    }
    for(let i=0;i<7;i++)rect(.037,.035,1.53,ink,side*2.89,.064+i*.106,6.64)
    for(const z of [-7.36,-4.42,1.61,6.48])rect(.067,.086,.24,amber,side*2.882,-.86,z)
    if(side===1){
      rect(.073,4.29,1.55,ink,2.9,1.18,-7.173)
      for(const z of [-7.533,-6.833]){
        rect(.047,3.42,.624,slate,2.945,1.34,z)
        rect(.052,.92,.63,jade,2.946,-.41,z)
        rect(.052,.044,.62,mint,2.949,.067,z)
      }
      rect(.12,.092,1.7,steel,2.913,-.997,-7.17)
    }
    // Headlamps, light pipes, air intake and mirrors.
    ellipse(1.94*side,-.26,-8.864,.54,.253,.09,black)
    pipe([[1.43*side,-.23,-8.968],[2.01*side,-.339,-8.964],[2.31*side,-.27,-8.927],[2.46*side,-.075,-8.87]],.052,ice)
    for(const x of [1.88,2.16])ellipse(x*side,-.176,-8.96,.117,.078,.032,ice)
    ellipse(2.39*side,-.65,-8.807,.13,.055,.08,amber)
    const beam=new T.Sprite(glow)
    beam.scale.set(1.57,1.21,1);beam.position.set(2.04*side,-.17,-9.02)
    car.add(beam)
    pipe([[2.73*side,3.18,-7.77],[3.05*side,3.17,-8.23],[3.34*side,2.93,-8.73],[3.37*side,2.47,-8.86]],.079,slate)
    ellipse(side*3.37,2.22,-8.83,.25,.56,.19,jade)
    ellipse(side*3.37,2.23,-8.731,.205,.48,.13,ink)
    ellipse(side*3.37,2.23,-8.672,.17,.433,.096,steel)
    pipe([[.44*side,1.051,-8.822],[1.6*side,1.19,-8.815],[2.14*side,1.68,-8.763]],.027,black)
    pipe([[1.21*side,1.17,-8.837],[1.72*side,1.45,-8.794],[2.13*side,1.84,-8.73]],.031,slate)
    ellipse(side*2.33,.295,8.4,.192,.64,.089,ink)
    for(let k=0;k<3;k++)ellipse(side*2.34,.693-k*.33,8.476,.128,.107,.045,k===0?amber:red)
    rect(.08,1.99,.065,red,side*2.34,2.11,8.407)
    for(const z of [-5.17,4.36]){
      const wheel=new T.Group();car.add(wheel)
      wheel.position.set(2.81*side,-.55,z);wheels.push(wheel)
      const circle=(r,depth,x,m)=>{
        const part=mesh(new T.CylinderGeometry(r,r,depth,52),m,x*side,0,0,wheel)
        part.rotation.z=PI/2
      }
      circle(.953,.26,-.016,black)
      circle(.885,.45,.018,black)
      circle(.63,.452,.039,steel)
      circle(.54,.459,.044,slate)
      circle(.435,.467,.049,steel)
      circle(.265,.5,.064,ink)
      circle(.181,.562,.063,pearl)
      for(let i=0;i<10;i++){
        const a=i*PI/5
        ellipse(.289*side,.355*Math.sin(a),.355*Math.cos(a),.021,.052,.052,black,wheel)
      }
      pipe(Array.from({length:27},(_,i)=>[2.971*side,-.55+Math.sin(i*PI/26)*.961,z+.961*Math.cos(i*PI/26)]),.036,steel)
    }
  }
  rect(2.38,.44,.14,black,0,-.585,-8.835)
  for(let k=0;k<4;k++)rect(2.32,.03,.063,steel,0,-.402-k*.097,-8.9)
  rect(1,.21,.065,pearl,0,-.57,-8.95)
  for(let k=0;k<5;k++)rect(3.03,.069,.045,ink,0,-.26-k*.129,8.448)
  // Passenger cabin and driving position.
  rect(5.62,.18,16.69,ink,0,-.093,-.25)
  rect(1.01,.023,14.41,slate,0,.005,.12)
  rect(5.45,1.07,1.48,slate,0,.48,7.36)
  rect(5.54,.12,.23,mint,0,1.05,6.64)
  rect(5.6,2.32,.28,slate,0,2.18,8.04)
  for(const s of [-1,1]){
    rect(.041,.038,13.54,mint,s*.47,.012,.23)
    rect(.119,.96,14.81,slate,s*2.734,.45,.35)
    rect(.135,.051,14.81,mint,s*2.737,.918,.35)
  }
  rect(5.51,.87,1.43,slate,0,.42,-7.91)
  rect(5.5,.066,1.44,black,0,.86,-7.89)
  rect(.98,.36,.73,black,-1.6,.39,-6.288)
  rect(.96,.94,.245,slate,-1.6,.93,-5.95).rotation.x=.13
  pipe([[-1.6,.65,-7.45],[-1.6,1.12,-6.934]],.078,ink)
  mesh(new T.TorusGeometry(.334,.05,10,40),black,-1.6,1.16,-6.879,car).rotation.x=-.88
  rect(.51,.33,.08,mint,-.8,1.09,-7.23).rotation.x=-.45
  for(const x of [.63,2.51])pipe([[x,0,-5.785],[x,3.32,-5.785]],.045,amber)
  rect(1.84,.073,.073,amber,1.57,1.21,-5.785)

  // Moving past the city at blue hour. Road markings and wheel rotation share the same speed.
  for(const o of scene.children){
    if(o.isPointLight)o.intensity*=.17
    if(o.isHemisphereLight){o.groundColor.setHex(0x7484ad);o.color.setHex(0xddefff);o.intensity=1.86}
  }
  const key=new T.DirectionalLight(0xffedce,2.07)
  key.position.set(5,11,-9);scene.add(key)
  const rim=new T.DirectionalLight(0x81cbff,1.43)
  rim.position.set(-5,6,10);scene.add(rim)
  scene.background=new T.Color(0x49659a)
  scene.fog=new T.FogExp2(0x5870a3,.021)
  box(46,.21,168,matte(0x1e2940),0,-1.553,0)
  const shadow=paint(256,512,(c,w,h)=>{
    c.filter='blur(14px)';c.fillStyle='rgba(0,3,15,.95)';c.fillRect(47,66,w-94,h-132)
  })
  sign(8.49,23.8,shadow,0,-1.424,0,0,scene).rotation.x=-PI/2
  const pool=paint(192,320,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'#9aeaef00');g.addColorStop(1,'#c2ffffba')
    c.filter='blur(13px)';c.fillStyle=g;c.beginPath();c.moveTo(w*.45,h-21);c.lineTo(4,0);c.lineTo(w-4,0);c.lineTo(w*.55,h-21);c.fill()
  })
  const skyline=paint(512,1024,(c,w,h)=>{
    c.fillStyle='#14203b';c.fillRect(0,0,w,h)
    for(let x=12;x<500;x+=36)for(let y=4;y<1000;y+=41){
      const k=Math.sin(1093*x+537*y)
      c.fillStyle=k>.86?'#fdcf93':k>.68?'#a4daff':k>.42?'#557499':'#21334a'
      c.fillRect(x,y,26,25)
    }
  })
  const windows=neon(0xffffff);windows.map=skyline
  for(const s of [-1,1]){
    const light=sign(3.35,8,pool,1.73*s,-1.418,-12.56,0,scene)
    light.rotation.x=-PI/2
    box(.15,.036,155,pearl,7.21*s,-1.438,0)
    box(.26,.64,155,slate,7.9*s,-1.153,0)
    box(.27,.049,155,steel,7.9*s,-.826,0)
    for(let i=0;i<28;i++){
      const stripe=box(.13,.023,2.52,pearl,s*4.45,-1.436,0)
      passing.push([stripe,i*5])
    }
    for(let i=0;i<14;i++){
      const tower=new T.Group();scene.add(tower)
      const h=10+17*Math.sin(i*4.63+s*11)**2
      const x=s*(15+Math.sin(i*2.47)**2*5)
      tower.userData={side:s,x,facade:box(6,h,8.9,windows,x,h/2-1.5,0,tower)}
      box(.39,.18,.87,amber,s*7.73,-.91,0,tower)
      passing.push([tower,i*10])
    }
  }
  let inside=false
  return {
    cabin:car,
    camera(dst,look,seat,preview,aspect){
      inside=Boolean(preview&&seat)
      if(inside){
        dst.set(seat.x,seat.h+1.53,seat.z-.06)
        look.set(seat.x*.58,1.52,-8.21)
        return Math.min(99,Math.max(69,77/aspect))
      }
      const portrait=aspect<1
      const pad=portrait?Math.max(.98,.57/aspect,765/innerHeight):Math.max(.97,1.14/aspect)
      dst.set(portrait?1.65:4.4,portrait?16.8:17.8,portrait?8.4:11.9).multiplyScalar(pad)
      look.set(0,.36,-.48)
      return portrait?58:54
    },
    animate(t,cam,outside){
      const slide=outside?0:T.MathUtils.smoothstep(cam.position.y,6,14)
      scene.fog.density=.021*Math.min(1,26/Math.max(1,cam.position.length()))
      car.scale.x=inside?1:.765+.235*slide
      glass.depthWrite=!inside&&slide<.65
      glass.opacity=inside?.13:1-.7*slide
      cap.visible=slide<.999
      cap.scale.z=1-slide
      cap.position.z=8.26*slide
      for(const w of wheels)w.rotation.x=-t*10.7/.89
      for(const [o,z] of passing){
        o.position.z=(z+t*10.7)%140-70
        // The buildings on the camera side stay outside the sight line.
        const {side,x,facade}=o.userData
        if(side)facade.position.x=x+side*Math.max(0,cam.position.x*side-8)
      }
    }
  }
}
