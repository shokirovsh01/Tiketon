// Private to this browser tab. Send only the last few prompts and eligible catalogue IDs.
function createAdvisor({heart}){
  const {t,node,btn,places}=TK
  const stateEngine=createTripConversation(createTicketSearch(places),places)
  const lang=document.documentElement.lang
  const dialog=document.getElementById('advisor')
  const get=id=>document.getElementById(id)
  const log=get('ai-log'),input=get('ai-prompt'),compose=get('ai-compose')
  const suggestions=get('ai-choices'),send=get('ai-submit')
  const status=get('ai-state')
  const empty=t('Опиши, чего хочется…','Хоҳиши худро навис…','What are you in the mood for?')
  const offline=t('Поиск по афише','Ҷустуҷӯ дар афиша','Catalogue search')
  const ai=t('Локальная модель Qwen','Модели маҳаллии Qwen','Local Qwen model')
  const close=t('Закрыть','Пӯшидан','Close')
  const reset=t('Новый чат','Суҳбати нав','New chat')
  const submit=t('Отправить','Фиристодан','Send')
  const stop=t('Остановить','Манъ кардан','Stop')
  const date=new Intl.DateTimeFormat(window.ticketLocale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dushanbe'})
  const cash=n=>n.toLocaleString(window.ticketLocale,{maximumFractionDigits:2})
  const initial=[
    t('Хочу поехать к морю','Ба соҳили баҳр рафтан мехоҳам','I want a seaside trip'),
    t('Куда сходить с детьми?','Бо кӯдакон ба куҷо равем?','Something fun with kids'),
    t('Поездка на двоих до 800 сомони','Сафар барои ду нафар то 800 сомонӣ','Trip for two under 800 TJS'),
    t('Где попробовать плов?','Палавро дар куҷо чашем?','I want to try local cuisine')
  ]
  const cheaper=t('Подешевле','Арзонтар','Cheaper options')
  const another=t('Другой вариант','Варианти дигар','Another option')
  const anyDate=t('Любые даты','Рӯзҳои дигар','Any date')
  const anyPrice=t('Без ограничения цены','Бе маҳдудият','Any budget')
  const pair=t('На двоих','Барои ду нафар','For two')
  const anyTransport=t('Любой транспорт','Ҳамаи нақлиёт','Any transport')
  const nearby=t('События в городе','Чорабиниҳо дар шаҳр','Local events')
  const storage='ticketon.assistant.1.'+lang
  let memory={turns:[],filters:{}},active=null,restore=null
  try{
    const old=JSON.parse(sessionStorage.getItem(storage))
    if(old?.expires>Date.now()&&Array.isArray(old.turns)&&old.filters)memory=old
  }catch{}
  function save(){
    try{sessionStorage.setItem(storage,JSON.stringify({...memory,expires:Date.now()+1800000}))}catch{}
  }
  function buttonLabel(el,label){
    el.title=label;el.setAttribute('aria-label',label)
  }
  buttonLabel(get('ai-reset'),reset);buttonLabel(get('ai-close'),close)
  buttonLabel(get('ai-open'),t('Открыть чат Ticketon AI','Кушодани Ticketon AI','Open Ticketon AI'))
  buttonLabel(send,submit)
  input.placeholder=empty;input.setAttribute('aria-label',empty)
  get('ai-privacy').textContent=t('Не указывай пароли и данные карты. Покупку подтверждаешь только ты.',
    'Рамзи махфӣ ё маълумоти кортро нанавис. Харидро танҳо худат тасдиқ мекунӣ.',
    'Keep passwords and card details private. Only you can confirm a purchase.')
  const setMode=(source,engine)=>{
    status.textContent=source==='model'?(engine||ai):source==='search'?offline:
      t('Помощник по билетам','Ёвари чиптаҳо','Ticket assistant')
  }
  const tail=()=>requestAnimationFrame(()=>{log.scrollTop=log.scrollHeight})
  function chips(labels){
    suggestions.replaceChildren()
    for(const text of new Set(labels.filter(Boolean)))suggestions.append(btn(text,()=>ask(text)))
  }
  function welcome(){
    setMode()
    const intro=node('div','ai-intro')
    intro.append(node('span','ai-orb','✦'),node('h2','',t('Куда отправимся?','Ба куҷо меравем?','Where shall we go?')),
      node('p','',t('Расскажи, что любишь, сколько вас и какой бюджет. Подберу поездку или событие из афиши.',
        'Дар бораи шавқ, шумораи одамон ва буҷа навис. Ман сафар ё чорабиниро аз афиша интихоб мекунам.',
        'Tell me your interests, group size and budget. I’ll suggest trips or events from the catalogue.')))
    const starters=node('div','ai-starters')
    for(const text of initial){
      const b=btn(text,()=>ask(text))
      b.append(node('span','','↗'));starters.append(b)
    }
    intro.append(starters);log.replaceChildren(intro);chips([])
  }
  function message(text,who='assistant'){
    log.querySelector('.ai-intro')?.remove()
    const line=node('div','ai-row ai-'+who)
    if(who==='assistant')line.append(node('span','ai-orb','✦'))
    const body=node('div','ai-bubble')
    body.append(node('p','',text));line.append(body);log.append(line)
    return body
  }
  function ticket(e,party,first){
    const card=node('div',first?'ai-ticket ai-best':'ai-ticket')
    const href='/events/?id='+e.id
    const name=node('a','ai-title',e.title);name.href=href
    const line=node('div','ai-ticket-meta')
    const price=Math.round(e.price*party*100)/100
    line.append(node('time','',date.format(new Date(e.date_time))),
      node('b','',price?cash(price)+' '+e.currency:t('Бесплатно','Ройгон','Free')))
    const foot=node('div','ai-ticket-foot')
    const link=node('a','',e.seat_layout?t('Выбрать место','Интихоби ҷой','Choose seat'):t('Открыть билет','Кушодани чипта','Ticket details'))
    const seat='/wallet/?event_id='+e.id
    link.href=e.seat_layout?(sessionStorage.access_token?seat:'/login/?next='+encodeURIComponent(seat)):href
    link.append(' ↗')
    const left=t('Свободно','Озод','Available')
    foot.append(node('span','',left+' '+e.available_tickets),link)
    card.append(line,name,node('div','ai-venue',e.venue_name),foot,heart(e))
    return card
  }
  function showReply(turn,items){
    const msg=message(turn.reply)
    if(turn.detail)msg.append(node('p','ai-note',turn.detail))
    for(const [i,item] of items.entries())msg.append(ticket(item,turn.party,i===0))
    if(!items.length&&turn.ids.length)msg.append(node('p','ai-note',t('Предложение уже недоступно.','Пешниҳод дигар дастрас нест.','No longer available.')))
    if(turn.source==='search')msg.append(node('small','ai-muted',t('Без ИИ · результаты поиска','Бе AI · натиҷаҳои ҷустуҷӯ','Search results · AI unavailable')))
    return msg
  }
  function nextChips(){
    const s=memory.filters
    const found=memory.turns.at(-1)?.ids.length
    chips([found&&another,found&&cheaper,s.last&&anyDate,s.budget!=null&&anyPrice,s.party!==2&&pair,
      s.scope==='travel'&&(s.kinds?.length||s.excluded?.length)&&anyTransport,
      s.scope==='travel'?nearby:initial[0]])
  }
  function summary(s){
    const facts=[s.party>1?t('Всего за ','Ҳамагӣ барои ','Total for ')+s.party:'',
      s.budget!=null?'≤ '+cash(s.budget)+' TJS':'',
      s.last?s.first+(s.first!==s.last?' — '+s.last:''):'',
      ...(s.kinds||[]).map(k=>CATEGORIES[k]||k)]
    return facts.filter(Boolean).join(' · ')
  }
  function setBusy(value){
    send.classList.toggle('is-stop',value)
    buttonLabel(send,value?stop:submit)
    send.disabled=!value&&!input.value.trim()
    suggestions.hidden=value
    log.setAttribute('aria-busy',String(value))
  }
  function cancel(){
    active?.abort();active=null;restore=null
    log.querySelector('.ai-wait')?.closest('.ai-row').remove()
    setBusy(false)
  }
  function clear(){
    cancel()
    memory={turns:[],filters:{}}
    sessionStorage.removeItem(storage)
    input.value='';welcome();resize();input.focus()
  }
  async function reopen(){
    if(log.children.length)return
    if(!memory.turns.length){welcome();return}
    const rev=restore={}
    try{
      const current=await TK.catalog()
      if(rev!==restore)return
      for(const turn of memory.turns){
        message(turn.question,'visitor')
        const items=turn.ids.map(id=>current.find(e=>e.id===id&&e.available_tickets>=turn.party&&Date.parse(e.date_time)>Date.now())).filter(Boolean)
        showReply(turn,items)
      }
      setMode(memory.turns.at(-1).source,memory.turns.at(-1).engine)
      nextChips();tail()
    }catch{if(rev===restore)welcome()}
  }
  function open(text){
    if(!dialog.open)dialog.showModal()
    if(text)ask(text)
    else reopen()
    if(matchMedia('(pointer:fine)').matches)input.focus()
  }
  function resize(){
    input.style.height='auto'
    input.style.height=Math.max(42,Math.min(114,input.scrollHeight))+'px'
    send.disabled=!active&&!input.value.trim()
  }
  async function ask(raw){
    const word=raw.trim()
    if(active||!word||word.length>300)return
    if(/^(начать заново|новый чат|сброс|reset|new chat|суҳбати нав)$/i.test(word)){clear();return}
    if(restore&&!log.children.length)restore=null
    input.value='';resize()
    const previous=memory.turns.at(-1)
    const controller=active=new AbortController()
    const {signal}=controller
    const privateText=/\S+@\S+\.\S+|(?:\d[ -]?){12,}|(?:пароль|password|рамзи махфӣ)\s*[:=]/i.test(word)
    message(privateText?'••••••':word,'visitor')
    const wait=message(t('Проверяю билеты…','Чиптаҳоро месанҷам…','Checking tickets…'))
    wait.classList.add('ai-wait')
    setBusy(true);tail()
    let filters=stateEngine.update(memory.filters,word)
    const turn={question:word,party:filters.party||1,ids:[],source:'',reply:'',detail:''}
    let items=[]
    const stopTimer=setTimeout(()=>controller.abort(),31000)
    try{
      if(privateText){
        turn.reply=t('Для подбора не нужны личные данные. Расскажи о поездке, не указывая контакты и пароли.',
          'Маълумоти шахсӣ лозим нест. Танҳо хоҳишҳои худро навис.','Please describe your plans without personal details or passwords.')
      }else if(/^(привет|салом|здравствуй(?:те)?|hello|hi|чем поможешь|что ты умеешь|help)[!?.\s]*$/i.test(word)){
        turn.reply=t('Привет! Могу подобрать поездку или событие. Что тебе ближе — море, новая кухня или вечер в городе?',
          'Салом! Баҳр, таоми нав ё сайри шаҳрро дӯст медорӣ?','Hi! Would you like a seaside trip, a food tour or an evening in town?')
        filters=memory.filters
      }else{
        const events=await TK.catalog()
        if(signal.aborted)throw Error()
        if(previous?.retryDates&&/^(да|ага|yes|ҳа)[!. ]*$/i.test(word)){
          filters.first=null;filters.last=null
        }
        for(const event of events){
          const dest=event.title.split('→')[1]?.trim()
          if(dest&&word.toLowerCase().includes(dest.toLowerCase())&&!places.some(p=>p.pattern.test(dest))){
            filters.dest=dest;filters.scope='travel';filters.sea=false
          }
        }
        const {matches,others}=stateEngine.resolve(filters,word,events)
        const alternative=/другой вариант|другое предлож|еще вариант|ещё вариант|another option|варианти дигар/i.test(word)
        let candidates=matches
        if(alternative&&previous?.ids.length)candidates=candidates.filter(e=>e.id!==previous.ids[0])
        if(/подешевле|дешевле|cheaper|арзонтар/i.test(word)&&previous?.ids[0]){
          const last=events.find(e=>e.id===previous.ids[0])
          if(last)candidates=candidates.filter(e=>e.currency===last.currency&&e.price<last.price)
        }
        const oversized=/^([1-9]\d*)\s*(?:мест|билет|нафар|чипта|people|tickets)/i.exec(word)
        if(Number(oversized?.[1])>999)candidates=[]
        turn.detail=summary(filters)
        if(!candidates.length){
          turn.retryDates=!!others.length&&!matches.length
          turn.reply=others.length&&!matches.length?
            t('На эти даты подходящих билетов нет. Проверить другие дни с тем же бюджетом?',
              'Дар ин рӯзҳо чиптаи мувофиқ нест. Рӯзҳои дигарро санҷам?','Nothing fits these dates. Try other days with the same budget?'):
            t('Подходящих билетов сейчас нет. Попробуй изменить бюджет, направление или количество мест.',
              'Ҳоло чиптаи мувофиқ нест. Буҷа, самт ё шумораи ҷойҳоро иваз кун.','Nothing fits right now. Try changing the budget, destination or group size.')
          if(matches.length&&!candidates.length)turn.reply=t('Другого варианта с такими условиями нет. Можно сменить транспорт или город.',
            'Бо ин шартҳо варианти дигар нест. Нақлиёт ё шаҳрро иваз кун.','No other match. Try another city or type of transport.')
        }else{
          wait.firstChild.textContent=t('Сравниваю варианты…','Вариантҳоро муқоиса мекунам…','Comparing options…')
          const ids=candidates.slice(0,16).map(e=>e.id)
          const turns=[...memory.turns.slice(-4).map(r=>r.question),word]
          let reason=''
          try{
            const r=await fetch('/events/assistant',{method:'POST',signal,headers:{'Content-Type':'application/json'},
              body:JSON.stringify({lang,turns,ids,budget:filters.budget??null,party:turn.party}),cache:'no-store'})
            if(!r.ok)throw Error()
            const data=await r.json()
            turn.source=data.source;turn.engine=data.engine
            items=data.items.filter(e=>ids.includes(e.id))
            // For identical routes prefer economy unless the traveller requested a jet.
            if(!filters.private&&items[0]?.seat_layout==='private-8'){
              const regular=items.findIndex(e=>e.title===items[0].title&&e.seat_layout!=='private-8'&&Number(e.price)<Number(items[0].price))
              if(regular>0){
                items.unshift(...items.splice(regular,1))
                data.reason=''
              }
            }
            reason=data.reason
          }catch(err){
            if(signal.aborted)throw err
            items=candidates.slice(0,3);turn.source='search'
          }
          turn.ids=items.map(e=>e.id)
          const pick=items[0]
          if(!pick)turn.reply=t('Эти места уже недоступны. Проверить ещё раз?','Ин ҷойҳо дигар дастрас нестанд.','Those seats are no longer available.')
          else if(turn.source==='model'){
            const best=t('Мой выбор — ','Пешниҳоди ман — ','My pick is ')+pick.title+'.'
            turn.reply=best+(reason?' '+reason:'')
          }else{
            turn.reply=t('Сейчас модель недоступна. Вот что есть в афише по твоим условиям.',
              'Ҳоло модел дастнорас аст. Натиҷаҳои афиша бо шартҳои ту.','The model is unavailable. Here are catalogue matches for your filters.')
          }
        }
      }
      if(signal.aborted||active!==controller)throw Error()
      if(!privateText){
        memory.filters=filters
        memory.turns=[...memory.turns,turn].slice(-10)
        save()
      }
      setMode(turn.source,turn.engine)
      wait.parentNode.remove()
      const response=showReply(turn,items)
      if(!turn.source&&!turn.ids.length&&!turn.detail)chips(initial.slice(0,3));else nextChips()
      requestAnimationFrame(()=>{log.scrollTop=response.parentNode.offsetTop-14})
    }catch{
      if(active!==controller)return
      wait.parentNode.remove()
      message(signal.aborted?t('Запрос остановлен.','Дархост қатъ шуд.','Request stopped.'):
        t('Не удалось получить афишу. Попробуй ещё раз.','Афиша дастнорас аст. Боз кӯшиш кун.','Could not load listings. Please retry.'))
      suggestions.replaceChildren(btn(t('Повторить','Такрор','Retry'),()=>ask(word)));tail()
    }finally{
      clearTimeout(stopTimer)
      if(active===controller){active=null;setBusy(false)}
    }
  }
  get('ai-close').onclick=()=>dialog.close()
  get('ai-reset').onclick=clear
  get('ai-open').onclick=()=>open()
  input.oninput=resize
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!active){
      e.preventDefault();ask(input.value)
    }
  }
  compose.onsubmit=e=>{
    e.preventDefault()
    if(active)active.abort()
    else ask(input.value)
  }
  dialog.addEventListener('close',()=>{
    if(location.hash==='#assistant')history.replaceState(null,'',location.pathname+location.search)
  })
  dialog.addEventListener('click',e=>{
    if(e.target===dialog&&e.clientX!==0){
      const r=dialog.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
    }
  })
  addEventListener('hashchange',()=>{if(location.hash==='#assistant')open()})
  if(location.hash==='#assistant')setTimeout(()=>open())
  setBusy(false);setMode()
  return {open}
}
