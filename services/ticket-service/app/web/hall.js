function seatText(code){
  if(!code)return ''
  const [row,number]=code.split('-')
  return 'Ряд '+row+' · Место '+number
}

function openHall(event){
  const vip=event.seat_layout==='private-8'
  const flight=vip||event.seat_layout==='flight-36',rail=event.seat_layout==='rail-24'
  const width=vip?2:flight?6:rail?4:12, rows=vip?4:6
  const vehicle=flight||rail
  const mode=vip?'private':flight?'flight':rail?'rail':'jazz'
  document.body.dataset.kind=mode
  document.body.classList.add('booking')
  document.title=event.title+' — Ticketon'
  const hall=document.createElement('section')
  hall.id='hall'
  hall.innerHTML=`
    <canvas id="room" aria-label="Интерактивный концертный зал"></canvas>
    <div id="shade"></div>
    <div class="caption"><small>КОНЦЕРТ &nbsp; / &nbsp; ДУШАНБЕ</small><h1></h1><p></p></div>
    <div class="views"><button id="space">3D-зал</button><button id="plan">Схема</button></div>
    <div id="chart" hidden><div class="proscenium">С Ц Е Н А</div><div id="rows"></div></div>
    <div class="controls"><button id="view" disabled>Вид с места</button><button id="reset" title="Общий вид" aria-label="Общий вид">↺</button></div>
    <div id="hint" role="status"></div>
    <div class="foot">
      <div class="legend"><span>Свободно</span><span>Занято</span><span>Ваше место</span></div>
      <div class="tray"><div><small>ПАРТЕР</small><b id="chair" aria-live="polite">Выберите место</b></div>
      <div class="total"><small>1 БИЛЕТ</small><b></b></div>
      <button id="buy" disabled>Купить билет <span>↗</span></button></div>
    </div>`
  document.body.append(hall)
  if(demo||sessionStorage.training){
    const links=document.createElement('div')
    links.className='journeys'
    let changing=false
    for(const [id,name] of [[10,'Концерт'],[11,'Самолёт'],[13,'Бизнес-джет'],[12,'Поезд']]){
      const link=document.createElement('a')
      link.href='?'+(demo?'demo=1&':'')+'event_id='+id
      link.textContent=name
      link.onclick=async e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
        e.preventDefault()
        if(changing||id===event.id)return
        changing=true
        try{
          const next=demo?samples[id]:await api('/ui/event/'+id)
          const replace=async()=>{
            history.replaceState(null,'',link.href)
            scene?.dispose()
            links.remove()
            hall.remove()
            openHall(next)
          }
          if(matchMedia('(prefers-reduced-motion: reduce)').matches)await replace()
          else if(document.startViewTransition)await document.startViewTransition(replace).finished
          else{
            await hall.animate([{opacity:1},{opacity:0}],{duration:240}).finished
            await replace()
            $('#hall').animate([{opacity:0},{opacity:1}],{duration:320})
          }
        }catch(err){
          changing=false
          show('Не удалось открыть маршрут',err.message)
        }
      }
      if(id===event.id)link.setAttribute('aria-current','page')
      links.append(link)
    }
    document.querySelector('nav').insertBefore(links,$('#catalog'))
    $('#catalog').hidden=true
    $('#account').hidden=true
  }
  if(vehicle){
    $('#space').textContent=flight?'3D-салон':'3D-вагон'
    $('#room').setAttribute('aria-label',flight?'Салон самолёта':'Вагон поезда')
    $('.proscenium').textContent=flight?'НОС САМОЛЁТА':'ПО ХОДУ ДВИЖЕНИЯ'
    $('.tray small').textContent=vip?'ЧАСТНЫЙ РЕЙС':flight?'ЭКОНОМ':(demo||sessionStorage.training?'ВАГОН 04':'ВАГОН')
  }
  const price=Number(event.price).toLocaleString((window.ticketLocale||'ru-RU'))+' '+event.currency
  const date=new Date(event.date_time).toLocaleString((window.ticketLocale||'ru-RU'),{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dushanbe'})
  $('.caption h1').textContent=event.title
  $('.caption p').textContent=event.venue_name+'  ·  '+date
  $('.caption small').textContent=(vip?'БИЗНЕС-ДЖЕТ':flight?'АВИАБИЛЕТ':rail?'ЖД БИЛЕТ':'КОНЦЕРТ')+'  /  '+(vehicle&&(demo||sessionStorage.training)?'ДЕМО':event.city.toUpperCase())
  $('.total b').textContent=price
  const busy=new Set(event.blocked_seats)
  for(const [seat,key] of Object.entries(event.my_holds||{})){
    busy.delete(seat)
    sessionStorage['order.'+event.id+'.'+seat]=key
  }
  if(!demo)$('#buy').firstChild.textContent='Забронировать '
  if(demo)read().filter(t=>t.event_id===event.id&&t.status==='confirmed').forEach(t=>busy.add(t.seat))
  let selected='',scene,preview=false,map=false
  const picked=new Set()
  let reserving=false
  const promo=document.createElement('input')
  promo.id='coupon'
  promo.placeholder='Промокод'
  promo.maxLength=24
  promo.setAttribute('aria-label','Промокод')
  if(!demo)$('#buy').before(promo)
  const buttons=new Map()
  for(let r=1;r<=rows;r++){
    const row=document.createElement('div')
    row.innerHTML='<span>'+r+'</span>'
    for(let n=1;n<=width;n++){
      const seat=r+'-'+n, button=document.createElement('button')
      button.textContent=n
      button.setAttribute('aria-label',seatText(seat))
      button.onclick=()=>choose(seat)
      buttons.set(seat,button)
      row.append(button)
    }
    $('#rows').append(row)
  }
  function choose(seat){
    if(reserving||!event.available_tickets||busy.has(seat))return
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
      $('#chair').animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:260})
    }
    if(demo)picked.clear()
    if(picked.has(seat))picked.delete(seat)
    else if(picked.size<Math.min(6,event.available_tickets))picked.add(seat)
    else {$('#hint').textContent='Лимит мест в заказе';return}
    selected=[...picked].at(-1)||''
    preview=false
    update()
  }
  function update(){
    $('#outside')?.classList.remove('on')
    $('#chart').hidden=!map
    $('#room').hidden=map
    $('#plan').classList.toggle('on',map)
    $('#space').classList.toggle('on',!map)
    $('#space').disabled=!scene
    $('#reset').hidden=!scene
    $('#view').hidden=!scene
    $('#view').disabled=!selected
    $('#view').textContent=preview?'К выбору мест':'Вид с места'
    $('#buy').disabled=reserving||!selected||!event.available_tickets
    $('#chair').textContent=picked.size>1?[...picked].join(' · '):seatText(selected)||'Выберите место'
    $('.total small').textContent=picked.size>1?'× '+picked.size:'1 БИЛЕТ'
    $('.total b').textContent=(Number(event.price)*Math.max(1,picked.size)).toLocaleString(window.ticketLocale)+' '+event.currency
    $('#hint').textContent=(!event.available_tickets||busy.size>=rows*width)?'Мест нет':preview?'Потяните, чтобы осмотреться':map||selected?'':'Нажмите на кресло для выбора места'
    for(const [seat,btn] of buttons){
      btn.disabled=busy.has(seat)||!event.available_tickets
      btn.setAttribute('aria-pressed',String(picked.has(seat)))
    }
    scene?.set(selected,preview,map,picked)
  }
  $('#plan').onclick=()=>{map=true;preview=false;update()}
  $('#space').onclick=$('#reset').onclick=()=>{map=false;preview=false;update()}
  $('#view').onclick=()=>{map=false;preview=!preview;update()}
  $('#buy').onclick=async()=>{
    const seat=selected

    if(!demo){
      if(reserving)return
      reserving=true
      $('#buy').disabled=true
      const group=[...picked], holds=[]
      const release=async()=>{
        for(const h of holds){
          if(h.paid)continue
          try{
            await api('/tickets/'+h.id+'/hold','DELETE')
            sessionStorage.removeItem(h.name)
          }catch{}
        }
      }
      let current
      const code=promo.value.trim()
      try{
        let end=Infinity
        for(const place of group){
          current=place
          const name='order.'+event.id+'.'+place
          const key=sessionStorage[name] ||= crypto.randomUUID()
          const hold=await api('/tickets?hold=true','POST',{event_id:event.id,seat:place,promo:code},key)
          if(hold.status!=='held'){
            sessionStorage.removeItem(name)
            await release()
            return finishOrder(hold.id)
          }
          holds.push({...hold,key,name})
          end=Math.min(end,Date.now()+hold.seconds*1000)
        }
        let paying=false,done=false
        const sum=holds.reduce((v,h)=>v+Math.round(Number(h.price)*100),0)/100
        show(event.title,[date,...group.map(seatText)].join(' · '),'Оплатить '+sum.toFixed(2)+' '+(event.currency||'TJS'),async()=>{
          paying=true
          try{
            for(const h of holds){
              if(h.paid)continue
              const receipt=await api('/tickets/'+h.id+'/demo-pay?lang='+document.documentElement.lang,'POST',{},h.key)
              h.paid=receipt.id
              sessionStorage.removeItem(h.name)
            }
            done=true
            finishOrder(holds[0].paid)
          }catch(err){
            const count=holds.filter(h=>h.paid).length
            if(count){
              await release()
              done=true
              show('Оформлено '+count+' из '+holds.length,err.message,'Мои билеты',()=>finishOrder(holds[0].paid))
            }else throw err
          }finally{paying=false}
        })
        if(sum<Number(event.price)*group.length)$('#detail p').append(' · −'+(Number(event.price)*group.length-sum).toFixed(2)+' '+event.currency)
        const pay=$('#detail button')
        pay.className='primary'
        const card=document.createElement('div')
        card.className='training-card'
        card.innerHTML='<b>ticketon &nbsp; / &nbsp; ДЕМО</b><strong>•••• &nbsp; •••• &nbsp; •••• &nbsp; 2027</strong><span>Место за вами ещё <time></time></span>'
        pay.before(card)
        const note=document.createElement('small')
        note.textContent='Учебная оплата · деньги не списываются'
        card.after(note)
        function tick(){
          const left=Math.max(0,Math.ceil((end-Date.now())/1000))
          card.querySelector('time').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
          if(!left&&!paying){pay.disabled=true;pay.textContent='Бронь истекла'}
        }
        tick()
        const timer=setInterval(tick,500)
        dialog.addEventListener('close',async()=>{
          clearInterval(timer)
          if(done||paying)return
          await release()
        },{once:true})
      }catch(err){
        await release()
        show('Бронь недоступна',err.message)
        if(err.code==='SEAT_TAKEN'){busy.add(current);picked.delete(current);selected=[...picked].at(-1)||''}
      }finally{reserving=false;update()}
      return
    }
    show(event.title,[date,event.venue_name,seatText(seat)].join(' · '),'Купить за '+price,async()=>{
      try{
        let issued
        const tickets=read()
        if(tickets.some(t=>t.event_id===event.id&&t.status==='confirmed'&&t.seat===seat))
          throw Object.assign(Error('Место уже занято'),{code:'SEAT_TAKEN'})
        issued=Date.now()
        save([{id:issued,event_id:event.id,status:'confirmed',price:event.price,seat},...tickets])
        finishOrder(issued)
      }catch(err){
        if(['SEAT_TAKEN','EVENT_SOLD_OUT'].includes(err.code)){
          if(err.code==='EVENT_SOLD_OUT')event.available_tickets=0
          busy.add(seat)
          selected=''
          preview=false
          update()
          dialog.close()
          show('Выберите другое место',err.message)
          return
        }
        throw err
      }
    })
  }
  try{scene=createStage($('#room'),busy,choose,mode,width)}catch(err){console.warn(err);map=true}
  if(flight&&scene){
    const inspect=document.createElement('button')
    inspect.id='outside'
    inspect.textContent='Снаружи'
    inspect.onclick=()=>{
      map=preview=false
      update()
      scene.orbit()
      inspect.classList.add('on')
      $('#space').classList.remove('on')
      $('#hint').textContent='Потяните, чтобы повернуть самолёт'
    }
    $('.views').prepend(inspect)
  }
  if(vehicle&&scene&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const fly=document.createElement('button')
    fly.id='replay'
    fly.textContent='▶  Пролёт'
    fly.onclick=()=>{
      preview=map=false
      update()
      scene.replay()
    }
    $('.controls').prepend(fly)
  }
  update()
}
