// Departure editor. The server derives the price currency, category and inventory.
if(window.TK)window.departures=(()=>{
  const {node,btn,t,request}=TK
  const get=id=>document.getElementById(id)
  const card=get('routes'),dialog=get('route-editor')
  const types={
    'flight-36':[t('Самолёт','Ҳавопаймо','Plane'),6,6,'TK204','M2 14 10 9V4q2-5 4 0v5l8 5v2l-8-2v5l2 2v1l-4-1-4 1v-1l2-2v-5l-8 2Z'],
    'private-8':[t('Бизнес-джет','Ҷети хусусӣ','Private jet'),4,2,'TJ8','M3 14 10 8l1-5 1-2 1 2 1 5 7 6v2l-8-3v5l3 3v1l-4-1-4 1v-1l3-3v-5l-8 3Z'],
    'rail-24':[t('Поезд','Қатора','Train'),6,4,'302','M7 3h10q3 0 3 3v9q0 3-3 3H7q-3 0-3-3V6q0-3 3-3Zm-3 8h16M12 3v8m-4 3h1m6 0h1M9 18l-4 4m10-4 4 4M8 21h8'],
    'bus-24':[t('Автобус','Автобус','Bus'),6,4,'17','M7 3h10q3 0 3 3v12H4V6q0-3 3-3Zm-3 9h16M5 6h14M7 15h2m6 0h2M6 18v3h2v-3m8 0v3h2v-3M2 8v3m20-3v3']
  }
  const title=t('Маршруты','Масирҳо','Routes')
  const create=t('Новый маршрут','Масири нав','New route')
  const publish=t('Опубликовать','Нашр кардан','Publish')
  function seatCount(n){
    const few=n%10>=2&&n%10<=4
    const ru=n%100>=11&&n%100<=14?'мест':n%10===1?'место':few?'места':'мест'
    return n+' '+t(ru,'ҷой',n===1?'seat':'seats')
  }
  const more=t('Все отправления','Ҳамаи сафарҳо','All departures')
  const openCard=t('В афишу ↗','Ба афиша ↗','View listing ↗')
  const dateLabel=t('Отправление по времени Душанбе (UTC+5)','Равонашавӣ бо вақти Душанбе (UTC+5)','Departure in Dushanbe time (UTC+5)')
  const dateAt=ms=>new Date(ms+18000000).toISOString().slice(0,16)
  const formatDate=ts=>new Date(ts).toLocaleString(window.ticketLocale,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dushanbe'})
  const top=node('div','route-head'),titleBox=node('div')
  const schedule=node('div','route-list')
  const notice=node('div','route-result')
  notice.hidden=true;notice.setAttribute('role','status')
  const counter=node('p')
  titleBox.append(node('h2','',title),counter)
  top.append(titleBox,btn('＋ '+create,()=>open(null),'route-add'))
  card.append(top,notice,schedule)
  const form=node('form','route-form')
  const heading=node('div','route-head')
  const h=node('h2','',create);h.id='route-heading'
  const close=btn('×',()=>dialog.close(),'route-close')
  close.setAttribute('aria-label',t('Закрыть','Пӯшидан','Close'))
  heading.append(h,close)
  const editor=node('div','route-body')
  const options=node('div','route-types')
  const cities=node('div','route-cities')
  const fields=node('div','route-fields')
  function field(where,id,label,placeholder,len,type='text'){
    const wrapper=node('label')
    const input=node('input')
    input.id='route-'+id;input.name=id;input.type=type
    input.placeholder=placeholder;input.required=true;input.maxLength=len
    input.autocomplete='off'
    wrapper.append(node('span','',label),input);where.append(wrapper)
    return input
  }
  const from=field(cities,'origin',t('Откуда','Аз куҷо','From'),t('Душанбе','Душанбе','Dushanbe'),78)
  const swap=btn('⇄',()=>{
    const old=from.value;from.value=to.value;to.value=old;preview()
  },'route-swap')
  swap.setAttribute('aria-label',t('Поменять города местами','Иваз кардани шаҳрҳо','Swap cities'))
  cities.append(swap)
  const to=field(cities,'destination',t('Куда','Ба куҷо','To'),t('Дубай','Дубай','Dubai'),78)
  const number=field(fields,'number',t('Номер рейса','Рақами сафар','Service number'),'TK204',18)
  const carriage=field(fields,'carriage',t('Вагон','Вагон','Coach'),'04',3)
  carriage.inputMode='numeric';carriage.pattern='[0-9]{1,3}'
  const price=field(fields,'price',t('Цена за место, TJS','Нархи ҷой, TJS','Fare per seat, TJS'),'0.00',11,'number')
  price.min='.01';price.step='.01';price.max='99999999.99';price.inputMode='decimal'
  const date=field(fields,'date_time',dateLabel,'',16,'datetime-local')
  date.parentElement.classList.add('route-time')
  const layout=node('details','route-layout')
  const summary=node('summary')
  const plan=node('div','route-plan')
  layout.append(summary,node('p','',t('Нажми на место, чтобы закрыть его для продажи. Повторное нажатие откроет его.','Барои бастани ҷой пахш кун. Пахши дуюм онро боз мекунад.','Select a seat to block it. Select again to release it.')),plan)
  const error=node('p','route-error');error.setAttribute('role','alert')
  const footer=node('div','route-footer'),caption=node('div')
  const submit=node('button','route-add',publish);submit.type='submit';submit.id='route-publish'
  footer.append(caption,submit)
  editor.append(options,cities,fields,layout)
  form.append(heading,editor,error,footer)
  dialog.append(form)
  let kind='flight-36',busy=false,items=[],expanded=false
  const blocked=new Set()
  function symbol(key){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('d',types[key][4]);svg.append(path)
    return svg
  }
  for(const [key,[label,rows,width]] of Object.entries(types)){
    const tile=btn('',()=>{if(kind!==key)select(key)},'type-tile')
    tile.dataset.kind=key
    tile.append(symbol(key),node('b','',label),node('span','',seatCount(rows*width)))
    options.append(tile)
  }
  function preview(){
    const [,rows,width]=types[kind]
    const left=rows*width-blocked.size
    summary.textContent=t('Схема мест','Нақшаи ҷойҳо','Seat map')+' · '+left+' / '+rows*width
    const line=node('b','',(from.value.trim()||'…')+' → '+(to.value.trim()||'…'))
    caption.replaceChildren(line,node('span','',seatCount(left)+' · '+(price.value||'—')+' TJS'))
    error.textContent=''
    submit.disabled=busy||!left
    if(!left)error.textContent=t('Оставь хотя бы одно свободное место.','Камаш як ҷойро озод мон.','Keep at least one seat available.')
  }
  function select(key,closed=[]){
    kind=key
    const [,rows,width,example]=types[key]
    number.placeholder=example
    number.previousElementSibling.textContent=key==='rail-24'?t('Номер поезда','Рақами қатора','Train number'):t('Номер рейса','Рақами сафар','Service number')
    carriage.parentElement.hidden=carriage.disabled=key!=='rail-24'
    for(const item of options.children)item.setAttribute('aria-pressed',String(item.dataset.kind===key))
    blocked.clear()
    for(const seat of closed)blocked.add(seat)
    plan.replaceChildren()
    for(let i=1;i<=rows;i++){
      const row=node('div')
      for(let j=1;j<=width;j++){
        const seat=i+'-'+j
        const toggle=btn(seat,()=>{
          if(blocked.has(seat))blocked.delete(seat);else blocked.add(seat)
          toggle.setAttribute('aria-pressed',String(blocked.has(seat)))
          preview()
        })
        toggle.setAttribute('aria-pressed',String(blocked.has(seat)))
        if(j===width/2)toggle.className='aisle'
        row.append(toggle)
      }
      plan.append(row)
    }
    preview()
  }
  function open(item){
    form.reset();layout.open=false
    const names=item?.title.split('→').map(n=>n.trim())
    from.value=names?.[0]||from.placeholder
    to.value=names?.[1]||''
    number.value=item?.venue_name.match(/(?:рейс|автобус|поезд|бизнес-джет)\s+([A-ZА-Я0-9-]*\d[A-ZА-Я0-9-]*)/iu)?.[1]||''
    carriage.value=item?.venue_name.match(/вагон\s+(\d+)/iu)?.[1]||'01'
    price.value=item?.price||''
    date.min=dateAt(Date.now()+60000)
    date.value=item?dateAt(Date.parse(item.date_time)+86400000):''
    select(item?.seat_layout||'flight-36',item?.blocked_seats||[])
    dialog.showModal()
    editor.scrollTop=0
  }
  form.addEventListener('input',preview)
  dialog.oncancel=e=>{if(busy)e.preventDefault()}
  form.onsubmit=async e=>{
    e.preventDefault()
    if(busy)return
    const origin=from.value.trim(),destination=to.value.trim()
    if(!origin||!destination||origin.toLowerCase()===destination.toLowerCase()){
      error.textContent=t('Укажи два разных города.','Ду шаҳри гуногунро навис.','Enter two different cities.');return
    }
    if(date.value<=dateAt(Date.now())){
      error.textContent=t('Укажи будущее время.','Вақти ояндаро интихоб кун.','Select a future departure.');return
    }
    const body={origin,destination,seat_layout:kind,date_time:date.value+'+05:00',price:price.value,number:number.value.trim(),blocked_seats:[...blocked]}
    if(kind==='rail-24')body.carriage=carriage.value
    busy=close.disabled=submit.disabled=editor.inert=true
    submit.textContent=t('Сохраняем…','Сабт…','Saving…')
    try{
      const result=await request('/events/routes','POST',body)
      dialog.close()
      const a=node('a','',openCard);a.href='/events/?id='+result.id
      notice.replaceChildren(node('b','',t('Опубликовано','Нашр шуд','Published')+' · '+result.title+' · '+formatDate(result.date_time)),a)
      notice.hidden=false
      render([...items,result])
      card.scrollIntoView({block:'start'})
      window.control?.refresh(true)
    }catch(err){
      error.textContent=err.status===409?t('Такой рейс уже есть в расписании. Проверь номер и время.','Ин сафар аллакай ҳаст. Рақам ва вақтро санҷ.','Already scheduled. Check service number and time.'):
        err.status===422?t('Проверь города, номер, время и цену.','Шаҳрҳо, рақам, вақт ва нархро санҷ.','Check cities, service number, time and fare.'):
        [401,403].includes(err.status)?t('Войди как администратор.','Ҳамчун маъмур ворид шав.','Sign in as an administrator.'):
        t('Проверь расписание и повтори попытку.','Ҷадвалро санҷ ва боз кӯшиш кун.','Check the schedule and retry.')
    }finally{
      busy=close.disabled=submit.disabled=editor.inert=false
      submit.textContent=publish
    }
  }
  function render(events){
    items=events.filter(e=>Object.hasOwn(types,e.seat_layout)&&Date.parse(e.date_time)>Date.now()).sort((a,b)=>Date.parse(a.date_time)-Date.parse(b.date_time))
    counter.textContent=t('Ближайшие отправления','Сафарҳои оянда','Upcoming departures')+' · '+items.length+' · UTC+5'
    schedule.replaceChildren()
    for(const item of items.slice(0,expanded?items.length:3)){
      const row=node('div','route-row')
      const a=node('a');a.href='/events/?id='+item.id
      a.append(node('b','',item.title),node('span','',item.venue_name+' · '+formatDate(item.date_time)))
      const cost=node('div')
      cost.append(node('b','',item.price+' '+item.currency),node('span','',t('Свободно','Озод','Available')+' '+item.available_tickets))
      const repeat=btn(t('Повторить','Такрор','Repeat'),()=>open(item),'quiet-button')
      row.append(symbol(item.seat_layout),a,cost,repeat)
      schedule.append(row)
    }
    if(items.length>3)schedule.append(btn(expanded?t('Свернуть','Пӯшидан','Show less'):more,()=>{
      expanded=!expanded;render(items)
    },'quiet-button'))
  }
  let first=true
  return {update(events){
    render(events)
    if(first&&location.hash==='#routes')requestAnimationFrame(()=>card.scrollIntoView())
    first=false
  }}
})()
