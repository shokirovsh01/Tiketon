/* One responsive navigation bar for the three services. Keep the original links usable
   until the shared scripts and controls have loaded. */
document.addEventListener('DOMContentLoaded',()=>{
  const nav=document.querySelector('header nav')
  if(!nav||!window.TK)return
  const {node,btn,t,request}=TK
  const path=location.pathname
  const wallet=path==='/wallet/'
  const url=new URL(location.href)
  const sample=wallet&&(url.searchParams.has('demo')||location.protocol==='file:')
  const compact=matchMedia('(max-width: 880px)')
  const account=sessionStorage.access_token
  const auth=Boolean(account&&!sample)
  const icons={
    list:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    ticket:'<path d="M5 5h14a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5V7a2 2 0 0 1 2-2Z"/><path d="M15 5v1.4m0 4.2v2.8m0 4.2V19"/>',
    world:'<circle cx="12" cy="12" r="9.3"/><ellipse cx="12" cy="12" rx="4.7" ry="9.3"/><path d="M3 12h18"/>',
    profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-5h4a6 6 0 0 1 6 5v1"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    menu:'<path d="M3 6h18M3 12h18M3 18h13"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    info:'<circle cx="12" cy="12" r="9.3"/><path d="M12 11v5m0-9v.2"/>',
    help:'<path d="M12 6c-2-2-6-2-10-1v14c4-1 8-1 10 1 2-2 6-2 10-1V5c-4-1-8-1-10 1Zm0 0v14"/>',
    stats:'<path d="M4 4v16h16M9 15v-3m5 3V5m5 10V9"/>',
    exit:'<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5"/>',
    route:'<circle cx="6" cy="5" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M9 5h8a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h8"/>',
    heart:'<path d="M12 20 4.5 13C-2 6.5 6.3 0 12 6.3 17.7 0 26 6.5 19.5 13Z"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>'
  }
  function icon(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('aria-hidden','true')
    svg.classList.add('tn-'+name)
    svg.innerHTML=icons[name]
    return svg
  }
  function link(name,title,href){
    const a=node('a','tn-link')
    a.href=href
    a.append(icon(name),node('span','',title))
    return a
  }
  const names={
    tickets:t('Мои билеты','Чиптаҳои ман','My tickets'),
    menu:t('Меню','Меню','Menu'),
    profile:t('Профиль','Профил','Profile'),
    stats:t('Статистика','Омор','Statistics'),
    routes:t('Маршруты','Масирҳо','Routes')
  }
  const brand=nav.querySelector('.brand,.logo')
  brand.href='/events/'
  brand.className='tn-brand'
  brand.setAttribute('aria-label',t('Ticketon · Афиша','Ticketon · Афиша','Ticketon · Explore'))
  const tools=node('div','tn-tools')
  tools.append(...nav.querySelectorAll('#ticket-language,#ticket-language-button,#tk-theme'))
  const links=node('div','tn-links')
  const catalog=link('list',t('Афиша','Афиша','Explore'),'/events/')
  catalog.id='catalog'
  const mine=link('ticket',names.tickets,sample?'/wallet/?demo=1':'/wallet/')
  mine.id='mine'
  links.append(catalog,mine)
  if(auth)links.append(link('world',t('Глобус','Кураи замин','Globe'),'/wallet/#journeys'))
  const shortcut=link('ticket',names.tickets,mine.href)
  shortcut.classList.add('tn-shortcut')
  shortcut.setAttribute('aria-label',names.tickets)
  shortcut.title=names.tickets
  const trigger=btn('',null,'tn-link tn-toggle')
  trigger.id='tn-toggle'
  const menu=node('div','tn-pop')
  menu.id='tn-menu'
  const about=link('info',t('О нас','Дар бораи мо','About'),'/event-assets/about.html#about')
  const guide=link('help',t('Как пользоваться','Роҳнамо','Guide'),'/event-assets/about.html#guide')
  menu.append(link('world','Ticketon AI','/events/#assistant'),about,guide)
  const user=node('div','tn-user')
  const member=btn('',null,'tn-person')
  const panel=node('div','tn-pop')
  panel.id='tn-panel'
  const initials=node('span','tn-initials')
  initials.append(icon('profile'))
  const username=node('span','tn-name',names.profile)
  const mobileSlot=node('div','tn-more')
  mobileSlot.append(trigger,menu)
  const mobile=()=>compact.matches||Boolean(nav.querySelector('.journeys'))
  const popups=[]
  const language=document.getElementById('ticket-language-list')
  function closeAll(restore=false){
    for(const [b,p] of popups){
      if(p.hidden)continue
      p.hidden=true
      b.setAttribute('aria-expanded','false')
      if(restore)b.focus({preventScroll:true})
    }
  }
  function connect(b,p){
    popups.push([b,p])
    p.hidden=true
    b.setAttribute('aria-controls',p.id)
    b.setAttribute('aria-expanded','false')
    b.onclick=()=>{
      const next=p.hidden
      closeAll()
      if(next){p.hidden=false;b.setAttribute('aria-expanded','true')}
    }
    b.addEventListener('keydown',e=>{
      if(e.key!=='ArrowDown')return
      e.preventDefault()
      if(p.hidden)b.click()
      p.querySelector('a,button')?.focus()
    })
    p.addEventListener('click',e=>{if(e.target.closest('a'))closeAll(true)})
  }
  connect(trigger,menu)
  if(auth){
    member.setAttribute('aria-label',names.profile)
    member.append(initials,username,icon('down'))
    const profile=link('profile',names.profile,'/profile/')
    const favorites=link('heart',t('Избранное','Дӯстдошта','Saved'),'/profile/#watchlist')
    const logout=btn('',()=>{
      sessionStorage.removeItem('access_token')
      sessionStorage.removeItem('training')
      location.replace('/login/')
    },'tn-link tn-logout')
    logout.id='logout'
    logout.append(icon('exit'),t('Выйти','Баромадан','Sign out'))
    panel.append(profile,favorites,logout)
    user.append(member,panel)
    connect(member,panel)
    member.id='tn-member'
    request('/users/me').then(person=>{
      const first=person.first_name?.trim()
      const last=person.last_name?.trim()
      if(first||last){
        username.textContent=first||last
        initials.textContent=[first,last].filter(Boolean).map(name=>[...name][0]).join('').toUpperCase()
      }
      if(person.role==='admin'){
        const dashboard=link('stats',names.stats,'/wallet/admin/')
        dashboard.classList.add('tn-admin')
        links.append(dashboard)
        const routes=link('route',names.routes,'/wallet/admin/#routes')
        panel.insertBefore(routes,logout)
        activate()
      }
    }).catch(err=>{
      if(err.status===401&&sessionStorage.access_token===account){
        sessionStorage.removeItem('access_token')
        location.reload()
      }
    })
  }else if(sample){
    const reset=nav.querySelector('#account')
    if(reset){reset.hidden=false;reset.className='tn-link';menu.append(reset)}
  }else{
    const next=path==='/login/'||path==='/register/'?url.searchParams.get('next'):path+location.search
    const login=link('arrow',t('Войти','Ворид шудан','Sign in'),'/login/?next='+encodeURIComponent(next||'/events/'))
    login.className='tn-login'
    login.id='account'
    user.append(login)
  }
  const journeys=nav.querySelector('.journeys')
  nav.replaceChildren(brand,links,mobileSlot,tools,shortcut,user)
  if(journeys)nav.prepend(journeys)
  nav.classList.add('tn')
  nav.setAttribute('aria-label',t('Главная навигация','Роҳнамои асосӣ','Main navigation'))
  nav.parentNode.classList.add('tn-header')
  function arrange(){
    const small=mobile()
    closeAll()
    nav.classList.toggle('tn-small',small)
    if(small){
      trigger.replaceChildren(icon('menu'),icon('close'))
      trigger.setAttribute('aria-label',names.menu)
      menu.prepend(links)
      menu.append(tools)
      nav.append(mobileSlot)
    }else{
      trigger.replaceChildren(node('span','',t('Ещё','Боз','More')),icon('down'))
      trigger.removeAttribute('aria-label')
      brand.after(links,mobileSlot,tools)
    }
  }
  function activate(){
    for(const a of nav.querySelectorAll('a.tn-link')){
      const active=a.pathname===path&&a.hash===location.hash&&
        (!wallet||!url.searchParams.has('event_id'))
      if(active)a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    }
    trigger.classList.toggle('tn-here',path.endsWith('/about.html'))
    member.classList.toggle('tn-here',path==='/profile/')
  }
  arrange();activate()
  compact.addEventListener('change',arrange)
  new MutationObserver(()=>{
    if(mobile()!==nav.classList.contains('tn-small'))arrange()
  }).observe(nav,{childList:true})
  addEventListener('hashchange',()=>{closeAll();activate()})
  for(const type of ['pointerdown','focusin'])document.addEventListener(type,e=>{
    if(!language?.hidden&&language?.contains(e.target))return
    for(const [b,p] of popups){
      if(!p.hidden&&!p.contains(e.target)&&!b.contains(e.target))closeAll()
    }
  })
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&!language?.contains(e.target))closeAll(true)
  })
  addEventListener('pageshow',e=>{
    if(e.persisted&&sessionStorage.access_token!==account)location.reload()
  })
})
