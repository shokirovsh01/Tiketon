// Independent eight-seat light jet. X is span, -Z is forward.
function buildBusinessJet({T,scene,mesh,box,nearWall}){
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  const paint=(color,metalness=.15,roughness=.31)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
  const enamel=paint(0x162945,.32,.27), underskin=paint(0x0a162a), silver=paint(0xb8c8d7,.46)
  const ivory=paint(0xf3f5fb), seal=paint(0x050815),windows=paint(0x9cbacc,.38,.15)
  const windshield=paint(0x030915,.04,.18)
  const gold=paint(0xdab887), leather=paint(0xdac7a7)
  const hull=new T.Group(),roof=new T.Group(),bulkheads=new T.Group()
  scene.add(hull,roof,bulkheads)
  // z, half-width, crown, belly. The cockpit rises behind the radome.
  const sections=[
    [-17.3,.01,-.12,-.16],[-17.22,.35,.16,-.46],[-16.94,.61,.35,-.68],[-16.4,.88,.53,-.84],
    [-15.1,1.29,.84,-1.04],[-13.1,1.55,1.19,-1.21],[-12.3,1.68,1.43,-1.26],
    [-10.64,1.92,2.61,-1.33],[-9.35,2.07,2.92,-1.37],[-7.7,2.14,3.01,-1.38],
    [-6,2.14,3.02,-1.38],[6,2.14,3.02,-1.38],[8,2.07,2.98,-1.1],
    [10.7,1.72,2.89,-.23],[14.5,.93,2.8,1.26],[16.4,.45,2.75,1.97],[17.3,.04,2.69,2.59]
  ]
  const curve=new T.CatmullRomCurve3(sections.map(([z,r,h])=>V(r,h,z)))
  function at(z,a,d=.0){
    let i=0
    while(i<sections.length-2&&z>sections[i+1][0])i++
    const t=(z-sections[i][0])/(sections[i+1][0]-sections[i][0])
    const p=curve.getPoint((i+t)/(sections.length-1))
    const bottom=T.MathUtils.lerp(sections[i][3],sections[i+1][3],t)
    return V((p.x+d)*Math.sin(a),(p.y+bottom)*.5+((p.y-bottom)*.5+d)*Math.cos(a),z)
  }
  function surface(parent,mat,fn,n=30,m=24){
    const pos=[],idx=[]
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const k=i*(m+1)+j
      pos.push(...fn(i/n,j/m).toArray())
      if(i&&j)idx.push(k-m-2,k-m-1,k,k-m-2,k,k-1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(idx);g.computeVertexNormals()
    return mesh(g,mat,0,0,0,parent)
  }
  function pipe(parent,mat,points,r=.024){
    return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(16,points.length*2),r,8,false),mat,0,0,0,parent)
  }
  function shape(parent,mat,a,b,lo,hi){
    surface(parent,mat,(u,v)=>at(a+(b-a)*(a===-17.3?u*u:u),lo+(hi-lo)*v),104,60)
  }
  const pi=Math.PI
  shape(hull,enamel,-17.3,-6,-pi,pi)
  shape(hull,enamel,6,17.3,-pi,pi)
  shape(hull,underskin,-6,6,pi/2,pi*1.5)
  shape(roof,enamel,-6,6,-pi/2,pi/2)
  const sphere=new T.SphereGeometry(1,32,20)
  function oval(parent,mat,x,y,z,w,h,d){
    const obj=mesh(sphere,mat,x,y,z,parent)
    obj.scale.set(w,h,d)
    return obj
  }
  const fans=[]
  for(const side of [-1,1]){
    // Front and side windscreens with curved aluminium pillars.
    for(const [l,r] of [[.034,.728],[.783,1.385]]){
      const point=(u,v)=>at(-12.34+1.63*u+v*.26+(l>.7?.28:0),side*(l+(r-l)*v+.11*(1-u)),.042)
      surface(hull,windshield,point,24,24)
      const contour=[]
      for(let k=0;k<44;k++){
        const v=(k%11)/11
        contour.push(k<11?point(v,0):k<22?point(1,v):k<33?point(1-v,1):point(0,1-v))
      }
      contour.push(contour[0])
      pipe(hull,silver,contour,.033)
    }
    for(let j=0;j<7;j++){
      const z=(j-3)*1.76
      oval(roof,silver,side*2.094,1.36,z,.105,.569,.388)
      oval(roof,seal,side*2.134,1.36,z,.091,.521,.345)
      oval(roof,windows,side*2.166,1.36,z,.071,.458,.291)
    }
    // Recessed cabin door aft of the windows.
    const door=[]
    for(let j=0;j<=64;j++){
      const a=j/32*pi,f=x=>Math.sign(x)*Math.pow(Math.abs(x),.4)
      door.push(at(6.96+.71*f(Math.cos(a)),side*(1.42+.63*f(Math.sin(a))),.026))
    }
    pipe(hull,silver,door,.018)
    box(.09,.064,.35,silver,side*2.1,1.29,7.13,hull)
    const plaque=document.createElement('canvas')
    plaque.width=512;plaque.height=164
    const c=plaque.getContext('2d')
    c.fillStyle='#eee9df';c.font='bold 66px Arial';c.textAlign='center';c.fillText('T I C K E T O N',256,73)
    c.font='37px Arial';c.fillText('P R I V A T E',256,133)
    const tex=new T.CanvasTexture(plaque);tex.colorSpace=T.SRGBColorSpace
    const logo=mesh(new T.PlaneGeometry(2.14,.71),new T.MeshBasicMaterial({map:tex,transparent:true}),side*2.104,1.32,-7.54,hull)
    logo.rotation.order='YXZ';logo.rotation.y=side*pi/2;logo.rotation.x=-.21
    // Airfoil surfaces taper in thickness and rise slightly at the tip.
    const wing=(u,v,h=1)=>V(side*(1.42+13.44*u),-.17+u*.83+h*(.032+.19*Math.sin(v*pi))*(1-.72*u),-1.18+6.17*u+v*(5.32-3.84*u))
    surface(hull,enamel,wing)
    surface(hull,underskin,(u,v)=>wing(u,v,-1))
    pipe(hull,silver,Array.from({length:21},(_,j)=>wing(j/20,0,0)),.058)
    for(const t of [.17,.76])pipe(hull,underskin,Array.from({length:21},(_,j)=>wing(j/20,t)),.014)
    for(const t of [.25,.58,.82])pipe(hull,silver,Array.from({length:11},(_,j)=>wing(t,.76+.024*j)),.013)
    oval(hull,new T.MeshBasicMaterial({color:side<0?0xff3850:0x68f9cd}),side*14.8,.68,5.53,.085,.068,.46)
    // Aft-mounted turbofan with a separate intake, spinner and exhaust.
    const x=side*3.15,y=2.11,z=10.11
    box(2.2,.32,2.15,enamel,side*2.16,1.89,z,hull)
    const section=[[.8,-2.58],[.96,-2.54],[1.07,-2.19],[1.14,-1],[1.12,.58],[.91,1.91],[.69,2.53],[.61,2.55]]
    const pod=mesh(new T.LatheGeometry(section.map(v=>new T.Vector2(...v)),56),ivory,x,y,z,hull)
    pod.rotation.x=pi/2
    mesh(new T.TorusGeometry(.878,.076,10,48),silver,x,y,z-2.55,hull)
    oval(hull,seal,x,y,z-2.42,.83,.83,.056)
    oval(hull,underskin,x,y,z+2.5,.66,.66,.33)
    const fan=new T.Group()
    fan.position.set(x,y,z-2.49);hull.add(fan);fans.push(fan)
    for(let j=0;j<24;j++){
      const a=j*pi/12
      box(.045,.61,.02,underskin,.46*Math.cos(a),.46*Math.sin(a),0,fan).rotation.z=a-1.27
    }
    oval(hull,silver,x,y,z-2.56,.155,.155,.16)
    surface(hull,enamel,(u,v)=>V(side*6.33*u,8.04+.12*u+Math.sin(v*pi)*.14,13.63+2.2*u+v*(3.26-2.04*u)))
    pipe(hull,silver,[V(0,8.04,13.63),V(side*3.16,8.1,14.73),V(side*6.33,8.16,15.83)],.037)
    // Cabin liner with actual window openings, only visible in section.
    const panel=new T.Shape()
    panel.moveTo(-6,.87);panel.lineTo(6,.87);panel.lineTo(6,2.55);panel.lineTo(-6,2.55);panel.closePath()
    for(let j=0;j<4;j++){
        const cut=new T.Path()
      for(let k=0;k<96;k++){
        const angle=k*pi/48
        cut[k?'lineTo':'moveTo']((j-1.5)*2.7+.57*Math.cos(angle),1.61-.6*Math.sin(angle))
      }
      cut.closePath()
      panel.holes.push(cut)
    }
    const liner=mesh(new T.ExtrudeGeometry(panel,{depth:.07,bevelThickness:.04,bevelSize:.045,bevelSegments:4,curveSegments:30}),leather,side*2.09,0,0,side<0?nearWall:bulkheads)
    liner.rotation.y=side*pi/2
  }
  const profile=new T.Shape([[8.8,2.45],[11.5,3.7],[14.3,7.99],[16.5,7.99],[15.4,2.42]].map(v=>new T.Vector2(...v)))
  const fin=mesh(new T.ExtrudeGeometry(profile,{depth:.18,bevelThickness:.045,bevelSize:.04,bevelSegments:3}),enamel,.09,0,0,hull)
  fin.rotation.y=-pi/2
  for(const s of [-1,1]){
    pipe(hull,silver,[V(s*.14,3.05,15.49),V(s*.14,5.3,15.97),V(s*.14,7.96,16.5)],.046)
    box(.023,.086,2.15,gold,s*.145,7.34,15.22,hull)
  }
  for(const z of [-5.4,-.3,4.2])oval(roof,silver,0,3.027,z,.15,.039,.19)
  return (outside,t)=>{
    roof.visible=outside
    bulkheads.visible=!outside
    if(outside)nearWall.visible=false
    fans.forEach(f=>f.rotation.z=16*t)
  }
}
