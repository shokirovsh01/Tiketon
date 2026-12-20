const $ = selector => document.querySelector(selector)
const ZONE = 'Asia/Dushanbe'
const SIZE = 12
const CATEGORIES = {concert:'Концерты',theatre:'Театр',exhibition:'Выставки',flight:'Самолёт',train:'Поезд'}
const LAYOUT_TAGS = {'flight-36':'АВИА','private-8':'JET','rail-24':'ПОЕЗД'}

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
  ? Number(event.price).toLocaleString('ru-RU',{maximumFractionDigits:2})+' '+event.currency
  : 'Бесплатно'
const when = (event,options) => new Date(event.date_time).toLocaleString('ru-RU',{timeZone:ZONE,...options})
const past = event => new Date(event.date_time) < new Date()
const kind = event => CATEGORIES[event.category]||event.category

// Волны на постере: рисунок и оттенок постоянны для каждого мероприятия.
function drawPoster(canvas,id){
  const c = canvas.getContext('2d'), {width:w,height:h} = canvas
  const hue = 222+id*37%58, phase = id*1.7
  const back = c.createLinearGradient(0,0,w,h)
  back.addColorStop(0,`hsl(${hue} 92% 60%)`)
  back.addColorStop(1,`hsl(${hue+16} 85% 34%)`)
  c.fillStyle = back
  c.fillRect(0,0,w,h)
  c.lineWidth = w/210
  for(let i=0;i<30;i++){
    c.beginPath()
    for(let x=0;x<=w;x+=8){
      const t = x/w
      const y = h*(.3+i*.021)+Math.sin(t*5+phase+i*.09)*h*.17*Math.sin(t*3+i*.05)+Math.cos(t*9+phase)*h*.03
      x ? c.lineTo(x,y) : c.moveTo(x,y)
    }
    c.strokeStyle = `hsl(${hue+i*2} 100% ${68+i*.7}% / ${.1+i*.014})`
    c.stroke()
  }
}
function fillPoster(root,event){
  drawPoster(root.querySelector('canvas'),event.id)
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
function card(event){
  const el = $('#card').content.firstElementChild.cloneNode(true)
  fillPoster(el,event)
  el.href = '/events/?id='+event.id
  el.querySelector('.date').textContent = when(event,{day:'numeric',month:'long',weekday:'short',hour:'2-digit',minute:'2-digit'})
  el.querySelector('h2').textContent = event.title
  el.querySelector('p').textContent = event.venue_name
  el.querySelector('.foot b').textContent = price(event)
  el.querySelector('.foot span').textContent = event.available_tickets ? 'Осталось: '+event.available_tickets : 'Билетов нет'
  el.classList.toggle('gone',!event.available_tickets)
  tilt(el)
  return el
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
  $('#date').value = filters.date
  $('#clear').hidden = !query
  for(const button of document.querySelectorAll('#categories button'))
    button.setAttribute('aria-pressed',String(button.value===filters.category))
  for(const button of document.querySelectorAll('#days button'))
    button.setAttribute('aria-pressed',String(button.value===filters.date))
}
function setFilter(changes){
  Object.assign(filters,changes)
  syncFilters()
  load(true)
}
async function load(reset){
  const version = ++revision
  if(reset){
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
    const venues = await api('/venues?size=100')
    const cities = new Set(venues.items.map(venue=>venue.city))
    if(filters.city)cities.add(filters.city)
    $('#city').append(...[...cities].sort().map(city=>new Option(({Dushanbe:'Душанбе',Khujand:'Худжанд'})[city]||city,city)))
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
      part.textContent = day.toLocaleDateString('ru-RU',{timeZone:'UTC',...options})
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
    else if(!event.available_tickets)buy.textContent = 'Билетов нет'
    else{
      const wallet = '/wallet/?event_id='+event.id
      buy.textContent = event.seat_layout ? 'Выбрать место →' : 'Купить билет →'
      buy.href = sessionStorage.access_token ? wallet : '/login/?next='+encodeURIComponent(wallet)
      view.querySelector('.seats').hidden = !event.seat_layout
    }
    root.replaceChildren(view)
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

if(sessionStorage.access_token){
  fetch('/users/me',{headers:{Authorization:'Bearer '+sessionStorage.access_token}})
    .then(r=>r.ok?r.json():null).then(user=>{
      if(user?.role!=='admin')return
      const link=document.createElement('a')
      link.href='/wallet/admin/'
      link.textContent='Статистика'
      $('nav').append(link)
    }).catch(()=>{})
}
