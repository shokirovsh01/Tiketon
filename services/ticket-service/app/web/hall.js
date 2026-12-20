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
  const price=Number(event.price).toLocaleString('ru-RU')+' '+event.currency
  const date=new Date(event.date_time).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Dushanbe'})
  $('.caption h1').textContent=event.title
  $('.caption p').textContent=event.venue_name+'  ·  '+date
  $('.caption small').textContent=(vip?'БИЗНЕС-ДЖЕТ':flight?'АВИАБИЛЕТ':rail?'ЖД БИЛЕТ':'КОНЦЕРТ')+'  /  '+(vehicle&&(demo||sessionStorage.training)?'ДЕМО':event.city.toUpperCase())
  $('.total b').textContent=price
  const busy=new Set(event.blocked_seats)
  if(demo)read().filter(t=>t.event_id===event.id&&t.status==='confirmed').forEach(t=>busy.add(t.seat))
  let selected='',scene,preview=false,map=false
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
    if(!event.available_tickets||busy.has(seat))return
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
      $('#chair').animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:260})
    }
    selected=seat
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
    $('#buy').disabled=!selected||!event.available_tickets
    $('#chair').textContent=seatText(selected)||'Выберите место'
    $('#hint').textContent=(!event.available_tickets||busy.size>=rows*width)?'Мест нет':preview?'Потяните, чтобы осмотреться':map||selected?'':'Нажмите на кресло для выбора места'
    for(const [seat,btn] of buttons){
      btn.disabled=busy.has(seat)||!event.available_tickets
      btn.setAttribute('aria-pressed',String(selected===seat))
    }
    scene?.set(selected,preview,map)
  }
  $('#plan').onclick=()=>{map=true;preview=false;update()}
  $('#space').onclick=$('#reset').onclick=()=>{map=false;preview=false;update()}
  $('#view').onclick=()=>{map=false;preview=!preview;update()}
  $('#buy').onclick=()=>{
    const seat=selected
    const keyName='order.'+event.id+'.'+seat
    show(event.title,[date,event.venue_name,seatText(seat)].join(' · '),'Купить за '+price,async()=>{
      try{
        let issued
        if(demo){
          const tickets=read()
          if(tickets.some(t=>t.event_id===event.id&&t.status==='confirmed'&&t.seat===seat))
            throw Object.assign(Error('Место уже занято'),{code:'SEAT_TAKEN'})
          issued=Date.now()
          save([{id:issued,event_id:event.id,status:'confirmed',price:event.price,seat},...tickets])
        }else{
          const key=sessionStorage[keyName] ||= crypto.randomUUID()
          issued=(await api('/tickets','POST',{event_id:event.id,seat},key)).id
          sessionStorage.removeItem(keyName)
        }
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
