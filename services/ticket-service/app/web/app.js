const $ = selector => document.querySelector(selector)
const params = new URLSearchParams(location.search)
const demo = location.protocol === 'file:' || params.has('demo')
const eventId = Number(params.get('event_id'))
const dialog = $('dialog'), notice = $('#notice'), cards = $('#cards')
const sample = {id:10,title:'Джаз под открытым небом',city:'Душанбе',venue_name:'Кохи Навруз',date_time:'2027-08-15T19:00:00+05:00',price:'45.00',currency:'TJS',available_tickets:15}
const initial = [{id:101,user_id:1,event_id:10,status:'confirmed',price:'45.00'}]
const read = () => JSON.parse(localStorage.getItem('ticketon.demo') || JSON.stringify(initial))
const save = list => localStorage.setItem('ticketon.demo',JSON.stringify(list))
let cancelled=false, revision=0
const page = location.href.split('?')[0].split('#')[0] + (demo?'?demo=1':'')
$('#mine').href=page
$('#catalog').href=demo?'?demo=1&event_id=10':'/events/'
$('#mode').textContent=demo?'Демо · без оплаты':'Ticketon'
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
  const obj=await r.json()
  if(!r.ok)throw Error(obj.error?.message||'Ошибка сервиса')
  return obj
}
function poster(el,event){
  const ctx=el.querySelector('canvas').getContext('2d')
  const gradient=ctx.createLinearGradient(0,0,900,680)
  gradient.addColorStop(0,'#071575')
  gradient.addColorStop(.52,'#324eff')
  gradient.addColorStop(1,'#6812c8')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,900,680)
  for(let n=0;n<138;n++){
    ctx.strokeStyle='hsla('+(175+n*.62)+',100%,77%,.68)'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.moveTo(-30,600-n*1.6)
    ctx.bezierCurveTo(350,770-n*7,460,-290+n*8,980,130+n*2)
    ctx.stroke()
  }
  el.querySelector('strong').textContent=event.title.split(' ')[0].toUpperCase().slice(0,7)
  el.querySelector('small').textContent='LIVE  /  '+event.city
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
  try{event=demo?sample:await api('/ui/event/'+id)}
  catch(e){
    if(!ticket)throw e
    event={title:'Мероприятие №'+id,city:'',venue_name:'Данные площадки недоступны',currency:''}
  }
  if(version!==revision)return
  const el=$('#ticket').content.firstElementChild.cloneNode(true)
  const cost=(ticket?.price??event.price)+' '+event.currency
  const date=event.date_time?new Date(event.date_time).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short',timeZone:'Asia/Dushanbe'}):''
  poster(el,event)
  el.querySelector('label').textContent=ticket?(cancelled?'Отменён':'Подтверждён')+'  /  №'+ticket.id:'Входной билет'
  el.querySelector('h2').textContent=event.title
  el.querySelector('.date').textContent=date
  el.querySelector('.venue').textContent=[event.city,event.venue_name].filter(Boolean).join(' · ')
  el.querySelector('.stub b').textContent=cost
  const button=el.querySelector('button')
  button.textContent=ticket?'Подробнее ↗':event.available_tickets?'Оформить →':'Мест нет'
  button.disabled=!ticket&&!event.available_tickets
  button.onclick=async()=>{
    try{
      if(ticket){
        const t=demo?ticket:await api('/tickets/'+ticket.id)
        show('Билет №'+t.id,[event.title,date,event.venue_name,cost].join(' · '),t.status==='confirmed'?'Отменить билет':null,()=>{
          show('Отменить билет?','Место снова станет доступно другим покупателям.','Да, отменить',async()=>{
            if(demo)save(read().map(x=>x.id===t.id?{...x,status:'cancelled'}:x))
            else await api('/tickets/'+t.id,'DELETE')
            dialog.close()
            await render()
          })
        })
      }else{
        const storageKey='order.'+id
        show(event.title,date+' · 1 билет · '+cost,'Купить за '+cost,async()=>{
          if(demo)save([{id:Date.now(),event_id:id,status:'confirmed',price:event.price},...read()])
          else{
            const key=sessionStorage[storageKey] ||= crypto.randomUUID()
            await api('/tickets','POST',{event_id:id},key)
            sessionStorage.removeItem(storageKey)
          }
          location.href=page
        })
      }
    }catch(e){notice.textContent=e.message}
  }
  cards.append(el)
}
async function render(){
  const version=++revision
  cards.replaceChildren()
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
    const filtered=list.filter(t=>t.status===(cancelled?'cancelled':'confirmed'))
    notice.textContent=filtered.length?'':cancelled?'Отменённых билетов нет.':'Пока нет билетов. Выберите событие в афише.'
    for(const t of filtered)await card(t,version)
  }catch(e){notice.textContent=e.message}
}
document.querySelectorAll('#tabs button').forEach((btn,i)=>btn.onclick=()=>{
  $('#tabs .selected').classList.remove('selected')
  btn.classList.add('selected')
  cancelled=Boolean(i)
  render()
})
render()
