if(window.TK)window.control=(()=>{
  const {node,btn,request,t}=TK
  const get=id=>document.getElementById(id)
  const labels={
    routes:t('Маршруты','Масирҳо','Routes'),
    pulse:t('Продажи за 24 часа','Фурӯши 24 соат','Sales · last 24 hours'),
    heat:t('Занятость мест','Ҷойҳои банд','Occupancy'),
    admission:t('Вход по QR','Вуруд бо QR','QR check-in'),
    monitor:t('Микросервисы','Микрохизматҳо','Services'),
    accounts:t('Пользователи','Корбарон','Users'),
    journal:t('Журнал действий','Таърихи амалҳо','Activity log'),
    promos:t('Промокоды','Рамзҳои тахфиф','Promo codes')
  }
  const failed=t('Не удалось загрузить данные','Хатои боргирӣ','Unable to load data')
  const stamp=v=>new Date(v.endsWith('Z')||/[+-]\d\d:\d\d$/.test(v)?v:v+'Z').toLocaleString(window.ticketLocale,{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Dushanbe'})
  const actions={
    'ticket.checkin':t('Вход по билету','Вуруд бо чипта','Ticket admitted'),
    'event.create':t('Создано событие','Чорабинӣ сохта шуд','Created event'),
    'event.edit':t('Событие изменено','Тағйири чорабинӣ','Updated event'),
    'event.delete':t('Событие удалено','Нест кардани чорабинӣ','Deleted event'),
    'venue.create':t('Добавлена площадка','Макон илова шуд','Created venue'),
    'venue.edit':t('Площадка изменена','Тағйири макон','Updated venue'),
    'venue.delete':t('Площадка удалена','Нест кардани макон','Deleted venue'),
    'user.edit':t('Изменён профиль','Тағйири профил','Updated profile'),
    'user.block':t('Блокировка','Бастан','Blocked user'),
    'user.unblock':t('Разблокировка','Кушодан','Unblocked user'),
    'promo.set':t('Изменение промокода','Тағйири рамз','Updated promo'),
    'report.xlsx':t('Экспорт Excel','Содироти Excel','Excel export')
  }
  actions['event.update']=actions['event.edit']
  actions['venue.update']=actions['venue.edit']
  for(const id of ['pulse','heat','accounts','journal'])get(id).append(node('h2','',labels[id]))
  for(const id of ['admission','routes','pulse','heat','accounts','journal','monitor','promos']){
    const link=node('a','',labels[id]);link.href='#'+id;get('jump').append(link)
  }
  const xlsx=btn('↓  Excel',async()=>{
    xlsx.disabled=true
    try{
      const days=get('period').value
      const res=await fetch('/tickets/admin/report.xlsx?days='+days,{headers:{Authorization:'Bearer '+sessionStorage.access_token}})
      if(!res.ok)throw Error()
      const a=node('a')
      a.href=URL.createObjectURL(await res.blob())
      a.download='ticketon-'+days+'.xlsx'
      document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      history()
    }catch{get('status').textContent=failed}
    finally{xlsx.disabled=false}
  },'export')
  get('refresh').after(xlsx)
  const pulse=get('pulse'),amount=node('div','sales-total'),columns=node('div','daily-bars')
  const pulseHelp=node('p','pulse-info')
  pulseHelp.setAttribute('role','status')
  pulse.append(amount,columns,pulseHelp)
  let previous='',inFlight=false
  async function live(){
    if(inFlight)return
    inFlight=true
    try{
      const {bins,as_of}=await request('/tickets/admin/pulse')
      const signature=JSON.stringify(bins)
      if(previous===signature&&columns.childElementCount)return
      previous=signature
      const total=bins.reduce((n,v)=>n+v.count,0)
      const max=Math.max(...bins.map(x=>x.count),1)
      amount.replaceChildren(node('b','',total),node('span','',t('билетов без отмен','чиптаи фаъол','tickets excluding cancellations')))
      columns.replaceChildren()
      const info=t('По часам · Душанбе · обновление каждые 5 с','Ҳар соат · Душанбе · ҳар 5 сония','Hourly · Dushanbe · updates every 5 sec')
      pulseHelp.textContent=info
      for(const [index,item] of bins.entries()){
        const hour=item.time.slice(11,13)
        const label=stamp(item.time)+' · '+item.count
        const bar=btn('',()=>pulseHelp.textContent=label,'hour')
        bar.title=label;bar.setAttribute('aria-label',label)
        bar.dataset.count=item.count
        bar.dataset.label=index%4===0||index===23?hour:''
        bar.style.setProperty('--bar',Math.max(2,item.count*100/max)+'%')
        bar.onfocus=bar.onpointerenter=()=>{pulseHelp.textContent=label}
        bar.onblur=bar.onpointerleave=()=>{pulseHelp.textContent=info}
        columns.append(bar)
      }
    }catch{pulseHelp.textContent=failed;previous=''}
    finally{inFlight=false}
  }
  const heat=get('heat'),choice=node('select'),map=node('div','distribution'),caption=node('p','heat-info'),legend=node('div','cell-key')
  choice.id='heat-event'
  choice.dataset.label=t('Событие','Чорабинӣ','Event')
  choice.setAttribute('aria-label',choice.dataset.label)
  choice.hidden=true
  heat.append(choice,map,caption,legend)
  const statuses={
    available:t('Свободно','Озод','Free'),confirmed:t('Оплачено','Пардохт','Paid'),
    used:t('Прошли','Гузаштанд','Admitted'),blocked:t('Закрыто','Баста','Closed')
  }
  for(const [key,text] of Object.entries(statuses))legend.append(node('span',key,text))
  let events=[],heatSeq=0,previousSeats=''
  async function occupancy(){
    const event=events.find(e=>e.id===Number(choice.value))
    if(!event)return
    const id=++heatSeq
    try{
      const {seats}=await request('/tickets/admin/occupancy/'+event.id)
      if(id!==heatSeq)return
      const signature=event.id+'-'+JSON.stringify(seats)
      if(previousSeats===signature)return
      previousSeats=signature
      const capacity=Number(event.seat_layout.split('-')[1])
      const rows=['park-24','ocean-24','private-8'].includes(event.seat_layout)?4:6
      const width=capacity/rows
      const locked=new Set(event.blocked_seats||[])
      const paid=Object.keys(seats).length
      const count=capacity-locked.size
      caption.textContent=paid+' / '+count+'  ·  '+Math.round(paid/(count||1)*100)+'%  ·  '+t('оплачено','пардохт шуд','paid')
      map.replaceChildren()
      map.style.setProperty('--columns',width)
      for(let r=1;r<=rows;r++){
        map.append(node('span','lane',r))
        for(let n=1;n<=width;n++){
          const key=r+'-'+n
          const state=seats[key]||(locked.has(key)?'blocked':'available')
          const cell=node('span','seat-cell '+state,n)
          cell.title=key+' · '+statuses[state];cell.setAttribute('aria-label',cell.title)
          map.append(cell)
        }
      }
    }catch{if(id===heatSeq){map.replaceChildren();caption.textContent=failed;previousSeats=''}}
  }
  let enhanced=false
  async function listEvents(){
    try{
      const before=choice.value
      events=(await TK.catalog()).filter(e=>e.seat_layout)
      window.departures?.update(events)
      choice.replaceChildren(...events.map(e=>new Option(e.title+' · №'+e.id,e.id)))
      if(!events.length){map.replaceChildren();caption.textContent=t('Нет событий с местами','Чорабинӣ бо ҷой нест','No seating plans');return}
      if(events.some(e=>String(e.id)===before))choice.value=before
      if(!enhanced){
        enhanced=true
        if(window.ticketSelect)window.ticketSelect(choice);else choice.hidden=false
      }
      choice.dispatchEvent(new Event('sync'))
      previousSeats=''
      await occupancy()
    }catch{caption.textContent=failed}
  }
  choice.onchange=()=>{previousSeats='';occupancy()}
  const people=get('accounts')
  const search=node('input','user-filter')
  search.type='search';search.maxLength=120
  search.placeholder=t('Поиск по имени или почте','Ҷустуҷӯ аз рӯи ном ё почта','Search by name or email')
  search.setAttribute('aria-label',search.placeholder)
  const results=node('div','account-results'),pager=node('div','pager')
  people.append(search,results,pager)
  let page=1,seq=0,debounce
  const mod=get('moderation')
  async function change(user){
    const value=!user.blocked
    const heading=value?t('Заблокировать аккаунт?','Ҳисоб баста шавад?','Block this account?'):t('Разблокировать аккаунт?','Ҳисоб кушода шавад?','Unblock this account?')
    mod.querySelector('h2').textContent=heading
    mod.querySelector('p').textContent=user.email+' · '+(value?t('Все активные сеансы завершатся.','Ҳамаи сессияҳо баста мешаванд.','All sessions will end.'):t('Пользователь сможет войти снова.','Корбар боз ворид мешавад.','The user can log in again.'))
    mod.querySelector('[value=no]').textContent=t('Отмена','Бекор кардан','Cancel')
    mod.querySelector('[value=yes]').textContent=t('Подтвердить','Тасдиқ кардан','Confirm')
    mod.returnValue=''
    mod.onclose=async()=>{
      if(mod.returnValue!=='yes')return
      try{
        await request('/users/admin/accounts/'+user.id,'PUT',{blocked:value})
        users();history()
      }catch(e){results.prepend(node('p','',e.message))}
    }
    mod.showModal()
  }
  async function users(){
    const id=++seq
    try{
      const data=await request('/users/admin/accounts?page='+page+'&q='+encodeURIComponent(search.value))
      if(id!==seq)return
      results.replaceChildren();pager.replaceChildren()
      if(!data.items.length)results.append(node('p','',t('Никого не нашли','Натиҷа нест','No matches')))
      for(const user of data.items){
        const row=node('div','person-row'),who=node('div')
        who.append(node('b','',user.name||user.email),node('p','','#'+user.id+(user.name?' · '+user.email:'')))
        row.append(who)
        if(user.role==='admin')row.append(node('span','role-tag',t('Администратор','Маъмур','Admin')))
        else{
          const label=user.blocked?t('Разблокировать','Кушодан','Unblock'):t('Заблокировать','Бастан','Block')
          row.append(btn(label,()=>change(user),user.blocked?'unlock':'lock'))
        }
        results.append(row)
      }
      const prev=btn('←',()=>{page--;users()}),next=btn('→',()=>{page++;users()})
      prev.disabled=page<=1;next.disabled=page*12>=data.total
      pager.append(prev,node('span','',page+' / '+Math.max(1,Math.ceil(data.total/12))),next)
    }catch(e){if(id===seq)results.textContent=e.message}
  }
  search.oninput=()=>{clearTimeout(debounce);page=1;debounce=setTimeout(users,260)}

  const journal=get('journal'),audit=node('div','audit-entries'),auditNotice=node('p')
  const sources=['tickets','users','events']
  const auditMore=btn(t('Загрузить ещё','Боз нишон диҳед','Load more'),()=>history(true),'quiet-button')
  let rows=[],next={},journalSeq=0
  journal.append(auditNotice,audit,auditMore)
  async function history(extend=false){
    const id=++journalSeq
    auditMore.disabled=true
    const pages=await Promise.allSettled(sources.map(source=>{
      if(extend&&!next[source])return []
      return request('/'+source+'/admin/history'+(extend?'?before='+next[source]:''))
    }))
    if(id!==journalSeq)return
    if(!extend){rows=[];next={}}
    for(const [i,page] of pages.entries()){
      if(page.status==='rejected')continue
      const source=sources[i]
      for(const r of page.value)rows.push({...r,source})
      next[source]=page.value.length===50?page.value.at(-1).id:null
    }
    audit.replaceChildren()
    rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||b.id-a.id)
    for(const r of rows){
      const row=node('div','audit-row')
      row.append(node('time','',stamp(r.at)),node('span','',t('Админ','Маъмур','Admin')+' #'+r.actor),
        node('b','',actions[r.action]||r.action),node('span','',r.target))
      audit.append(row)
    }
    const missing=pages.map((p,i)=>p.status==='rejected'?sources[i]:null).filter(Boolean)
    auditNotice.textContent=missing.length?failed+' · '+missing.join(', '):rows.length?
      t('Время Душанбе','Вақти Душанбе','Dushanbe time'):t('Действий пока нет','Ҳоло амале нест','No activity yet')
    auditMore.hidden=!Object.values(next).some(Boolean)
    auditMore.disabled=false
  }
  const center=get('alerts-center'),summary=node('summary'),panel=node('details'),log=node('div','incidents')
  panel.append(summary,log);center.append(panel)
  const services={ticket:'Ticket Service',user:'User Service',event:'Event Service'}
  const headline=t('Уведомления','Огоҳиномаҳо','Notifications')
  const monitorOff=t('Проверка сервисов сейчас недоступна.','Санҷиш дастнорас аст.','Service checks are unavailable.')
  let notices=0
  async function health(checks){
    const version=++notices
    const failures=checks?.filter(s=>!s.ok)||[]
    summary.textContent=headline
    log.replaceChildren()
    const warning=msg=>log.append(node('p','critical',msg))
    if(!checks){
      warning(monitorOff)
      panel.open=true
      return
    }
    for(const {service} of failures)warning(services[service]+' · '+t('Недоступен','Дастнорас','Offline'))
    if(failures.length)panel.open=true
    try{
      const alerts=await request('/tickets/admin/incidents')
      if(version!==notices)return
      const open=alerts.filter(r=>!r.ended)
      const active=new Set([...open,...failures].map(r=>r.service))
      summary.textContent=headline+' · '+active.size
      if(!alerts.length&&!failures.length)log.append(node('p','',t('Сбоев не зафиксировано','Носозӣ сабт нашуд','No incidents recorded')))
      for(const r of alerts){
        const label=r.ended?t('Восстановлен','Барқарор шуд','Restored'):t('Сбой','Носозӣ','Incident')
        log.append(node('p',r.ended?'recovered':'critical',services[r.service]+' · '+label+' · '+stamp(r.started)+(r.ended?' → '+stamp(r.ended):'')))
      }
    }catch{if(version===notices)warning(monitorOff)}
  }
  let initialized=false
  function refresh(full){
    live()
    if(full||!initialized){
      initialized=true
      users();history();listEvents()
    }else occupancy()
  }
  return {refresh,history,health}
})()
