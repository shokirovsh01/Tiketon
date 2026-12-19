// Exploded cabin view with a roof that closes as the camera enters.
function createTransport({T,scene,mesh,matte,neon,box,mode,V}){
  const plane=mode==='flight', w=plane?3.98:2.91
  const white=matte(0xe0edf7), steel=matte(0x738eaf), rubber=matte(0x121b31)
  const accent=matte(plane?0x205ae8:0x008971), glass=matte(0x172541)
  const lights=neon(plane?0xbdefff:0xffecbf)
  const sky=plane?0x7199d8:0xffd3ab
  scene.background=new T.Color(sky)
  scene.fog=new T.FogExp2(sky,plane?.006:.009)
  for(const obj of scene.children){
    if(obj.isPointLight)obj.intensity*=.09
    if(obj.isHemisphereLight){obj.color.setHex(0xfffbef);obj.groundColor.setHex(0x919eb8)}
  }
  const sun=new T.DirectionalLight(plane?0xffedd8:0xffdeb9,2.05)
  sun.position.set(-4,12,-6);scene.add(sun)
  const globe=new T.SphereGeometry(1,32,18)
  // One-sided nose, with a windscreen following its curvature.
  function nose(height,length){
    const shell=mesh(new T.SphereGeometry(1,56,36,Math.PI,Math.PI),white,0,.08,-6)
    shell.scale.set(w,height,length)
    const cockpit=mesh(new T.SphereGeometry(1,48,12,Math.PI*1.23,Math.PI*.54,.65,.43),glass,0,.08,-6)
    cockpit.scale.set(w+.035,height+.035,length+.04)
    for(const a of [1.34,1.5,1.66]){
      const bar=mesh(new T.SphereGeometry(1,4,12,Math.PI*a-.016,.032,.64,.45),white,0,.08,-6)
      bar.scale.set(w+.055,height+.055,length+.06)
    }
  }
  function ellipsoid(x,y,z,a,b,c,mat){
    const obj=mesh(globe,mat,x,y,z)
    obj.scale.set(a,b,c)
    return obj
  }
  function cylinder(r,len,mat,x,y,z){
    const m=mesh(new T.CylinderGeometry(r,r,len,36),mat,x,y,z)
    m.rotation.x=Math.PI/2
    return m
  }
  function fin(points,mat,y){
    const profile=new T.Shape()
    points.forEach(([x,z],i)=>i?profile.lineTo(x,-z):profile.moveTo(x,-z))
    profile.closePath()
    const wing=mesh(new T.ExtrudeGeometry(profile,{depth:.11,bevelSize:.055,bevelThickness:.06,bevelSegments:2}),mat,0,y,0)
    wing.rotation.x=-Math.PI/2
  }
  const roof=new T.Group()
  scene.add(roof)
  const nearWall=new T.Group()
  scene.add(nearWall)
  box(w*2,.22,12,rubber,0,-.11,0)
  box(1.04,.018,12,matte(plane?0x355397:0x276158),0,.01,0)
  for(const side of [-1,1]){
    const wall=side<0?nearWall:scene
    box(.17,1.1,12,white,w*side,.43,0)
    box(.2,.17,12,accent,w*side,.54,0)
    box(.18,.34,12,white,w*side,2.37,0,wall)
    box(.075,.04,12,lights,side*.52,.023,0)
    for(let i=0;i<=6;i++){
      box(.18,1.26,plane?1.24:.26,white,w*side,1.59,2*i-6,wall)
    }
    box(.25,.06,12,lights,(w-.06)*side,2.22,0,wall)
    box(.26,.1,12,accent,(w-.05)*side,2.54,0,wall)
    box(.82,.56,12,white,(w-.38)*side,2.77,0,roof)
    box(.075,.03,12,lights,1.04*side,3.04,0,roof)
  }
  box(w*2,.25,12,white,0,3.2,0,roof)
  for(const dir of [-1,1]){
    box(w*2,.34,.35,accent,0,2.67,dir*6)
    box(w*2,2.75,.12,white,0,1.29,dir*6)
    box(1.46,2.36,.16,steel,0,1.18,dir*5.93)
    box(1.22,2.22,.19,white,0,1.11,dir*5.9)
    box(.74,.45,.11,glass,0,1.55,dir*5.82)
  }
  const moving=[]
  let train
  if(plane){
    // Tapered fuselage sections, swept wings, turbofan nacelles and tail.
    const half=mesh(new T.CylinderGeometry(w,w,12,60,1,true,Math.PI/2,Math.PI),white,0,.1,0)
    half.rotation.x=-Math.PI/2
    nose(3.05,6)
    const tail=mesh(new T.CylinderGeometry(.69,w,9,50),white,0,.16,10.45)
    tail.rotation.x=Math.PI/2
    const rudder=mesh(new T.ConeGeometry(2.65,5.9,4),accent,0,3.2,12)
    rudder.scale.x=.14;rudder.rotation.x=.4
    for(const side of [-1,1]){
      fin([[2*side,-2],[15*side,4.35],[15*side,5.68],[2*side,3.8]],white,-1.25)
      fin([[13*side,3.39],[15*side,4.35],[15*side,5.68],[13*side,5.42]],accent,-1.06)
      fin([[side,10],[6*side,13.7],[6*side,14.5],[side,13.25]],accent,.55)
      box(.44,1.6,2.8,steel,side*7.62,-1.8,.2)
      cylinder(1.18,3.9,accent,side*7.62,-2.47,-.21)
      cylinder(1.2,.23,white,side*7.62,-2.47,-2.18)
      cylinder(1.02,.04,rubber,side*7.62,-2.47,-2.31)
      cylinder(.26,.16,steel,side*7.62,-2.47,-2.39)
      ellipsoid(side*15,-1,5,.11,.11,.14,neon(side<0?0xff4444:0x65ffa6))
    }
    const fluff=matte(0xddefff)
    for(let i=0;i<36;i++){
      const cloud=ellipsoid((i%2?1:-1)*(25+i%12),-5+Math.sin(i)*2,i*17%90-45,6,2,5,fluff)
      moving.push(cloud)
    }
    for(let i=0;i<24;i++){
      const group=new T.Group()
      group.position.set(Math.sin(i*47)*34,-14-(i%4)*2,(i*31)%90-45)
      for(let j=0;j<7;j++){
        const cloud=mesh(globe,fluff,j*2,Math.sin(j*5+i)*1.5,Math.cos(j*3)*3,group)
        cloud.scale.set(4,2+Math.sin(i+j),4)
      }
      scene.add(group)
      moving.push(group)
    }
  }else{
    train=buildExpress({T,scene,mesh,matte,neon,box,white,accent,rubber,glass,steel,roof,moving})
    const meadow=new T.PlaneGeometry(145,164,112,140)
    const grass=meadow.attributes.position
    const shades=[]
    for(let i=0;i<grass.count;i++){
      const x=grass.getX(i),z=grass.getY(i)
      const d=Math.min(1,Math.max(0,(Math.abs(x)-5)/9))
      const y=d*(.44*Math.sin(.68*x+.14*z)+.38*Math.cos(.4*z)+.17*Math.sin(.8*z+x))
      grass.setZ(i,y)
      const hue=.39+.05*Math.sin(.2*x+.3*z)
      const c=new T.Color().setHSL(hue,.32,.105+.025*y+.012*Math.sin(3*z+x))
      shades.push(c.r,c.g,c.b)
    }
    meadow.setAttribute('color',new T.Float32BufferAttribute(shades,3))
    const ground=mesh(meadow,new T.MeshStandardMaterial({vertexColors:true,flatShading:true}),0,-3.16,0)
    ground.rotation.x=-Math.PI/2
    box(9,.26,150,matte(0x45434e),0,-3.04,0)
    for(const side of [-1,1]){
      box(.16,.28,150,steel,side*1.85,-2.65,0)
      for(const z of [-5,-3.5,4.1,5.6]){
        const wheel=cylinder(.61,.42,rubber,side*1.85,-2,z)
        wheel.rotation.set(0,0,Math.PI/2)
      }
    }
    for(let i=0;i<60;i++)moving.push(box(5.3,.12,.36,rubber,0,-2.83,i*1.5-45))
    const pine=matte(0x123d38),rock=matte(0x58647b)
    for(let i=0;i<70;i++){
      const tree=new T.Group()
      tree.position.set((i%2?1:-1)*(13+i%11),-3,i*13%90-45)
      const h=3+Math.sin(i)*1.4
      for(let j=0;j<3;j++)mesh(new T.ConeGeometry(1.4-j*.3,h*.68,10),pine,0,h*(.49+j*.23),0,tree)
      mesh(new T.CylinderGeometry(.12,.22,h*.43,8),rubber,0,h*.2,0,tree)
      scene.add(tree);moving.push(tree)
    }
    // A faceted mountain ridge, with snow following the local elevation.
    const ridgeMaterial=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide})
    for(const side of [-1,1]){
      const ridge=new T.PlaneGeometry(138,38,105,24)
      const points=ridge.attributes.position,colors=[]
      for(let i=0;i<points.count;i++){
        const z=points.getX(i),d=points.getY(i)+19
        const u=z+side*7
        const peak=12+5*Math.sin(u*.21)+2*Math.cos(u*.52)+1.3*Math.sin(u*1.3)
        const v=Math.max(0,1-Math.abs(d-19-3*Math.cos(.31*u))/20)
        const y=-5+peak*v+Math.sin(d*4+u)*1.25
        points.setXYZ(i,side*(18+d),y,z)
        const c=new T.Color(y>6.7+Math.sin(u*.65)?0xfff4e5:y>2?0x777a95:0x405675)
        colors.push(c.r,c.g,c.b)
      }
      ridge.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      mesh(ridge,ridgeMaterial,0,0,0)
    }
  }
  let inside=false,portrait=false
  return {
    camera(position,target,seat,preview,aspect){
      inside=Boolean(preview&&seat)
      portrait=aspect<.92
      if(inside){
        position.set(seat.x,1.61,seat.z-.03)
        const dir=Math.sign(seat.x)
        const side=Math.abs(seat.x)>w-1.2
        target.set(seat.x+(side?dir*2:-dir*.9),side?1.2:1.45,side?seat.z+((seat.z/.925)-seat.z)*2.5:seat.z-3.5)
        return portrait?94:80
      }
      if(portrait){
        const scale=Math.max(1,.5/aspect,760/window.innerHeight)
        position.set(-1,25*scale,9*scale)
        target.set(0,0,0)
        return 54
      }
      if(plane){
        position.set(-13,19,3)
        target.set(0,0,.18)
      }else{
        position.set(-16,20,-5)
        target.set(0,0,-2.25)
      }
      return aspect<1.25?52:43
    },
    animate(t,cam){
      roof.visible=inside&&cam.position.y<3.02
      nearWall.visible=inside||portrait||cam.position.y<8
      train?.update(cam,inside)
      for(let i=0;i<moving.length;i++){
        const obj=moving[i]
        if(obj.userData.start===undefined)obj.userData.start=obj.position.z
        obj.position.z=(obj.userData.start+45+t*(plane?2:9))%90-45
      }
    }
  }
}
