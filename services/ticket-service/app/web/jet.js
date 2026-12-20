// A swept-wing airliner. Longitudinal stations use the same z axis as the seats.
function buildJet({T,scene,mesh,matte,neon,box,white,rubber,steel,cylinder,nearWall,vip}){
  const before=new Set(scene.children)
  let business
  if(vip){
    business=buildBusinessJet({T,scene,mesh,box,nearWall})
  }
  const exterior=new T.Group()
  const fans=[],beacons=[]
  let closed,opened
  const cabin=new Set()
  if(!vip){
  const paint=new T.MeshStandardMaterial({color:vip?0x223764:0xf1f4f7,metalness:vip?.43:.16,roughness:.3,side:T.DoubleSide})
  const blue=new T.MeshStandardMaterial({color:vip?0x102044:0x781535,metalness:.26,roughness:.25,side:T.DoubleSide})
  const ice=neon(vip?0xe5c986:0xf5edf0),metal=matte(0xa3b7cf)
  const glazing=new T.MeshStandardMaterial({color:vip?0x010613:0x0b2447,metalness:.55,roughness:.12,side:T.DoubleSide})
  const silver=matte(vip?0x203458:0xf1f3f6),belly=matte(vip?0x0a1126:0xbec4ce)
  belly.side=T.DoubleSide
  const front=new T.CatmullRomCurve3([
    [-16.4,0,-.72],[-16.24,1.01,-.68],[-15.58,1.98,-.56],[-14,2.87,-.36],
    [-12.7,3.37,-.15],[-11.4,3.76,.06],[-9.6,3.98,.12],[-6,4,.12]
  ].map(([z,r,y])=>new T.Vector3(r,y,z)))
  const back=new T.CatmullRomCurve3([
    [6,4,.12],[10,4,.12],[13,3.84,.24],[16,3.28,.69],
    [19,2.41,1.27],[22,1.42,1.88],[24.8,.52,2.25],[25,.05,2.25]
  ].map(([z,r,y])=>new T.Vector3(r,y,z)))
  const extension=vip?1.2:7.6
  front.points.forEach((p,i)=>{p.z-=extension+(vip?[4.1,4.1,3.9,3.3,2.2,1,0,0][i]:0)})
  back.points.forEach(p=>p.z+=extension)
  function skin(curve,mat,start,end,angle,span,offset=0,parent=scene){
    const shape=new T.BufferGeometry(),xyz=[],idx=[]
    const m=112,n=64
    for(let i=0;i<=m;i++){
      const u=i/m,p=curve.getPoint(start+(end-start)*u)
      for(let j=0;j<=n;j++){
        const a=angle+span*j/n,k=i*(n+1)+j
        xyz.push((p.x+offset)*Math.sin(a),p.y+(.94*p.x+offset)*Math.cos(a),p.z)
        if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
      }
    }
    shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    shape.setIndex(idx);shape.computeVertexNormals()
    return mesh(shape,mat,0,0,0,parent)
  }
  opened=new T.Group();closed=new T.Group()
  scene.add(opened,closed)
  const bridge=sign=>({getPoint:u=>new T.Vector3(4,.12,sign*6+(u-(sign<0?1:0))*extension)})
  for(const curve of [front,back,bridge(-1),bridge(1)]){
    skin(curve,paint,0,1,-Math.PI,Math.PI*2,0,opened)
    skin(curve,belly,0,1,1.93,2*Math.PI-3.86,.018,opened)
  }
  const barrel={getPoint:u=>new T.Vector3(4,.12,u*12-6)}
  skin(barrel,paint,0,1,Math.PI/2,Math.PI,0,opened)
  skin(barrel,belly,0,1,1.93,2*Math.PI-3.86,.018,opened)
  const full={getPoint:u=>u<.25?front.getPoint(u*4):u>.75?back.getPoint((u-.75)*4):new T.Vector3(4,.12,(u-.5)*(24+4*extension))}
  skin(full,paint,0,1,-Math.PI,Math.PI*2,0,closed)
  skin(full,belly,0,1,1.93,2*Math.PI-3.86,.02,closed)
  // Curved windshield with individual panes.
  for(const sign of [-1,1]){
    for(let j=0;j<3;j++){
      const vertices=[],faces=[]
      for(let a=0;a<=12;a++){
        for(let b=0;b<=8;b++){
          const v=a/12,u=b/8,k=a*9+b
          const t=(j+.04+u*.91)/3
          const p=front.getPoint((vip?.42:.385)+.102*t*t+(vip?.19:.11)*v)
          const theta=sign*(.018+t*(1.19-.075*v))
          vertices.push((p.x+.035)*Math.sin(theta),p.y+(.94*p.x+.035)*Math.cos(theta),p.z)
          if(a&&b)faces.push(k-10,k-9,k,k-10,k,k-1)
        }
      }
      const pane=new T.BufferGeometry()
      pane.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      pane.setIndex(faces);pane.computeVertexNormals()
      mesh(pane,glazing,0,0,0)
      if(vip){const pts=[];for(let i=0;i<=8;i++)pts.push(i);for(let i=1;i<=12;i++)pts.push(9*i+8);for(let i=7;i>=0;i--)pts.push(108+i);for(let i=11;i>=0;i--)pts.push(9*i);const path=new T.CatmullRomCurve3(pts.map(i=>new T.Vector3(...vertices.slice(3*i,3*i+3))))
      mesh(new T.TubeGeometry(path,72,.042,6,false),silver,0,0,0)}
    }
  }
  // The interior has real openings. The exterior windows recede with the crown.
  const small=new T.SphereGeometry(1,14,10)
  const letterCanvas=document.createElement('canvas')
  letterCanvas.width=1024;letterCanvas.height=224
  const ctx=letterCanvas.getContext('2d')
  ctx.fillStyle=vip?'#f6e4ba':'#65102c'
  ctx.font=vip?'bold 120px Georgia':'bold 204px Georgia'
  ctx.textAlign='center'
  ctx.fillText(vip?'T  K   /   J E T':'Q A T A R',512,181)
  const logo=new T.CanvasTexture(letterCanvas)
  logo.colorSpace=T.SRGBColorSpace
  for(const s of [-1,1]){
    const wall=s<0?nearWall:scene
    const outline=new T.Shape()
    outline.moveTo(-6,.88);outline.lineTo(6,.88);outline.lineTo(6,2.58);outline.lineTo(-6,2.58);outline.closePath()
    for(let j=0;j<(vip?4:6);j++){
      const hole=new T.Path()
      for(let k=0;k<96;k++){
        const angle=k*Math.PI/48
        hole[k?'lineTo':'moveTo']((j-2.5)*1.85+.49*Math.cos(angle),1.61-.603*Math.sin(angle))
      }
      hole.closePath()
      outline.holes.push(hole)
    }
    const shell=mesh(new T.ExtrudeGeometry(outline,{depth:.1,bevelThickness:.038,bevelSize:.034,bevelSegments:3,curveSegments:32}),white,s*(vip?2.1:3.94),0,0,wall)
    cabin.add(shell)
    shell.rotation.y=s*Math.PI/2
    for(let j=-20;j<=23;j++){
      if([-19,-7,7,20].includes(j))continue
      const z=vip?j*2.25:j*.81+.4
      const obj=mesh(small,glazing,s*3.857,1.06,z,Math.abs(z)<(vip?9.68:6)?closed:scene)
      obj.scale.set(.067,vip?.66:.265,vip?.46:.16)
      if(vip){obj.material=neon(0xacc6d6);obj.position.x=s*3.905;obj.position.z*=1.16;obj.scale.x=.175}
    }
    for(const j of [-19,-7,7,20]){
      const points=[]
      for(let a=0;a<=64;a++){
        const rad=a*Math.PI/32
        const curve=x=>Math.sign(x)*Math.pow(Math.abs(x),.31)
        const angle=1.49+.30*curve(Math.sin(rad))
        points.push(new T.Vector3(s*4.023*Math.sin(angle),.12+3.781*Math.cos(angle),j*.81+.4+.48*curve(Math.cos(rad))))
      }
      mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),70,.027,6),metal,0,0,0,closed)
    }
    const sign=mesh(new T.PlaneGeometry(9,1.77),new T.MeshBasicMaterial({map:logo,transparent:true}),s*3.53,2.04,-11.85)
    if(vip){sign.position.z=-9.8;closed.add(sign)}else{sign.position.y=2.19;sign.position.x=s*3.42}
    sign.rotation.order='YXZ';sign.rotation.y=s*Math.PI/2;sign.rotation.x=-.5
  }
  function plate(points,mat,depth=.1){
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    return mesh(new T.ExtrudeGeometry(shape,{depth,bevelSize:.038,bevelThickness:.044,bevelSegments:2}),mat,0,0,0)
  }
  const rudder=plate(vip?[[9,2.4],[13.9,4.8],[20.9,12.3],[23.5,12.3],[20.4,2.15]]:[[12,2.8],[15.2,4.42],[20.85,11.05],[22.92,11.05],[21.87,2.62]],blue,.24)
  rudder.rotation.y=-Math.PI/2;rudder.position.x=.12
  rudder.position.z=extension
  for(const s of [-1,1]){
    const stripe=plate(vip?[[19.7,9.55],[20.2,10.1],[22.67,10.1],[22.55,9.55]]:[[16.55,5.2],[18.33,7.1],[22.56,9.27],[22.62,8.32]],ice,.018)
    stripe.rotation.y=-Math.PI/2;stripe.position.x=s*.2
    stripe.position.z=extension
    if(!vip){
      stripe.visible=false
      const motif=plate([[14.15,3.37],[15.34,4.41],[17.62,5.12],[17.52,5.89],[16.6,6.35],[18.21,6.29],[18.97,5.82],[19.35,6.03],[17.79,7.56],[18.13,7.69],[20.21,6.67],[22.08,6.65],[22.01,6.08],[20.82,5.6],[21.29,5.08],[22.03,5.17],[22,4.75],[20.4,4.42],[19.11,4.94],[17.64,3.1]],silver,.015)
      motif.rotation.y=-Math.PI/2;motif.position.set(s*.19,0,extension)
      for(const delta of [0,.44]){
        const horn=plate([[18.83+delta,5.91],[20.23+delta,7.76],[22.66,10.31-delta],[20.62+delta,7.71],[19.24+delta,5.93]],silver,.01)
        horn.rotation.y=-Math.PI/2;horn.position.set(s*.19,0,extension)
      }
    }
    function foil(coords,mat,y){
      const piece=plate(coords.map(([x,z])=>[x*s,-z]),mat)
      piece.rotation.order='ZXY'
      piece.rotation.x=-Math.PI/2
      piece.rotation.z=s*.078
      piece.position.y=y
      return piece
    }
    if(vip){
      foil([[2,-1.1],[23.8,4.6],[24.8,7.14],[3,5.9]],paint,-1.43)
      foil([[2,-1.1],[23.8,4.6],[23.9,4.92],[2,-.74]],metal,-1.29)
      foil([[0,20.2],[8.25,23.5],[8.45,24.7],[0,23.2]],paint,11.88)
      box(4.6,.4,2.5,steel,s*4.2,1.65,11.2)
    }else{
    foil([[2.1,-3.8],[9,.52],[21.4,10.4],[21.4,12.12],[9,6.81],[2,5.9]],silver,-1.96)
    foil([[2,5.05],[9,5.94],[21.4,11.78],[21.4,12.12],[9,6.81],[2,5.9]],metal,-1.79)
    for(const d of [5.6,8.2,11.5,15.8,18.7]){
      const z=d<9?6.06+(d-2)*.13:6.92+(d-9)*.43
      const fairing=mesh(small,paint,s*d,-1.94+.078*d,z)
      fairing.scale.set(.14,.14,.93)
      const seam=box(.035,.022,1.55,metal,s*d,-1.767+.078*d,z-1.42)
      seam.rotation.y=-s*.15
    }
    foil([[19.62,9.05],[21.44,10.4],[21.44,12.1],[19.62,11.3]],blue,-1.75)
    foil([[1,16.24],[8.32,21.3],[8.32,22.69],[1,20.16]],silver,1.41).position.z=extension
    const winglet=plate([[10.35,0],[12.05,0],[13.28,2.46],[12.72,2.55]],blue)
    winglet.position.set(s*21.32,-.16,0);winglet.rotation.order='ZYX';winglet.rotation.y=-Math.PI/2;winglet.rotation.z=-s*.24
    }
    const tip=mesh(small,neon(s<0?0xff2445:0x26ffb0),s*21.35,.09,10.53)
    if(vip)tip.position.set(s*24.3,.62,5.8)
    tip.scale.setScalar(.16);beacons.push(tip)
    const start=scene.children.length
    const x=s*9.3
    const strut=plate([[-1.9,-2.35],[.2,-1.85],[1.5,-1.20],[3.65,-1.2],[1.5,-2.81]],steel,.47)
    strut.rotation.y=-Math.PI/2
    strut.position.x=x+.235
    strut.visible=!vip
    const nacelle=mesh(new T.LatheGeometry([[1.46,-3.3],[1.68,-3.37],[1.85,-3.11],[1.93,-1.4],[1.86,.84],[1.51,1.54],[1.24,1.54]].map(v=>new T.Vector2(...v)),52),white,x,-3.89,0)
    nacelle.rotation.x=Math.PI/2
    const rim=mesh(new T.TorusGeometry(1.575,.145,12,54),silver,x,-3.89,-3.33)
    rim.scale.z=1.45
    nacelle.material.side=T.DoubleSide
    cylinder(1.5,.18,rubber,x,-3.89,-3.08)
    cylinder(1.26,1.33,metal,x,-3.89,1.54)
    cylinder(.85,.47,rubber,x,-3.89,2.18)
    const fan=new T.Group()
    scene.add(fan);fans.push(fan);fan.position.set(x,-3.89,-3.22)
    for(let i=0;i<20;i++){
      const angle=i*Math.PI/10
      const blade=box(.128,1.13,.04,steel,.82*Math.cos(angle),.82*Math.sin(angle),0,fan)
      blade.rotation.z=angle-Math.PI/2+.24
    }
    mesh(small,metal,x,-3.89,-3.26).scale.set(.355,.355,.49)
    if(vip){
      for(const part of scene.children.slice(start)){
        part.position.add(new T.Vector3(-s*3.69,5.71,11.1))
      }
    }
  }
  // Scale the exterior independently of the interior and its seat coordinates.
  for(const obj of [...scene.children]){
    if(!before.has(obj)&&!cabin.has(obj))exterior.add(obj)
  }
  if(vip){
    // Keep the entire 12 m cabin aperture clear while shortening the nose and tail.
    for(const obj of [opened,closed]){
      obj.traverse(part=>{
        if(!part.geometry||part.geometry===small)return
        const position=part.geometry.attributes.position
        for(let i=0;i<position.count;i++){
          const z=position.getZ(i)
          if(Math.abs(z)<=6.001)position.setZ(i,z/.62)
          else position.setZ(i,z+Math.sign(z)*(6/.62-6)*Math.max(0,1-(Math.abs(z)-6)/3.9))
        }
        part.geometry.computeVertexNormals()
      })
    }
    exterior.scale.set(.535,.598,.62)
    exterior.position.y=.47
  }
  scene.add(exterior)
  }
  // Layered, wind-driven cloud deck shaded by a second density sample.
  const sky=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{clock:{value:0}},
    vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;uniform float clock;
      float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float noise(vec2 p){
        vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
      }
      float clouds(vec2 p){
        float n=0.;float a=.52;
        for(int i=0;i<6;i++){n+=a*noise(p);p=mat2(1.66,1.28,-1.28,1.66)*p+12.4;a*=.5;}
        return n;
      }
      void main(){
        vec3 d=normalize(dir);
        float sun=pow(max(dot(d,normalize(vec3(.67,.12,-.65))),0.),8.);
        vec3 col=mix(vec3(.96,.79,.73),vec3(.105,.33,.71),smoothstep(-.14,.37,d.y));
        col+=sun*vec3(.5,.32,.12);
        if(d.y<.025){
          vec2 p=d.xz/max(.09,.14-d.y)*3.8+vec2(4.,clock*-.28);
          float h=clouds(p);
          float shade=clouds(p+vec2(.075,.045))-h;
          vec3 water=mix(vec3(.21,.45,.74),vec3(.60,.77,.93),h);
          vec3 vapor=mix(vec3(.53,.64,.84),vec3(1.,.98,.925),smoothstep(.38,.72,h-shade*1.3));
          col=mix(col,mix(water,vapor,smoothstep(.35,.55,h)),smoothstep(.025,.32,-d.y));
        }
        gl_FragColor=vec4(col,1.);
      }`
  })
  const dome=mesh(new T.SphereGeometry(82,40,24),sky,0,0,0)
  dome.renderOrder=-3
  const interiorParts=[...before].filter(obj=>obj.isMesh&&Math.abs(obj.position.z)<=6.01)
  return {update(t,cam,inside,outside){
    dome.position.copy(cam.position)
    sky.uniforms.clock.value=t
    for(const part of interiorParts)part.visible=!outside
    if(business){business(outside,t);return}
    closed.visible=outside
    for(const part of cabin)part.visible=!closed.visible
    opened.visible=!closed.visible
    nearWall.visible=nearWall.visible&&!closed.visible
    for(const part of interiorParts)part.visible=!closed.visible
    fans.forEach(f=>f.rotation.z=t*18)
    beacons.forEach(b=>b.scale.setScalar(.11+.12*Math.pow(Math.max(0,Math.cos(t*7)),12)))
  }}
}
