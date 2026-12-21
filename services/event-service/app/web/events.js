const $ = selector => document.querySelector(selector)
const ZONE = 'Asia/Dushanbe'
const SIZE = 12
const CATEGORIES = {concert:'Концерты',theatre:'Театр',exhibition:'Выставки',flight:'Самолёт',train:'Поезд',bus:'Автобус',cinema:'Кино',park:'Парк',ocean:'Океанариум',opera:'Опера'}
const LAYOUT_TAGS = {'flight-36':'АВИА','private-8':'JET','rail-24':'ПОЕЗД','bus-24':'АВТОБУС','cinema-48':'КИНО','park-24':'ПАРК','ocean-24':'ОКЕАН','opera-60':'ОПЕРА'}

const params = new URLSearchParams(location.search)
const filters = {city:params.get('city')||'',category:params.get('category')||'',date:params.get('date')||''}
let page = 0, revision = 0

// Сегодняшняя дата в Душанбе в виде ГГГГ-ММ-ДД.
const today = new Intl.DateTimeFormat('en-CA',{timeZone:ZONE}).format(new Date())

async function api(path){
  const response = await fetch(path)
  const body = await response.json().catch(()=>({}))
  if(!response.ok)throw Error(body.error?.message||'Сервис временно недоступен')
  return body
}
const price = event => Number(event.price)
  ? Number(event.price).toLocaleString((window.ticketLocale||'ru-RU'),{maximumFractionDigits:2})+' '+event.currency
  : 'Бесплатно'
const when = (event,options) => new Date(event.date_time).toLocaleString((window.ticketLocale||'ru-RU'),{timeZone:ZONE,...options})
const past = event => new Date(event.date_time) < new Date()
const kind = event => CATEGORIES[event.category]||event.category

function fillPoster(root,event){
  const canvas=root.querySelector('canvas')
  if(root.classList?.contains('card')){
    canvas.classList.add('pending')
    const observer=new IntersectionObserver(entries=>{
      if(!canvas.isConnected){observer.disconnect();return}
      if(!entries[0].isIntersecting)return
      observer.disconnect()
      ribbon(canvas,event)
      canvas.classList.remove('pending')
    },{rootMargin:'120px'})
    observer.observe(canvas)
    canvas.stopObserving=()=>observer.disconnect()
  }else ribbon(canvas,event)
  const word = event.title.split(' ').find(part=>part.length>3)||event.title
  const label = LAYOUT_TAGS[event.seat_layout]||word.toUpperCase().slice(0,16)
  const strong = root.querySelector('.poster strong')
  strong.textContent = label
  // Длинное слово уменьшается, а не обрезается.
  strong.style.setProperty('--fit',Math.min(1,8/label.length))
  root.querySelector('.poster small').textContent = kind(event)+' / '+event.city
}
function tilt(el){
  if(!matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches)return
  el.onpointermove = e=>{
    const box = el.getBoundingClientRect()
    const x = (e.clientX-box.left)/box.width-.5, y = (e.clientY-box.top)/box.height-.5
    el.style.transform = `perspective(900px) rotateY(${x*6}deg) rotateX(${-y*6}deg)`
  }
  el.onpointerleave = ()=>el.style.transform = ''
}
function card(event,index){
  const el = $('#card').content.firstElementChild.cloneNode(true)
  el.style.setProperty('--delay',Math.min(index,5)*48+'ms')
  fillPoster(el,event)
  el.href = '/events/?id='+event.id
  el.querySelector('.date').textContent = when(event,{day:'numeric',month:'long',weekday:'short',hour:'2-digit',minute:'2-digit'})
  el.querySelector('h2').textContent = event.title
  el.querySelector('p').textContent = event.venue_name
  el.querySelector('.foot b').textContent = price(event)
  el.querySelector('.foot span').textContent = event.available_tickets ? 'Осталось: '+event.available_tickets : 'Билетов нет'
  el.classList.toggle('gone',!event.available_tickets)
  tilt(el)
  if(!window.discover)return el
  const item=document.createElement('div')
  item.className='catalog-item'
  item.append(el,discover.heart(event))
  return item
}
function notice(text,retry){
  const box = $('#notice')
  box.textContent = text
  if(retry){
    const button = document.createElement('button')
    button.textContent = 'Повторить'
    button.onclick = retry
    box.append(button)
  }
}

function syncFilters(){
  const query = new URLSearchParams(Object.entries(filters).filter(([,value])=>value)).toString()
  history.replaceState(null,'','/events/'+(query&&'?'+query))
  $('#city').value = filters.city
  $('#city').dispatchEvent(new Event('sync'))
  $('#date').value = filters.date
  $('#clear').hidden = !query
  for(const button of document.querySelectorAll('#categories button'))
    button.setAttribute('aria-pressed',String(button.value===filters.category))
  for(const button of document.querySelectorAll('#days button'))
    button.setAttribute('aria-pressed',String(button.value===filters.date))
}
function setFilter(changes){
  Object.assign(filters,changes)
  if('category' in changes){
    updatePass()
    if(motionAllowed.matches)deck.animate([
      {transform:'rotateY(-15deg)'},{transform:'rotateY(72deg) rotateZ(7deg)'},{transform:'rotateY(-15deg)'}
    ],{duration:510,easing:'cubic-bezier(.2,.65,.3,1)'})
  }
  syncFilters()
  load(true)
}
async function load(reset){
  const version = ++revision
  if(reset){
    document.querySelectorAll('#cards canvas').forEach(c=>c.stopObserving?.())
    page = 0
    $('#cards').replaceChildren(...Array.from({length:3},()=>{
      const el = document.createElement('div')
      el.className = 'card loading'
      return el
    }))
  }
  $('#more').hidden = true
  notice('')
  const query = new URLSearchParams({page:page+1,size:SIZE})
  if(filters.city)query.set('city',filters.city)
  if(filters.category)query.set('category',filters.category)
  if(filters.date)query.set('date',filters.date)
  else query.set('date_from',today)
  try{
    const result = await api('/events?'+query)
    // Пока шёл запрос, могли выбрать другой фильтр.
    if(version!==revision)return
    page = result.page
    if(reset)$('#cards').replaceChildren()
    $('#cards').append(...result.items.map(card))
    $('#more').hidden = page*SIZE>=result.total
    if(!result.total)notice('Ничего не нашлось. Попробуйте другую дату, город или категорию.')
  }catch(error){
    if(version!==revision)return
    if(reset)$('#cards').replaceChildren()
    notice(error.message,()=>load(reset))
  }
}
async function loadCities(){
  try{
    const cities = new Set()
    for(let page=1;page<=100000;page++){
      const venues = await api('/venues?size=100&page='+page)
      for(const venue of venues.items)cities.add(venue.city)
      if(!venues.items.length||page*100>=venues.total)break
    }
    if(filters.city)cities.add(filters.city)
    $('#city').append(...[...cities].sort().map(city=>new Option(window.TK?.places.find(p=>p.id===city)?.name||city,city)))
    $('#city').value = filters.city
  }catch{ /* Без списка городов остальные фильтры работают. */ }
}
function showList(){
  $('#list').hidden = false
  for(const [value,label] of [['','Все'],...Object.entries(CATEGORIES)]){
    const button = document.createElement('button')
    button.value = value
    button.textContent = label
    button.onclick = ()=>setFilter({category:value})
    $('#categories').append(button)
  }
  const first = new Date(today+'T00:00:00Z')
  for(let i=0;i<14;i++){
    const day = new Date(first.getTime()+i*864e5)
    const button = document.createElement('button')
    button.value = day.toISOString().slice(0,10)
    button.classList.toggle('weekend',[0,6].includes(day.getUTCDay()))
    for(const [tag,options] of [['small',{weekday:'short'}],['b',{day:'numeric'}],['small',{month:'short'}]]){
      const part = document.createElement(tag)
      part.textContent = day.toLocaleDateString((window.ticketLocale||'ru-RU'),{timeZone:'UTC',...options})
      button.append(part)
    }
    button.onclick = ()=>setFilter({date:filters.date===button.value?'':button.value})
    $('#days').append(button)
  }
  $('#city').onchange = e=>setFilter({city:e.target.value})
  $('#date').onchange = e=>setFilter({date:e.target.value})
  $('#clear').onclick = ()=>setFilter({city:'',category:'',date:''})
  $('#more').onclick = ()=>load(false)
  syncFilters()
  loadCities()
  load(true)
}

async function showEvent(id){
  const root = $('#event')
  root.hidden = false
  root.textContent = 'Загрузка…'
  try{
    const event = await api('/events/'+encodeURIComponent(id))
    const view = $('#details').content.cloneNode(true)
    document.title = event.title+' — Ticketon'
    fillPoster(view,event)
    view.querySelector('.kind').textContent = kind(event)
    view.querySelector('h1').textContent = event.title
    view.querySelector('.date').textContent = when(event,{dateStyle:'full',timeStyle:'short'})
    view.querySelector('.venue').textContent = event.venue_name+', '+event.city
    view.querySelector('.left').textContent = event.available_tickets||'Билетов нет'
    view.querySelector('.foot b').textContent = price(event)
    const buy = view.querySelector('.buy')
    if(past(event))buy.textContent = 'Уже прошло'
    else if(!event.available_tickets){
      buy.textContent='Лист ожидания'
      buy.href=sessionStorage.access_token?'/wallet/?wait='+event.id:'/login/?next='+encodeURIComponent('/wallet/?wait='+event.id)
    }
    else{
      const wallet = '/wallet/?event_id='+event.id
      buy.textContent = event.seat_layout ? 'Выбрать место →' : 'Купить билет →'
      buy.href = sessionStorage.access_token ? wallet : '/login/?next='+encodeURIComponent(wallet)
      view.querySelector('.seats').hidden = !event.seat_layout
    }
    root.replaceChildren(view)
    if(window.discover){
      const group=root.querySelector('article .info')
      const details=document.createElement('div')
      details.className='when-and-where'
      group.querySelector('dl').after(details)
      TK.countdown(details,event)
      TK.weather(details,event)
      root.querySelector('.poster').append(discover.heart(event))
    }
  }catch(error){
    const back = document.createElement('a')
    back.className = 'back'
    back.href = '/events/'
    back.textContent = '← Вся афиша'
    const text = document.createElement('p')
    text.textContent = error.message
    root.replaceChildren(back,text)
  }
}

if(sessionStorage.access_token){
  $('#account').textContent = 'Профиль'
  $('#account').href = '/profile/'
}
// После возврата кнопкой «Назад» остаток и вход могли измениться.
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
params.has('id') ? showEvent(params.get('id')) : showList()

const motionAllowed=matchMedia('(prefers-reduced-motion:no-preference)')
const deck=$('.deck')
function updatePass(){
  const name=CATEGORIES[filters.category]||'Афиша'
  const face=deck.querySelector('.front-pass')
  const number=Object.keys(CATEGORIES).indexOf(filters.category)+2
  face.querySelector('em').textContent=name
  face.querySelector('span').textContent='TK / 0'+number
  face.style.filter='hue-rotate('+((number-1)*27)+'deg)'
}
if(!params.has('id')){
  updatePass()
  document.addEventListener('pointermove',e=>{
    if(!motionAllowed.matches||e.pointerType!=='mouse'||scrollY>320)return
    deck.style.setProperty('--rx',13+(e.clientY/innerHeight-.5)*19+'deg')
    deck.style.setProperty('--ry',-15+(e.clientX/innerWidth-.5)*29+'deg')
  })
}
// A family of folded rings, projected from 3D and sorted back to front.
function ribbon(canvas,event){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const {sin,cos,PI}=Math
  const kindIndex=['concert','theatre','exhibition','flight','train'].indexOf(event.category)
  const hue=([244,321,195,214,168][kindIndex]??232)+event.id%4*6
  const folds=2+event.id%4
  const base=ctx.createRadialGradient(w*.73,h*.28,0,w*.64,h*.38,w*.83)
  base.addColorStop(0,'hsl('+hue+' 84% 58%)')
  base.addColorStop(.69,'hsl('+(hue+16)+' 80% 31%)')
  base.addColorStop(1,'hsl('+(hue+24)+' 85% 16%)')
  const shadow=ctx.createLinearGradient(0,0,w*.74,h*.21)
  shadow.addColorStop(0,'#070d3499')
  shadow.addColorStop(1,'#070d3400')
  function paint(t){
    ctx.fillStyle=base
    ctx.fillRect(0,0,w,h)
    const tilt=.5+sin(t+event.id)*.26
    const lines=[]
    for(let i=0;i<320;i++){
      const a=i*PI/160,twist=a*folds/2+t+event.id
      const point=d=>{
        const r=1+d*cos(twist)+.11*cos(3*a+t)
        const x=r*cos(a),y=r*sin(a),z=d*sin(twist)+.24*sin(3*a+t)
        const depth=y*sin(tilt)+z*cos(tilt)
        const scale=h*.43/(1-depth*.23)
        return [w*.72+scale*(x+.3*y),h*.48+scale*(y*cos(tilt)-z*sin(tilt)-.35*x),depth]
      }
      const p=point(-.39),q=point(.39)
      lines.push({p,q,z:(p[2]+q[2])/2,a})
    }
    lines.sort((a,b)=>a.z-b.z)
    for(const {p,q,a,z} of lines){
      const light=.5+.5*sin(a*folds+t*2)
      ctx.lineWidth=w/235
      ctx.strokeStyle='hsl('+(hue-53+light*100)+' 99% '+(53+light*27+z*12)+'%)'
      ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke()
    }
    ctx.fillStyle=shadow
    ctx.fillRect(0,0,w,h)
  }
  paint(0)
  let frame,last=0,phase=0
  function tick(now){
    if(!canvas.isConnected||!motionAllowed.matches)return
    if(now-last>=40){
      phase+=Math.min(64,now-last)*.0008
      paint(phase)
      last=now
    }
    frame=requestAnimationFrame(tick)
  }
  const poster=canvas.closest('.poster')
  const play=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(tick)}
  const stop=()=>cancelAnimationFrame(frame)
  if(poster.closest('.card')){
    poster.onpointerenter=e=>{if(e.pointerType==='mouse')play()}
    poster.onpointerleave=stop
  }else{
    const observer=new IntersectionObserver(entries=>entries[0].isIntersecting?play():stop())
    observer.observe(poster)
  }
}
