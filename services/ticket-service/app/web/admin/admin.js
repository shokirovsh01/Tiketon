const $=s=>document.querySelector(s)
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})
const charts=[]
const palette=[0x3957ff,0xff815a]
function chart(id,data){
  const host=$(id)
  if(!window.THREE)return
  const T=THREE, ring=id==='#ring'
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  const scene=new T.Scene(),group=new T.Group(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
  scene.add(group,new T.HemisphereLight(0xffffff,0xc0cdff,1.85))
  const sun=new T.DirectionalLight(0xffffff,2.1)
  sun.position.set(-3,8,4)
  scene.add(sun)
  const canvas=renderer.domElement
  host.replaceChildren(canvas)
  canvas.setAttribute('aria-label','Перетащите для поворота графика. Точные значения даны в таблице.')
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  function piece(geometry,i,x,y){
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:palette[i],roughness:.38}))
    mesh.position.set(x,y,0)
    group.add(mesh)
    return mesh
  }
  const max=Math.max(1,...data.map(v=>v[0]+v[1]))
  if(ring){
    let a=.22
    data[0].forEach((n,i)=>{
      if(!n)return
      const angle=n/max*2*Math.PI
      const b=a+angle-(n===max?0:Math.min(.035,angle*.12))
      const s=new T.Shape()
      s.absarc(0,0,2,a,b,false)
      s.absarc(0,0,1.13,b,a,true)
      s.closePath()
      const mesh=piece(new T.ExtrudeGeometry(s,{depth:.58,bevelThickness:.05,bevelSize:.04,bevelSegments:4,curveSegments:80}),i,0,-.29)
      mesh.rotation.x=-Math.PI/2
      a+=angle
    })
  }else{
    data.forEach((values,index)=>{
      let base=-1.45
      values.forEach((n,i)=>{
        if(!n)return
        const height=3*n/max
        piece(new T.CylinderGeometry(.46,.46,height,56),i,(index-(data.length-1)/2)*1.64,base+height/2)
        base+=height
      })
    })
  }
  camera.position.set(0,ring?8:3,10)
  camera.lookAt(0,0,0)
  const draw=()=>renderer.render(scene,camera)
  const size=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    const ratio=w/h, y=Math.max(ring?1.95:1.9,(ring?2.4:data.length*.82)/ratio)
    Object.assign(camera,{left:-ratio*y,right:ratio*y,top:y,bottom:-y})
    if(!ring){
      const labels=document.querySelector('#labels')
      labels.style.width=(data.length*1.64*h/(2*y))+'px'
      labels.style.margin='auto'
    }
    camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
    draw()
  })
  size.observe(host)
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return
    const next=group.rotation.y+e.movementX*.012
    group.rotation.y=ring?next:Math.max(-.52,Math.min(.52,next))
    draw()
  }
  let frame
  const start=performance.now()
  function animate(now){
    const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-start)/700)
    group.scale.y=1-Math.pow(1-t,3)
    if(!ring)group.position.y=-1.45*(1-group.scale.y)
    draw()
    if(t<1)frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate)
  charts.push(()=>{
    size.disconnect()
    cancelAnimationFrame(frame)
    group.children.forEach(m=>{m.material.dispose();m.geometry.dispose()})
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  })
}
function money(totals){
  return Array.from(totals,([currency,cents])=>fmt(cents/100)+' '+currency).join(' · ')||'—'
}
function render(rows){
  const events=new Map(), totals=new Map()
  let sold=0,cancel=0
  for(const row of rows){
    const key=row.event_id
    const item=events.get(key)||{id:key,title:'Событие №'+key,values:[0,0],money:new Map()}
    if(row.title)item.title=row.title
    const active=row.status==='confirmed'
    item.values[active?0:1]+=row.count
    if(active){
      sold+=row.count
      if(row.currency)for(const map of [totals,item.money]){
        map.set(row.currency,(map.get(row.currency)||0)+Math.round(Number(row.amount)*100))
      }
    }else cancel+=row.count
    events.set(key,item)
  }
  const list=[...events.values()].sort((a,b)=>b.values[0]+b.values[1]-a.values[0]-a.values[1])
  $('#sold').textContent=fmt(sold)
  $('#cancel').textContent=fmt(cancel)
  $('#ratio').textContent=fmt(100*cancel/(sold+cancel||1))+'%'
  $('#money').textContent=sold?money(totals):'0'
  $('#count').textContent='Всего оформлено · '+fmt(sold+cancel)
  $('tbody').replaceChildren()
  $('#labels').replaceChildren()
  for(const [i,item] of list.entries()){
    const tr=$('tbody').insertRow()
    for(const text of ['№'+item.id+' · '+item.title,...item.values,item.values[0]?money(item.money):'0'])tr.insertCell().textContent=text
    if(i<5){
      const label=document.createElement('span')
      label.textContent='№'+item.id+' · '+(item.values[0]+item.values[1])
      label.title=item.title
      $('#labels').append(label)
    }
  }
  $('#report').hidden=false
  $('.charts').hidden=!list.length
  $('#status').textContent=list.length?'':'За этот период билетов нет.'
  if(list.length){
    try{
      chart('#bars',list.slice(0,5).map(item=>item.values))
      chart('#ring',[[sold,cancel]])
    }catch{ $('.charts').hidden=true }
  }
}
let revision=0
async function load(){
  const id=++revision
  charts.splice(0).forEach(dispose=>dispose())
  $('#report').hidden=true
  $('#status').textContent='Загружаем статистику…'
  $('#login').hidden=true
  try{
    const response=await fetch('/tickets/admin/stats?days='+$('#period').value,{
      headers:{Authorization:'Bearer '+(sessionStorage.access_token||'')},cache:'no-store'
    })
    if(id!==revision)return
    if([401,403].includes(response.status)){
      $('.actions').hidden=true
      $('#login').hidden=false
      $('#status').textContent='Статистика доступна только администраторам.'
      return
    }
    if(!response.ok)throw Error()
    const {rows}=await response.json()
    if(id!==revision)return
    $('.actions').hidden=false
    render(rows)
  }catch{
    if(id===revision)$('#status').textContent='Не удалось получить данные. Обновите страницу.'
  }
}
const period=$('#period'),menu=$('#period-menu')
const choices=[...menu.querySelectorAll('button')]
function toggleMenu(open,focus=false){
  menu.hidden=!open
  period.setAttribute('aria-expanded',String(open))
  if(open)choices.find(item=>item.value===period.value).focus({preventScroll:true})
  else if(focus)period.focus({preventScroll:true})
}
period.onclick=()=>toggleMenu(menu.hidden)
period.onkeydown=e=>{
  if(['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault()
    toggleMenu(true)
  }
}
menu.onkeydown=e=>{
  const i=choices.indexOf(document.activeElement)
  const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:choices.length-1}[e.key]
  if(next!==undefined){
    e.preventDefault()
    choices[(next+choices.length)%choices.length].focus()
  }else if(e.key==='Escape'){
    e.preventDefault()
    toggleMenu(false,true)
  }
}
for(const item of choices)item.onclick=()=>{
  const changed=period.value!==item.value
  period.value=item.value
  period.querySelector('span').textContent=item.textContent
  period.setAttribute('aria-label','Дата покупки, '+item.textContent)
  for(const option of choices)option.setAttribute('aria-checked',String(item===option))
  toggleMenu(false,true)
  if(changed)load()
}
for(const type of ['pointerdown','focusin'])document.addEventListener(type,e=>{
  if(!menu.hidden&&!period.parentElement.contains(e.target))toggleMenu(false)
})
$('#refresh').onclick=load
window.onpageshow=e=>{if(e.persisted)load()}
load()
