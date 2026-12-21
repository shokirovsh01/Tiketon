// Silkline express. Each cross-section is defined by station, half-width,
// roof height and sill height. All glazing and lights follow the same skin.
function buildExpress({T,scene,mesh,matte,neon,box,white,accent,rubber,glass,steel,roof,moving}){
  const pearl=new T.MeshStandardMaterial({color:0xeaf2fc,roughness:.25,metalness:.18})
  const teal=new T.MeshStandardMaterial({color:0x037364,roughness:.28,metalness:.25})
  const windowGlass=new T.MeshStandardMaterial({color:0x10273a,roughness:.14,metalness:.42})
  const lamp=neon(0xfff9d6),ice=neon(0x86ffed)
  const sections=[
    [0,2.91,3.13,-1.53],[1.6,2.91,3.12,-1.53],[2.5,2.87,3.02,-1.53],
    [3.5,2.78,2.69,-1.52],[4.7,2.63,2.01,-1.52],[5.7,2.48,1.32,-1.5],
    [6.9,2.22,.76,-1.48],[8.1,1.87,.39,-1.42],[8.9,1.36,.15,-1.31],
    [9.3,.73,-.07,-1.17],[9.47,.17,-.35,-.87],[9.48,0,-.61,-.61]
  ]
  const curve=new T.CatmullRomCurve3(sections.map(([z,w,h])=>new T.Vector3(w,h,z)))
  function profile(d,angle,pad){
    let j=0
    while(j<sections.length-2&&sections[j+1][0]<d)j++
    const a=sections[j],b=sections[j+1],k=(d-a[0])/(b[0]-a[0])
    const p=curve.getPoint((j+k)/(sections.length-1))
    const base=a[3]+(b[3]-a[3])*k
    const power=v=>Math.sign(v)*Math.pow(Math.abs(v),.58)
    return [(p.x+pad)*power(Math.sin(angle)),(p.y+base)/2+((p.y-base)/2+pad)*power(Math.cos(angle)),-6-p.z]
  }
  function panel(mat,start,end,left,right,pad=0,rows=36,cols=30){
    const geo=new T.BufferGeometry(),xyz=[],uv=[],indices=[]
    for(let i=0;i<=rows;i++){
      const u=i/rows
      for(let j=0;j<=cols;j++){
        const v=j/cols,t=left(u)+(right(u)-left(u))*v
        const z=start(v)+(end(v)-start(v))*u
        xyz.push(...profile(z,t,pad));uv.push(v,u)
        const m=i*(cols+1)+j
        if(i&&j)indices.push(m-cols-2,m-cols-1,m,m-cols-2,m,m-1)
      }
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices);geo.computeVertexNormals()
    mat.side=T.DoubleSide
    return mesh(geo,mat,0,0,0)
  }
  const c=x=>()=>x
  panel(pearl,c(0),c(9.48),c(-Math.PI),c(Math.PI),0,78,72)
  panel(teal,c(0),c(9.4),c(1.99),c(2*Math.PI-1.99),.013)
  panel(windowGlass,v=>2.12+.33*(2*v-1)**2,v=>5.96-.85*(2*v-1)**2,u=>-.98+.3*u,u=>.98-.3*u,.032)
  panel(steel,c(2.16),c(5.97),c(-.003),c(.003),.045,28,2)
  for(const s of [-1,1]){
    panel(teal,c(0),c(8.56),u=>s*(1.57-.55*u*u),u=>s*(1.67-.55*u*u),.029,45,4)
    panel(windowGlass,c(.38),v=>3.24+v*.95,c(s*1.045),c(s*1.424),.04,30,8)
    panel(windowGlass,v=>6.18+v*.84,v=>8.38-.19*v,u=>s*(.73-.4*u),u=>s*(1.29-.5*u),.036)
    panel(lamp,c(6.54),c(8.18),u=>s*(.78-.35*u),u=>s*(.88-.35*u),.055,20,3)
    panel(ice,c(6.99),c(8.18),u=>s*(1.04-.43*u),u=>s*(1.08-.43*u),.058,20,3)
    for(let j=0;j<4;j++)panel(steel,c(.55),c(1.85),c(s*(.48+.075*j)),c(s*(.50+.075*j)),.009,4,2)
    box(.18,.28,12,teal,s*2.95,-.34,0)
    box(.19,.04,12,ice,s*2.95,-.16,0)
    for(let i=0;i<6;i++){
      box(.12,1.85,2.6,windowGlass,s*2.93,1.32,9.7+i*3.22)
      box(.13,.11,2.58,steel,s*2.95,2.21,9.7+i*3.22)
    }
    box(.18,.34,23,teal,s*2.91,-.37,19.6)
    box(.075,.045,21,steel,s*2.35,2.86,19.2)
    for(let i=0;i<27;i++){
      const join=box(.28,.08,.16,steel,s*1.86,-2.56,i*3.33-45)
      moving.push(join)
    }
  }
  box(5.82,1.45,12,white,0,-.81,0)
  box(5.34,.44,14,rubber,0,-1.7,0)
  box(5.82,4.4,1.18,pearl,0,.68,6.58)
  for(let i=0;i<6;i++)box(5.59,4.14,.09,i%2?rubber:steel,0,.49,7.23+i*.13)
  box(5.82,4.32,24,pearl,0,.61,19.96)
  box(2.45,.17,4.2,steel,0,2.85,12)
  for(let j=0;j<15;j++)box(2.05,.035,.065,rubber,0,2.955,10.37+j*.23)
  // Soft contact shadows anchor the running gear to the track.
  const bitmap=document.createElement('canvas')
  bitmap.width=256;bitmap.height=128
  const ctx=bitmap.getContext('2d')
  ctx.filter='blur(10px)';ctx.fillStyle='rgba(5,9,23,.8)'
  ctx.fillRect(28,20,208,114)
  const shadow=mesh(new T.PlaneGeometry(9,51),new T.MeshBasicMaterial({map:new T.CanvasTexture(bitmap),transparent:true,depthWrite:false}),.55,-2.46,4.8)
  shadow.rotation.x=-Math.PI/2
  const canopy=new T.Group()
  const glowMap=document.createElement('canvas')
  glowMap.width=glowMap.height=128
  const g=glowMap.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64)
  r.addColorStop(0,'#fffbd9');r.addColorStop(.14,'#fffaba90');r.addColorStop(1,'#ffd96700')
  g.fillStyle=r;g.fillRect(0,0,128,128)
  const glow=new T.SpriteMaterial({map:new T.CanvasTexture(glowMap),transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  for(const side of [-1,1]){
    const flare=new T.Sprite(glow)
    flare.position.set(...profile(7.37,.65*side,.11))
    flare.scale.set(1.7,1.55,1);scene.add(flare)
  }
  scene.add(canopy)
  box(5.78,.17,12,pearl,0,3.1,0,canopy)
  for(const side of [-1,1])box(.14,.06,12,accent,side*2.66,3.21,0,canopy)
  const sideGlass=new T.Group()
  scene.add(sideGlass)
  for(const side of [-1,1]){
    box(.26,.59,12.03,pearl,side*2.825,2.795,0,sideGlass)
    box(.085,1.34,11.95,windowGlass,side*2.968,1.59,0,sideGlass)
    box(.11,.067,11.9,steel,side*2.975,2.245,0,sideGlass)
    for(let n=0;n<=6;n++)box(.095,1.34,.124,pearl,side*2.98,1.59,n*1.94-5.82,sideGlass)
    for(const z of [-6.7,-3.8,4.5,9.7,12.4,27.6,30.4]){
      const wheel=mesh(new T.CylinderGeometry(.676,.676,.42,24),rubber,side*1.86,-1.84,z)
      wheel.rotation.z=Math.PI/2
      const axle=mesh(new T.CylinderGeometry(.39,.39,.44,20),steel,side*1.86,-1.84,z)
      axle.rotation.z=Math.PI/2
    }
  }
  box(4.93,.65,24,rubber,0,-1.75,19.96)
  return {update(cam,inside,outside){
    sideGlass.visible=outside||!inside&&cam.position.y<6
    const slide=outside?0:T.MathUtils.smoothstep(cam.position.y,5,15)
    canopy.visible=!inside&&slide<1
    canopy.position.z=slide*12.3
    canopy.position.y=-slide*.34
  }}
}
