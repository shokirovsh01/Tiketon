if(window.TK)window.discover=(()=>{
  const {t,node,btn,catalog,request,places,city,destination}=TK
  const engine=createTicketSearch(places)
  const get=id=>document.getElementById(id)
  let open='',seq=0,ids=new Set()
  const heartButtons=new Map()
  const guest=!sessionStorage.access_token
  const ready=(guest?Promise.resolve({favorites:JSON.parse(sessionStorage.guestFavorites||'[]')}):
    request('/users/me/preferences')).then(data=>{
      ids=new Set(data.favorites)
      updateHearts()
    }).catch(()=>{})
  const fav=t('Избранное','Дӯстдошта','Saved')
  const tab=t('Карта','Харита','Map')
  const remove=t('Убрать из избранного','Аз рӯйхат хориҷ кунед','Remove from saved')
  const save=t('В избранное','Ба дӯстдошта','Save event')
  const title=t('Подбор билетов','Интихоби чипта','Find tickets')
  const prompt=t('Куда поехать или сходить?','Ба куҷо равем?','Where would you like to go?')
  const finder=get('question')
  const result=get('recommend')
  const examples=t(['Слетать из Душанбе до 2 500 сомони на выходные','Кино на двоих до 150 сомони','Куда сходить с детьми?'],
    ['Парвоз аз Душанбе то 2500 сомонӣ','Синамо барои ду нафар','Бо кӯдак ба куҷо равем?'],
    ['Flights from Dushanbe this weekend under 2500 TJS','Cinema for two under 150 TJS','Fun with kids'])
  const labels={map:tab,favorites:fav,search:title}
  function updateHearts(){
    get('favorites-open').textContent='♡  '+fav+(ids.size?' · '+ids.size:'')
    for(const [button,event] of heartButtons){
      if(!button.isConnected){heartButtons.delete(button);continue}
      const active=ids.has(event.id)
      button.setAttribute('aria-pressed',String(active))
      button.setAttribute('aria-label',(active?remove:save)+' · '+event.title)
      button.title=active?remove:save
    }
  }
  function heart(event){
    const el=btn('',async()=>{
      el.disabled=true
      try{
        await ready
        const enable=!ids.has(event.id)
        if(!guest)await request('/users/me/favorites','PUT',{event:event.id,enabled:enable})
        if(enable)ids.add(event.id);else ids.delete(event.id)
        if(guest)sessionStorage.guestFavorites=JSON.stringify([...ids])
        updateHearts()
        if(open==='favorites')await show('favorites')
      }catch(e){
        const note=node('p','save-error',e.message)
        note.setAttribute('role','alert');el.after(note);setTimeout(()=>note.remove(),4500)
      }finally{el.disabled=false}
    },'tk-heart')
    el.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20.5C10 18.4 3 14.1 3 8.7 3 3 9.3 1.9 12 6.6 14.7 1.9 21 3 21 8.7c0 5.4-7 9.7-9 11.8Z"/></svg>'
    heartButtons.set(el,event)
    queueMicrotask(updateHearts)
    return el
  }
  const date=e=>new Date(e.date_time).toLocaleString(window.ticketLocale,{timeZone:'Asia/Dushanbe',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  function cards(host,items,party=1){
    const list=node('div','matches')
    let shown=0
    const more=btn(t('Показать ещё','Боз нишон диҳед','Show more'),append,'more-matches')
    function append(){
      for(const event of items.slice(shown,shown+6)){
        const row=node('div','match')
        const link=node('a')
        link.href='/events/?id='+event.id
        const line=node('div','match-data')
        const tag=node('small','match-tag',date(event))
        const amount=event.price?Number((event.price*party).toFixed(2)).toLocaleString(window.ticketLocale)+' '+event.currency:t('Бесплатно','Ройгон','Free')
        const left=t('Свободно','Озод','Available')
        const text=node('span','',event.venue_name+' · '+left+' '+event.available_tickets)
        line.append(tag,node('b','',event.title),text)
        const total=node('strong','',amount)
        if(party>1)total.append(node('small','',t('за ','барои ','for ')+party))
        link.append(line,total)
        row.append(link,heart(event));list.append(row)
      }
      shown+=6
      more.hidden=shown>=items.length
    }
    host.append(list,more);append()
  }
  function drawMap(events){
    const panel=node('div','place-view'),atlas=node('div','atlas')
    const names=places.filter(p=>events.some(e=>city(e.city)===p||destination(e)===p))
    const project=p=>[(p.lon-53)/19*700,(43.8-p.lat)/21.2*475]
    const point=p=>project(p).map(Math.round)
    const arc=(a,b)=>{
      const [x,y]=point(a),[u,v]=point(b)
      return 'M'+x+','+y+' Q'+((x+u)/2-Math.abs(y-v)*.4-20)+','+((y+v)/2-Math.abs(x-u)*.25)+' '+u+','+v
    }
    const paths=new Set()
    for(const e of events){
      const a=city(e.city),b=destination(e)
      if(a&&b&&a!==b)paths.add(arc(a,b))
    }
    // Regional projection, city centroids only. Never invent venue addresses.
    atlas.innerHTML='<svg viewBox="0 0 700 475" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="map-grid" x="0" y="0" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" stroke="#adc4ff" opacity=".15" fill="none"/></pattern></defs><rect width="100%" height="100%" fill="url(#map-grid)"/>'+
      '<path d="M0 342Q25 330 74 357L117 342L151 367L177 399L215 403L298 411L355 398L403 386L458 370Q501 381 520 418L535 475H198L165 444L141 396L117 379L93 406L44 428L0 419Z" fill="#101e4c" opacity=".8"/>'+
      '<path d="M0 0H52L43 18L62 33L36 50L15 93L6 133L0 138Z" fill="#101e4c"/>'+
      [...paths].map(d=>'<path d="'+d+'" fill="none" stroke="#d3fa73" stroke-width="2.5" stroke-dasharray="6 5"/>').join('')+'</svg>'
    atlas.append(node('small','atlas-key',t('События и маршруты · по городам','Чорабиниҳо ва хатсайрҳо','Events & routes · by city')))
    const side=node('div','city-results'),buttons=new Map()
    function choose(p){
      for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(key===p))
      side.replaceChildren(node('h3','',p.name))
      const subset=events.filter(e=>city(e.city)===p||destination(e)===p)
      cards(side,subset)
      side.scrollTop=0
    }
    for(const p of names){
      const marker=btn(p.name,()=>choose(p),'pin')
      const [x,y]=point(p)
      marker.style.left=(x/7)+'%';marker.style.top=(y/4.75)+'%'
      marker.dataset.city=p.id
      buttons.set(p,marker);atlas.append(marker)
    }
    panel.append(atlas,side)
    if(names.length)choose(names[0])
    else side.textContent=t('Нет городов для отображения','Шаҳрҳо ёфт нашуданд','No cities to display')
    const others=events.filter(e=>!city(e.city)&&!destination(e))
    result.append(panel)
    if(others.length){
      result.append(node('p','',t('Без координат','Бе координатҳо','Outside mapped area')))
      cards(result,others)
    }
  }
  function answer(events){
    const raw=finder.value.trim()
    if(!raw){
      result.append(node('p','',t('Укажите город, интересы, даты или бюджет. Запрос обрабатывается на устройстве.',
        'Шаҳр, шавқ, сана ё буҷаро нависед. Дархост дар дастгоҳи шумо коркард мешавад.',
        'Tell us your city, interests, dates or budget. Your query stays on your device.')))
      return
    }
    const {q,matches,others}=engine.find(raw,events)
    const chips=node('div','parsed')
    const tags=[...q.kinds].map(k=>CATEGORIES[k]||k)
    tags.push(...q.cities.map(c=>c.name))
    if(q.last)tags.push(q.first+(q.last!==q.first?' — '+q.last:''))
    if(q.budget!==null)tags.push('≤ '+q.budget+' TJS')
    if(q.party>1)tags.push('× '+q.party)
    if(q.kids)tags.push(t('С детьми','Бо кӯдакон','Family'))
    for(const s of tags)chips.append(node('span','',s))
    result.append(chips)
    if(!matches.length){
      const empty=others.length?t('На эти даты совпадений нет. Есть варианты в другие дни.',
        'Барои ин рӯзҳо натиҷа нест. Дар рӯзҳои дигар вариантҳо ҳастанд.',
        'No matches on those dates. Here are other dates that fit your request.'):
        t('Подходящих билетов нет. Измените город, количество мест или бюджет.',
          'Чиптаи мувофиқ нест. Шаҳр, миқдор ё буҷаро иваз кунед.','No matching tickets. Try a different city, group size or budget.')
      result.append(node('p','',empty))
    }else if(!tags.length){
      result.append(node('p','',t('Ближайшие события со свободными местами','Рӯйдодҳои наздик бо ҷойҳои холӣ','Upcoming events with available tickets')))
    }
    cards(result,matches.length?matches:others,q.party)
  }
  async function show(mode){
    const rev=++seq
    open=mode
    const pane=get('discovery')
    pane.hidden=!mode
    for(const id of ['map','favorites'])get(id+'-open').setAttribute('aria-expanded',String(mode===id))
    get('suggestions').hidden=mode!=='search'
    if(!mode){result.replaceChildren();return}
    pane.querySelector('h2').textContent=labels[mode]
    result.textContent=t('Загрузка…','Боргирӣ…','Loading…')
    if(mode==='search'&&!finder.value.trim()){result.replaceChildren();answer([]);return}
    try{
      const events=await catalog(mode==='favorites'?'':today)
      await ready
      if(seq!==rev)return
      result.replaceChildren()
      if(mode==='map')drawMap(events.filter(e=>new Date(e.date_time)>new Date()))
      else if(mode==='search')answer(events)
      else{
        const saved=events.filter(e=>ids.has(e.id))
        if(guest)result.append(node('p','',t('До входа избранное хранится в этой вкладке.','Пеш аз ворид шудан рӯйхат дар ҳамин равзана мемонад.','Guest favorites are stored in this tab.')))
        if(!saved.length)result.append(node('p','',t('Нажмите на сердечко на карточке события.','Дилчаро дар корти чорабинӣ пахш кунед.','Tap the heart on an event card to save it.')))
        else cards(result,saved)
      }
    }catch(e){if(seq===rev)result.textContent=e.message}
  }
  get('discover').hidden=false
  get('map-open').textContent='⌖  '+tab
  get('close-panel').setAttribute('aria-label',t('Закрыть','Пӯшед','Close'))
  get('close-panel').onclick=()=>show('')
  get('find').setAttribute('aria-label',title)
  finder.placeholder=prompt;finder.setAttribute('aria-label',prompt)
  for(const example of examples)get('suggestions').append(btn(example,()=>{finder.value=example;show('search')}))
  for(const key of ['map','favorites'])get(key+'-open').onclick=()=>show(open===key?'':key)
  finder.onfocus=()=>{if(!open)show('search')}
  get('ask').onsubmit=e=>{e.preventDefault();show('search')}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open)show('')})
  if(location.hash==='#favorites')setTimeout(()=>show('favorites'))
  if(location.hash==='#map')setTimeout(()=>show('map'))
  updateHearts()
  return {heart}
})()
