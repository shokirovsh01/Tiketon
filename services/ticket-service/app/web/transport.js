// Exploded cabin view with a roof that closes as the camera enters.
function createTransport({T,scene,mesh,matte,neon,box,mode,V}){
  const vip=mode==='private',plane=mode==='flight'||vip, w=vip?2.12:plane?3.98:2.91
  const white=matte(0xe0edf7), steel=matte(0x738eaf), rubber=matte(0x121b31)
  const accent=matte(vip?0xd7ab65:plane?0x741837:0x008971), glass=matte(0x172541)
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
  function cylinder(r,len,mat,x,y,z){
    const m=mesh(new T.CylinderGeometry(r,r,len,36),mat,x,y,z)
    m.rotation.x=Math.PI/2
    return m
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
    if(!plane)box(.18,.34,12,white,w*side,2.37,0,wall)
    box(.075,.04,12,lights,side*.52,.023,0)
    if(!plane)for(let i=0;i<=6;i++){
      box(.18,1.26,.26,white,w*side,1.59,2*i-6,wall)
    }
    box(.25,.06,12,lights,(w-.06)*side,2.22,0,wall)
    box(.26,.1,12,accent,(w-.05)*side,2.54,0,wall)
    box(.82,.56,12,white,(w-.38)*side,2.77,0,roof)
    box(.075,.03,12,lights,1.04*side,3.04,0,roof)
  }
  box(w*2,.25,12,white,0,3.2,0,roof)
  for(const dir of [-1,1]){
    box(vip?3.25:plane?5.32:w*2,.34,.35,accent,0,2.67,dir*6)
    box(vip?3.25:plane?5.35:w*2,2.75,.12,white,0,1.29,dir*6)
    // Close the entire cabin end behind the door, including the window seats.
    box(w*2,3.12,.09,white,0,1.55,dir*6,roof)
    box(w*2-.12,.045,.07,lights,0,2.46,dir*5.91,roof)
    for(const side of [-1,1]){
      box(.05,2.34,.04,steel,side*(w-.45),1.17,dir*5.91,roof)
    }
    box(1.46,2.36,.16,steel,0,1.18,dir*5.93)
    box(1.22,2.22,.19,white,0,1.11,dir*5.9)
    box(.74,.45,.11,glass,0,1.55,dir*5.82)
  }
  const moving=[],landscape=[]
  let train,jet
  if(plane){
    jet=buildJet({T,scene,mesh,matte,neon,box,white,rubber,glass,steel,cylinder,nearWall,vip})
  }else{
    train=buildExpress({T,scene,mesh,matte,neon,box,white,accent,rubber,glass,steel,roof,moving})
    const meadow=new T.PlaneGeometry(240,400,138,194)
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
    box(9,.26,364,matte(0x45434e),0,-3.04,0)
    for(const side of [-1,1]){
      box(.16,.28,364,steel,side*1.85,-2.65,0)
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
      scene.add(tree);moving.push(tree);landscape.push([tree,tree.position.x,Math.sign(tree.position.x)])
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
      landscape.push([mesh(ridge,ridgeMaterial,0,0,0),0,side])
    }
  }
  let inside=false,portrait=false
  return {
    camera(position,target,seat,preview,aspect){
      inside=Boolean(preview&&seat)
      portrait=aspect<.92
      if(inside){
        position.set(seat.x-Math.sign(seat.x)*.12,1.61,seat.z-.06)
        const dir=Math.sign(seat.x)
        const side=vip||Math.abs(seat.x)>w-1.2
        target.set(seat.x+(side?dir*2:-dir*.9),side?1.34:1.45,side?seat.z-.25:seat.z-3.5)
        return portrait?85:68
      }
      if(portrait){
        const scale=Math.max(1,.5/aspect,760/window.innerHeight)
        position.set(-1,25*scale,9*scale)
        target.set(0,0,0)
        return 54
      }
      if(plane){
        position.set(vip?-10:-14,vip?19:22,-4)
        target.set(0,0,-1.2)
      }else{
        position.set(-16,20,-5)
        target.set(0,0,-2.25)
      }
      return aspect<1.25?52:43
    },
    animate(t,cam,outside){
      roof.visible=inside&&cam.position.y<3.02
      nearWall.visible=outside||inside||portrait||cam.position.y<8
      jet?.update(t,cam,inside,outside)
      if(train)scene.fog.density=.009*Math.min(1,36/Math.max(1,cam.position.length()))
      train?.update(cam,inside,outside)
      for(const [node,x,side] of landscape)node.position.x=x+side*Math.max(0,side*cam.position.x-11)
      for(let i=0;i<moving.length;i++){
        const obj=moving[i]
        if(obj.userData.start===undefined)obj.userData.start=obj.position.z
        obj.position.z=(obj.userData.start+45+t*(plane?2:9))%90-45
      }
    }
  }
}
