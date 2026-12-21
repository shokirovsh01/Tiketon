/* Shared UI for the three services when served under one origin. */
window.TK=(()=>{
  const html=document.documentElement
  const t=(ru,tg,en)=>({ru,tg,en}[html.lang]||ru)
  const themeKey='ticketon.theme'
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const node=(type,cls,text)=>{
    const el=document.createElement(type)
    if(cls)el.className=cls
    if(text!==undefined)el.textContent=text
    return el
  }
  const btn=(name,fn,cls)=>{
    const el=node('button',cls,name)
    el.type='button'
    el.onclick=fn
    return el
  }
  function setTheme(mode){
    html.dataset.theme=mode
    const b=document.querySelector('#tk-theme')
    if(!b)return
    const dark=mode==='dark'
    b.setAttribute('aria-pressed',String(dark))
    b.title=t('Тёмная тема','Реҷаи торик','Dark mode')
    b.setAttribute('aria-label',b.title)
    b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true">'+
      (dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>':
       '<path d="M20.8 14.5A9.2 9.2 0 0 1 9.5 3.2 9.3 9.3 0 1 0 20.8 14.5Z"/>')+'</svg>'
  }
  setTheme(localStorage.getItem(themeKey)||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))
  addEventListener('storage',e=>{if(e.key===themeKey)setTheme(e.newValue||'light')})
  document.addEventListener('DOMContentLoaded',()=>{
    const nav=document.querySelector('nav')
    if(!nav)return
    const switcher=btn('',()=>{
      const mode=html.dataset.theme==='dark'?'light':'dark'
      const apply=()=>{setTheme(mode);localStorage.setItem(themeKey,mode)}
      if(reduced.matches||!document.startViewTransition)apply()
      else{
        html.classList.add('tk-changing')
        const transition=document.startViewTransition(apply)
        transition.ready.catch(()=>{})
        transition.finished.finally(()=>html.classList.remove('tk-changing'))
      }
    })
    switcher.id='tk-theme'
    nav.append(switcher);setTheme(html.dataset.theme)
  })
  async function request(path,method='GET',body,authenticated=true){
    const headers={}
    if(authenticated&&sessionStorage.access_token)headers.Authorization='Bearer '+sessionStorage.access_token
    if(body)headers['Content-Type']='application/json'
    const res=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'})
    const data=await res.json().catch(()=>null)
    if(!res.ok||data===null)throw Object.assign(new Error(data?.error?.message||
      t('Сервис временно недоступен','Хизматрасонӣ муваққатан дастнорас аст','Service unavailable')),{status:res.status})
    return data
  }
  async function catalog(date=''){
    const items=[]
    for(let page=1;page<=100000;page++){
      const data=await request('/events?size=100&page='+page+(date?'&date_from='+date:''),'GET',null,false)
      items.push(...data.items)
      if(items.length>=data.total||!data.items.length)break
    }
    return items
  }
  const places=[
    {id:'Dushanbe',name:t('Душанбе','Душанбе','Dushanbe'),lat:38.56,lon:68.77,pattern:/душанбе|dushanbe/i},
    {id:'Khujand',name:t('Худжанд','Хуҷанд','Khujand'),lat:40.28,lon:69.62,pattern:/худжанд|хуҷанд|khujand/i},
    {id:'Dubai',name:t('Дубай','Дубай','Dubai'),lat:25.2,lon:55.27,pattern:/дуба[йияе]|dubai/i},
    {id:'Tashkent',name:t('Ташкент','Тошканд','Tashkent'),lat:41.31,lon:69.28,pattern:/ташкент|тошканд|tashkent/i}
  ]
  const city=name=>places.find(item=>item.pattern.test(name))
  const destination=event=>city(event.title.includes('→')?event.title.split('→').at(-1):event.city)
  const timers=new Map()
  let interval
  function countdown(parent,event){
    const date=Date.parse(event.date_time)
    if(!Number.isFinite(date)||date<=Date.now())return
    const label=node('time','tk-countdown')
    label.dateTime=event.date_time
    function update(){
      const time=Math.max(0,Math.ceil((date-Date.now())/1000))
      const days=Math.floor(time/86400)
      const display=[Math.floor(time/3600)%24,Math.floor(time/60)%60,time%60].map(x=>String(x).padStart(2,'0')).join(':')
      label.textContent=time?t('До начала','То оғоз','Starts in')+' · '+(days?days+t(' д. ',' рӯз ','d '):'')+display:t('Началось','Оғоз шуд','Started')
      if(!time)timers.delete(label)
    }
    parent.append(label);timers.set(label,update);update()
    interval??=setInterval(()=>{
      if(document.hidden)return
      for(const [el,fn] of timers)if(el.isConnected)fn();else timers.delete(el)
      if(!timers.size){clearInterval(interval);interval=null}
    },1000)
  }
  const weatherCache=new Map()
  async function weather(parent,event){
    const target=destination(event)
    if(!target)return
    const a=node('a','tk-weather')
    a.href='https://open-meteo.com/'
    a.rel='noopener noreferrer'
    a.target='_blank'
    a.textContent=target.name+' · '+t('Загружаем погоду…','Боду ҳаво…','Loading weather…')
    parent.append(a)
    try{
      const key='weather.'+target.id
      const cached=JSON.parse(sessionStorage.getItem(key)||'null')
      let data=cached?.until>Date.now()?cached.data:null
      if(!data){
        const url='https://api.open-meteo.com/v1/forecast?latitude='+target.lat+'&longitude='+target.lon+'&current=temperature_2m,weather_code&timezone=auto'
        if(!weatherCache.has(key))weatherCache.set(key,fetch(url,{signal:AbortSignal.timeout(6500),referrerPolicy:'no-referrer'})
          .then(r=>r.json()).then(o=>o.current).finally(()=>weatherCache.delete(key)))
        data=await weatherCache.get(key)
        if(!Number.isFinite(data?.temperature_2m))throw Error()
        sessionStorage.setItem(key,JSON.stringify({data,until:Date.now()+900000}))
      }
      const sign=data.weather_code===0?'☀':data.weather_code<=3?'☁':data.weather_code>=95?'ϟ':data.weather_code>=71&&data.weather_code<=77?'❄':'☂'
      a.textContent=sign+' '+target.name+' '+t('сейчас','ҳоло','now')+' · '+Math.round(data.temperature_2m)+' °C · Open-Meteo ↗'
    }catch{a.textContent=target.name+' · '+t('Погода временно недоступна','Ҳаво муваққатан дастнорас аст','Weather unavailable')}
  }
  return {t,request,node,btn,places,city,destination,catalog,countdown,weather,reduced}
})()
