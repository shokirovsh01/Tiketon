const $ = selector => document.querySelector(selector)
const params = new URLSearchParams(location.search)
const demo = location.protocol === 'file:' || params.has('demo')
const eventId = Number(params.get('event_id'))
const dialog = $('dialog'), notice = $('#notice'), cards = $('#cards')
const sample = {id:10,title:'Джаз под открытым небом',city:'Душанбе',venue_name:'Кохи Навруз',date_time:'2027-08-15T19:00:00+05:00',price:'45.00',currency:'TJS',available_tickets:15}
Object.assign(sample,{title:'Джазовые ночи',seat_layout:'jazz-72',blocked_seats:['1-2','1-3','1-9','2-5','2-6','2-10','3-3','3-11','4-1','4-7','4-8','5-4','6-9','6-10'],available_tickets:58})
const initial = [{id:101,user_id:1,event_id:10,status:'confirmed',price:'45.00',seat:'4-5'}]
const samples={
  10:sample,
  ...Object.fromEntries(Object.entries(halls).map(([layout,venue],i)=>[14+i,{
    ...sample,id:14+i,title:['Душанбе → Худжанд','За горизонтом','Опера · Ночь в Самарканде','Парк огней','Подводный мир'][i],
    venue_name:['Автобус 17','Кинотеатр «Орбита»','Театр оперы','Луна-парк «Ситора»','Океанариум «Марворид»'][i],
    price:[120,55,145,65,90][i],seat_layout:layout,blocked_seats:['1-4','2-2','3-3'],
    available_tickets:venue.width*(venue.tours?4:6)-3
  }])),
  13:{...sample,id:13,title:'Душанбе → Дубай',venue_name:'Частный рейс · Бизнес-джет',date_time:'2027-08-16T16:30:00+05:00',price:'12500.00',seat_layout:'private-8',blocked_seats:['2-2'],available_tickets:7},
  11:{...sample,id:11,title:'Душанбе → Дубай',venue_name:'Рейс TK 204 · Эконом',date_time:'2027-08-16T09:40:00+05:00',price:'1850.00',seat_layout:'flight-36',blocked_seats:['1-2','2-5','3-1','3-2','4-4','6-3'],available_tickets:30},
  12:{...sample,id:12,title:'Душанбе → Ташкент',venue_name:'Поезд 302 · Вагон 04',date_time:'2027-08-17T14:20:00+05:00',price:'320.00',seat_layout:'rail-24',blocked_seats:['1-3','2-1','4-4','6-2'],available_tickets:20}
}
const read = () => JSON.parse(localStorage.getItem('ticketon.demo') || JSON.stringify(initial))
const save = list => localStorage.setItem('ticketon.demo',JSON.stringify(list))
let cancelled=false, used=false, revision=0
const page = location.href.split('?')[0].split('#')[0] + (demo?'?demo=1':'')
$('#mine').href=page
$('#catalog').href=demo?'?demo=1&event_id=10':'/events/'
$('#mode').textContent=demo?'Демо · без оплаты':sessionStorage.training?'Учебный API':'Ticketon'
$('#account').textContent=demo?'Сбросить':sessionStorage.access_token?'Выйти':'Войти ↗'
$('#account').onclick=()=>{
  if(demo){save(initial);location.href=page;return}
  sessionStorage.removeItem('access_token')
  location.href='/login/?next='+encodeURIComponent(location.pathname+location.search)
}
async function api(path, method='GET',body,key){
  if(!sessionStorage.access_token)throw Error('Войдите, чтобы открыть билеты.')
  const headers={Authorization:'Bearer '+sessionStorage.access_token}
  if(key)headers['Idempotency-Key']=key
  if(body)headers['Content-Type']='application/json'
  const r=await fetch(path,{method,headers,body:JSON.stringify(body)})
  const obj=await r.json().catch(()=>{throw Error('Сервис временно недоступен. Повторите попытку.')})
  if(!r.ok){
    if(r.status===401){
      sessionStorage.removeItem('access_token')
      if(document.querySelector('.tn-user #tn-member'))location.reload()
      if(document.body.classList.contains('booking')){
        location.replace('/login/?next='+encodeURIComponent(location.pathname+location.search))
      }
    }
    throw Object.assign(Error(obj.error?.message||'Ошибка сервиса'),{code:obj.error?.code})
  }
  return obj
}
function finishOrder(id){
  // The wallet verifies that this ticket is present and confirmed before showing success.
  sessionStorage.setItem(demo?'demo.issued':'issued',String(id))
  location.href=page
}
function poster(el,event){
  drawSculpture(el.querySelector('canvas'),event.id||0)
  const word=event.title.split(' ')[0].toUpperCase()
  const tag=halls[event.seat_layout]?.title.toUpperCase()||{'rail-24':'ПОЕЗД','flight-36':'АВИА','private-8':'JET'}[event.seat_layout]||'LIVE'
  el.querySelector('small').textContent=tag+'  /  '+event.city
  const name=tag!=='LIVE'?tag:word.length<=9?word:({concert:'КОНЦЕРТ',theatre:'ТЕАТР',exhibition:'ВЫСТАВКА'})[event.category]||'LIVE'
  el.querySelector('strong').textContent=name
  el.querySelector('strong').style.fontSize='min(78px,'+(105/name.length)+'cqw)'
  if(matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches){
    el.onpointermove=e=>{el.style.transform='rotateY('+((e.clientX/innerWidth-.5)*7)+'deg)'}
    el.onpointerleave=()=>el.style.transform=''
  }
}
function show(title,subtitle,action,fn){
  const content=$('#detail')
  content.replaceChildren()
  for(const [tag,text] of [['h2',title],['p',subtitle]]){
    const node=document.createElement(tag)
    node.textContent=text
    content.append(node)
  }
  if(action){
    const button=document.createElement('button')
    button.textContent=action
    if(action.startsWith('Купить'))button.className='primary'
    button.onclick=async()=>{
      button.disabled=true
      try{await fn()}catch(e){button.disabled=false;content.querySelector('p').textContent=e.message}
    }
    content.append(button)
  }
  if(!dialog.open)dialog.showModal()
}
async function card(ticket,version){
  const id=ticket?.event_id||eventId
  let event
  try{event=demo?samples[id]||sample:await api('/ui/event/'+id)}
  catch(e){
    if(!ticket)throw e
    event={title:'Мероприятие №'+id,city:'',venue_name:'Данные площадки недоступны',currency:''}
  }
  if(version!==revision)return
  if(!ticket && ['jazz-72','flight-36','private-8','rail-24',...Object.keys(halls)].includes(event.seat_layout))return openHall(event)
  const el=$('#ticket').content.firstElementChild.cloneNode(true)
  let cost=(ticket?.price??event.price)+' '+event.currency
  const date=event.date_time?new Date(event.date_time).toLocaleString((window.ticketLocale||'ru-RU'),{dateStyle:'long',timeStyle:'short',timeZone:'Asia/Dushanbe'}):''
  poster(el,event)
  el.querySelector('label').textContent=ticket?(cancelled?'Отменён':ticket.status==='used'?'Использован':'Подтверждён')+'  /  №'+ticket.id:'Входной билет'
  el.querySelector('h2').textContent=event.title
  el.querySelector('.date').textContent=date
  el.querySelector('.venue').textContent=[event.city,event.venue_name,seatText(ticket?.seat,event.seat_layout)].filter(Boolean).join(' · ')
  el.querySelector('.stub b').textContent=cost
  const button=el.querySelector('button')
  button.textContent=ticket?(!demo&&ticket.status==='confirmed'?'QR-билет ↗':'Подробнее ↗'):event.available_tickets?'Оформить →':'Мест нет'
  button.disabled=!ticket&&!event.available_tickets
  if(!ticket&&!demo){
    const input=document.createElement('input')
    input.className='optional-promo'
    input.placeholder='Промокод'
    input.maxLength=24
    input.setAttribute('aria-label','Промокод')
    button.before(input)
  }
  button.onclick=async()=>{
    try{
      if(ticket){
        const t=demo?ticket:await api('/tickets/'+ticket.id)
        show((t.status==='used'?'Использован · ':'')+'Билет №'+t.id,[event.title,date,event.venue_name,seatText(t.seat,event.seat_layout),cost].filter(Boolean).join(' · '),t.status==='confirmed'?'Отменить билет':null,()=>{
          show('Отменить билет?','Место снова станет доступно другим покупателям.','Да, отменить',async()=>{
            if(demo)save(read().map(x=>x.id===t.id?{...x,status:'cancelled'}:x))
            else await api('/tickets/'+t.id,'DELETE')
            dialog.close()
            await render()
          })
        })
        if(!demo&&t.status==='confirmed'){
          const target=document.createElement('div')
          target.className='boarding'
          target.textContent='Готовим QR-код…'
          $('#detail p').after(target)
          const {code}=await api('/tickets/'+t.id+'/qr')
          const qr=qrcode(0,'M')
          qr.addData(code)
          qr.make()
          target.innerHTML=qr.createSvgTag(6,24)
          const hint=document.createElement('small')
          hint.textContent='Покажите код при входе · один проход'
          const download=document.createElement('button')
          download.className='primary'
          download.textContent='Скачать PDF'
          download.onclick=async()=>{
            download.disabled=true
            try{
              const response=await fetch('/tickets/'+t.id+'/pdf?lang='+document.documentElement.lang,{
                headers:{Authorization:'Bearer '+sessionStorage.access_token}
              })
              if(!response.ok||!response.headers.get('content-type')?.includes('application/pdf'))throw Error()
              const link=document.createElement('a')
              link.href=URL.createObjectURL(await response.blob())
              link.download='ticketon-'+t.id+'.pdf'
              document.body.append(link)
              link.click()
              link.remove()
              setTimeout(()=>URL.revokeObjectURL(link.href),60000)
            }catch{hint.textContent='Не удалось скачать билет'}
            finally{download.disabled=false}
          }
          target.append(hint,download)
          ticketEmail(target,t.id)
          travelActions(target,t)
          if(window.TK){
            addBenefits(target,t,event)
            if(el.classList.contains('issued')){
              target.classList.add('printing')
              el.classList.remove('issued')
            }
          }
        }
      }else{
        const storageKey='order.'+id
        let promo=''
        if(!demo){
          promo=el.querySelector('.optional-promo').value.trim()
          const quote=await api('/tickets/me/quote','POST',{event_id:id,promo})
          cost=quote.price+' '+event.currency
        }
        show(event.title,date+' · 1 билет · '+cost,'Купить за '+cost,async()=>{
          let issued
          if(demo){
            issued=Date.now()
            save([{id:issued,event_id:id,status:'confirmed',price:event.price},...read()])
          }
          else{
            const key=sessionStorage[storageKey] ||= crypto.randomUUID()
            issued=(await api('/tickets','POST',{event_id:id,promo,lang:document.documentElement.lang},key)).id
            sessionStorage.removeItem(storageKey)
          }
          finishOrder(issued)
        })
      }
    }catch(e){notice.textContent=e.message}
  }
  if(ticket){
    if(ticket.status==='confirmed'&&window.TK)TK.countdown(el.querySelector('.info'),event)
    el.dataset.ticket=String(ticket.id)
    return el
  }
  cards.append(el)
}
async function render(){
  const version=++revision
  cards.replaceChildren()
  notice.classList.remove('success')
  notice.textContent='Загрузка…'
  try{
    if(eventId){
      $('#heading').textContent='Оформление билета'
      $('#tabs').hidden=true
      await card(null,version)
      notice.textContent=''
      return
    }
    const list=demo?read():await api('/tickets')
    if(version!==revision)return
    const marker=demo?'demo.issued':'issued'
    const issued=sessionStorage.getItem(marker)
    const filtered=list.filter(t=>t.status===(cancelled?'cancelled':used?'used':'confirmed'))
    notice.textContent=filtered.length?'':used?'Использованных билетов нет.':cancelled?'Отменённых билетов нет.':'Пока нет билетов. Выберите событие в афише.'
    for(let i=0;i<filtered.length&&version===revision;i+=4){
      const batch=await Promise.all(filtered.slice(i,i+4).map(t=>card(t,version)))
      if(version!==revision)return
      cards.append(...batch.filter(Boolean))
      if(!cancelled&&issued&&batch.some(el=>el?.dataset.ticket===issued)){
        sessionStorage.removeItem(marker)
        const fresh=batch.find(el=>el.dataset.ticket===issued)
        fresh.classList.add('issued')
        if(!demo)fresh.querySelector('.stub button').click()
        notice.textContent='Билет №'+issued+' оформлен'
        notice.classList.add('success')
      }
    }
  }catch(e){notice.textContent=e.message}
}
document.querySelectorAll('#tabs button').forEach((btn,i)=>btn.onclick=()=>{
  $('#tabs .selected').classList.remove('selected')
  btn.classList.add('selected')
  cancelled=i===2
  used=i===1
  render()
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
render().then(()=>{if(!demo&&!eventId&&window.TK)openPresent()})


// The server always obtains the address from the authenticated buyer's profile.
function ticketEmail(target,id){
  const path='/tickets/'+id+'/email'
  const area=document.createElement('div')
  area.className='delivery'
  const status=document.createElement('small')
  status.setAttribute('role','status')
  const button=document.createElement('button')
  button.hidden=true
  area.append(status,button)
  target.append(area)
  let timer
  const labels={
    disabled:'Почта отключена. Скачайте PDF.',
    available:'PDF можно отправить на почту из профиля.',
    sending:'Отправляем PDF на вашу почту…',
    accepted:'Почтовый сервер принял PDF. Проверьте почту и спам.',
    failed:'Не удалось отправить письмо. Ваш билет сохранён.',
    unknown:'Отправка не подтверждена. Проверьте почту.',
    test:'Письмо принято тестовым сервером.'
  }
  function display({state,retry_after}){
    if(!target.isConnected||!dialog.open)return
    clearTimeout(timer)
    area.dataset.state=state
    status.textContent=labels[state]||labels.unknown
    button.hidden=state==='disabled'||state==='sending'
    button.textContent=state==='available'?'Отправить на почту':'Отправить повторно'
    button.disabled=retry_after>0
    if(state==='sending')timer=setTimeout(refresh,1800)
    else if(retry_after>0)timer=setTimeout(()=>{button.disabled=false},retry_after*1000)
  }
  async function refresh(){
    if(!target.isConnected||!dialog.open)return
    try{display(await api(path))}
    catch{status.textContent='Не удалось проверить отправку.'}
  }
  button.onclick=async()=>{
    clearTimeout(timer)
    button.disabled=true
    try{
      display(await api(path+'?lang='+document.documentElement.lang,'POST',{}))
    }catch(e){
      status.textContent=e.message
      timer=setTimeout(refresh,60000)
    }
  }
  dialog.addEventListener('close',()=>clearTimeout(timer),{once:true})
  refresh()
}
