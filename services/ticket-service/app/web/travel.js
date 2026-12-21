const travelText=(ru,tg,en)=>({ru,tg,en}[document.documentElement.lang]||ru)
const tripLabel=travelText('Мои поездки','Сафарҳои ман','My journeys')
const tripPoints={'Душанбе':[38.56,68.77],'Дубай':[25.20,55.27],'Ташкент':[41.31,69.28],'Худжанд':[40.28,69.62]}
function routeFor(title){
  const names=(title||'').split('→').map(n=>n.trim())
  if(names.length!==2||names.some(n=>!Object.hasOwn(tripPoints,n)))return null
  const [[a,b],[c,d]]=names.map(n=>tripPoints[n].map(v=>v*Math.PI/180))
  return {names,km:Math.round(6371*Math.acos(Math.min(1,Math.sin(a)*Math.sin(c)+Math.cos(a)*Math.cos(c)*Math.cos(d-b))))}
}
function action(parent,label,handler){
  const btn=document.createElement('button')
  btn.type='button'
  btn.className='trip-btn'
  btn.textContent=label
  btn.onclick=async()=>{
    btn.disabled=true
    try{await handler(btn)}catch(err){btn.textContent=err.message}
    finally{btn.disabled=false}
  }
  parent.append(btn)
  return btn
}
async function subscribe(event,kind,enabled){
  await api('/tickets/me/alerts','POST',{event,kind,enabled,lang:document.documentElement.lang})
}
function travelActions(target,ticket){
  action(target,travelText('В календарь','Ба тақвим','Calendar'),async()=>{
    const res=await fetch('/tickets/'+ticket.id+'/calendar?lang='+document.documentElement.lang,{headers:{Authorization:'Bearer '+sessionStorage.access_token}})
    if(!res.ok)throw Error('Ошибка')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(await res.blob())
    a.download='ticketon.ics'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
  api('/tickets/me/travel').then(data=>{
    let on=data.alerts.some(a=>a.event===ticket.event_id&&a.kind==='reminder')
    const label=()=>on?travelText('Отключить напоминание','Хомӯш кардан','Cancel reminder'):travelText('Напомнить за сутки','Як рӯз пеш ёдрас кунед','Remind me 24h before')
    action(target,label(),async btn=>{
      await subscribe(ticket.event_id,'reminder',!on)
      on=!on
      btn.textContent=label()
    })
  }).catch(()=>{})
}
function globe(canvas){
  let routes=[]
  const ctx=canvas.getContext('2d')
  const R=165,rad=Math.PI/180
  let angle=61,drag=null
  const coast=[
    [[-17,17],[0,37],[11,37],[32,31],[43,13],[51,11],[40,-10],[32,-30],[19,-35],[11,-18],[10,3],[-8,5],[-17,17]],
    [[-10,36],[-9,44],[2,50],[10,54],[18,70],[38,68],[60,72],[100,76],[150,70],[178,64],[148,49],[130,42],[120,23],[108,18],[104,5],[95,16],[87,22],[78,8],[70,22],[55,27],[49,15],[43,13],[33,32],[25,38],[11,44],[-10,36]],
    [[113,-22],[136,-12],[151,-23],[152,-37],[132,-32],[115,-35],[113,-22]],
    [[-165,65],[-120,72],[-58,57],[-80,25],[-97,18],[-123,44],[-165,65]],
    [[-82,9],[-54,4],[-34,-7],[-66,-56],[-78,-13],[-82,9]]
  ]
  function point(lon,lat,r=R){
    const x=(lon-angle)*rad,y=lat*rad,z=Math.cos(x)*Math.cos(y)
    return [320+r*Math.sin(x)*Math.cos(y),202-r*(Math.sin(y)*.88-z*.475),z*.88+Math.sin(y)*.475]
  }
  function line(points,color,width=1){
    ctx.beginPath()
    let visible=false
    for(const [lon,lat,h] of points){
      const [x,y,z]=point(lon,lat,h)
      if(z>0)visible?ctx.lineTo(x,y):ctx.moveTo(x,y)
      visible=z>0
    }
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function draw(){
    ctx.clearRect(0,0,640,400)
    const grad=ctx.createRadialGradient(254,122,10,320,202,170)
    grad.addColorStop(0,'#597bff');grad.addColorStop(.9,'#132c91');grad.addColorStop(1,'#639afc')
    ctx.beginPath();ctx.arc(320,202,R,0,2*Math.PI)
    ctx.fillStyle=grad;ctx.shadowBlur=38;ctx.shadowColor='#356aff';ctx.fill();ctx.shadowBlur=0
    for(let lon=-180;lon<180;lon+=15)line(Array.from({length:91},(_,i)=>[lon,2*i-90]),'#ffffff36')
    for(let lat=-75;lat<=75;lat+=15)line(Array.from({length:181},(_,i)=>[2*i-180,lat]),'#ffffff36')
    for(const p of coast)line(p,'#accfff',2)
    for(const [from,to] of routes){
      const [lat,lon]=tripPoints[from],[a,b]=tripPoints[to]
      line(Array.from({length:41},(_,i)=>[lon+(b-lon)*i/40,lat+(a-lat)*i/40,R+20*Math.sin(i*Math.PI/40)]),'#d6ff59',3)
    }
    for(const [name,[lat,lon]] of Object.entries(tripPoints)){
      const [x,y,z]=point(lon,lat)
      if(z<=0)continue
      ctx.fillStyle='#d6ff59';ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='white';ctx.font='bold 19px Arial'
      const offset={'Ташкент':-21,'Дубай':19,'Душанбе':24,'Худжанд':2}[name]
      const label=window.TK?.city(name)?.name||name
      ctx.fillText(label,x+10,y+offset)
    }
  }
  canvas.setAttribute('aria-label',travelText('Вращайте глобус перетаскиванием','Кураро гардонед','Drag to rotate the globe'))
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.clientX}
  canvas.onpointermove=e=>{if(drag!==null){angle+=(drag-e.clientX)*.6;drag=e.clientX;draw()}}
  canvas.onlostpointercapture=()=>drag=null
  canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){angle+=e.key==='ArrowLeft'?-12:12;draw()}}
  draw()
  return items=>{
    routes=[...new Map(items.map(item=>routeFor(item.title)).filter(Boolean)
      .map(({names})=>[[...names].sort().join('|'),names])).values()]
    draw()
  }
}
async function travelHome(){
  const data=await api('/tickets/me/travel')
  const box=document.createElement('details')
  box.className='journeys-box'
  box.id='journeys'
  box.open=location.hash==='#journeys'
  box.innerHTML='<summary></summary><div class="travel-grid"><canvas tabindex="0" width="640" height="400"></canvas><div class="trip-list"></div></div>'
  const list=box.querySelector('.trip-list')
  const points=travelText('баллов','хол','points')
  box.querySelector('summary').textContent=tripLabel+' · '+data.points+' '+points+' · −'+data.discount+'%'
  const trips=[...new Map(data.trips.map(t=>[t.event,t])).values()].filter(t=>routeFor(t.title))
  const km=trips.reduce((s,t)=>s+routeFor(t.title).km,0)
  const caption=document.createElement('h2')
  caption.textContent=km.toLocaleString(window.ticketLocale)+' km'
  list.append(caption)
  const hint=document.createElement('p')
  hint.textContent=travelText('10 баллов за проход · скидка до 10%','10 хол барои вуруд · тахфиф то 10%','10 points per check-in · up to 10% off')
  list.append(hint)
  const visited=new Set(trips.flatMap(t=>routeFor(t.title).names))
  if(visited.size){
    const cities=document.createElement('p')
    cities.textContent=[...visited].join(' · ')
    list.append(cities)
  }
  for(const t of trips){
    const row=document.createElement('p')
    row.textContent=t.title+' · '+routeFor(t.title).km+' km'
    list.append(row)
  }
  for(const a of data.alerts){
    action(list,(a.kind==='wait'?'⏳':'⏰')+' №'+a.event+' ×',async btn=>{await subscribe(a.event,a.kind,false);btn.remove()})
  }
  $('#tabs').before(box)
  function revealGlobe(){
    if(location.hash!=='#journeys')return
    box.open=true
    requestAnimationFrame(()=>box.scrollIntoView({block:'start'}))
  }
  addEventListener('hashchange',revealGlobe)
  document.querySelector('nav a[href="/wallet/#journeys"]')?.addEventListener('click',revealGlobe)
  revealGlobe()
  const drawRoutes=globe(box.querySelector('canvas'))
  const catalog=window.TK?TK.catalog():fetch('/events?size=100').then(r=>r.json()).then(d=>d.items)
  catalog.then(items=>{
    const upcoming=items.filter(e=>['flight','train','bus'].includes(e.category)&&Date.parse(e.date_time)>Date.now())
    drawRoutes([...trips,...upcoming])
    for(const e of upcoming){
      const link=document.createElement('a')
      link.href='/events/?id='+e.id
      const date=new Date(e.date_time).toLocaleString(window.ticketLocale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dushanbe'})
      link.textContent=e.title+' · '+e.venue_name+' · '+date+' · '+e.price+' '+e.currency+' ↗'
      list.append(link)
    }
  }).catch(()=>{})
  const wait=Number(params.get('wait'))
  if(wait){
    const event=await api('/ui/event/'+wait)
    show(event.title,travelText('Сообщим по почте, если появится место.','Ҳангоми озод шудани ҷой паём мефиристем.','Email me when seats become available.'),travelText('Встать в очередь','Ба навбат','Join waitlist'),async()=>{
      await subscribe(wait,'wait',true)
      location.replace('/wallet/')
    })
  }
}
if(!demo&&!eventId&&sessionStorage.access_token)travelHome().catch(e=>console.warn(e.message))
