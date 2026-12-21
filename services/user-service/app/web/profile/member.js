function refreshMemberName(){
  const title=document.querySelector('#display-name')
  if(!title)return
  const fields=document.getElementById('form').elements
  title.textContent=[fields.first_name.value.trim(),fields.last_name.value.trim()].filter(Boolean).join(' ')||
    fields.email.value.split('@')[0]
}

async function showProfile(user){
  const {node,btn,t,request}=TK
  const member=document.querySelector('#member'),badges=document.querySelector('#achievements'),saved=document.querySelector('#watchlist')
  document.querySelector('#contacts-title').textContent=t('Контактные данные','Маълумот барои тамос','Contact details')
  const title=t('Мои достижения','Дастовардҳои ман','My achievements')
  const edit=t('Изменить оформление','Ороишро иваз кунед','Customize profile')
  const apply=t('Сохранить','Сабт кардан','Save')
  const back=t('Отмена','Бекор кардан','Cancel')
  const avatarNames=t(['Пилот','Дайвер','Кот','Лис','Меломан','Космонавт'],
    ['Халабон','Ғаввос','Гурба','Рӯбоҳ','Мусиқидӯст','Кайҳоннавард'],
    ['Pilot','Diver','Cat','Fox','Music lover','Astronaut'])
  const covers=t(['Закат','Лагуна','Сумерки','Рассвет'],['Ғуруб','Лагуна','Шом','Саҳар'],['Sunset','Lagoon','Dusk','Sunrise'])
  const userPic=i=>{
    const face=node('div','character')
    face.dataset.kind=i
    face.setAttribute('role','img')
    face.setAttribute('aria-label',avatarNames[i])
    const palette=['#b6d5ff','#4edde7','#e4cffd','#ff9c50','#ef7bba','#e4efff']
    const animal=i===2||i===3
    const extras=[
      '<path d="M19 39Q15 22 29 20Q50 10 71 20Q85 22 81 39Z" fill="#2d46b7"/><path d="M20 37Q50 45 80 37L77 43Q50 56 23 43Z" fill="#15245a"/><path d="M37 26L50 30L63 26L50 34Z" fill="#ffdc65"/>',
      '<rect x="22" y="40" width="56" height="27" rx="13" fill="none" stroke="#c6ffeb" stroke-width="5"/><path d="M72 61Q85 71 85 50V27" stroke="#eb775a" stroke-width="6" fill="none"/><circle cx="85" cy="13" r="4" fill="#fff"/>',
      '<path d="M36 72L42 67M64 72L58 67M28 70L35 67M72 70L65 67" stroke="#7050bf" stroke-width="2"/>',
      '<path d="M18 60L43 67L50 77L57 67L82 60Q73 91 50 89Q27 91 18 60" fill="#fff2d7"/><path d="M44 69Q50 66 56 69L50 75Z" fill="#201839"/>',
      '<path d="M16 54C14 1 86 1 84 54" stroke="#292b7b" stroke-width="7" fill="none"/><rect x="9" y="43" width="14" height="27" rx="7" fill="#3639ac"/><rect x="77" y="43" width="14" height="27" rx="7" fill="#3639ac"/>',
      '<circle cx="49" cy="51" r="36" stroke="#fff" stroke-width="6" fill="none"/><path d="M29 33Q42 20 60 26" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>'
    ]
    face.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="'+palette[i]+'">'+
      (animal?'<path d="M18 52L18 14L44 33H56L82 14V52Z"/>':'')+
      '<circle cx="50" cy="54" r="34"/></g><rect x="22" y="36" width="56" height="32" rx="15" fill="#172143"/>'+
      '<g class="eyes" fill="#c5ff81"><rect x="35" y="46" width="6" height="13" rx="3"/><rect x="59" y="46" width="6" height="13" rx="3"/></g>'+
      '<path d="M45 71Q50 76 55 71" fill="none" stroke="#2a315e" stroke-width="2.2" stroke-linecap="round"/>'+extras[i]+'</svg>'
    return face
  }
  const hero=node('div','passport')
  hero.innerHTML='<div class="orbit-art" aria-hidden="true"><div></div><span>✦</span><span>✧</span><span>✦</span></div><div class="portrait"></div><div class="identity"><small></small><h2 id="display-name"></h2><div id="mileage"></div></div>'
  hero.querySelector('small').textContent=user.role==='admin'?t('Администратор','Маъмур','Administrator'):'TICKETON CLUB'
  const settings=node('div','look-picker')
  settings.hidden=true
  const launch=btn(edit,()=>{settings.hidden=!settings.hidden;preview();launch.setAttribute('aria-expanded',String(!settings.hidden))},'customize')
  launch.disabled=true
  hero.append(launch)
  member.append(hero,settings)
  member.hidden=false;refreshMemberName()
  let look={avatar:0,cover:0},pending={...look}
  function preview(){
    hero.dataset.cover=pending.cover
    hero.querySelector('.portrait').replaceChildren(userPic(pending.avatar))
    for(const option of settings.querySelectorAll('[data-choice]'))option.setAttribute('aria-pressed',String(pending[option.dataset.choice]===Number(option.value)))
  }
  preview()
  function selector(key,name,labels){
    const block=node('div','options')
    block.append(node('b','',name))
    labels.forEach((label,index)=>{
      const option=btn('',()=>{pending[key]=index;preview()},'option '+key+'-opt')
      option.dataset.choice=key;option.value=index;option.title=label
      option.setAttribute('aria-label',label)
      if(key==='avatar')option.append(userPic(index))
      else option.dataset.cover=index
      block.append(option)
    })
    settings.append(block)
  }
  selector('avatar',t('Аватар','Тасвир','Avatar'),avatarNames)
  selector('cover',t('Обложка','Муқова','Cover'),covers)
  const err=node('span','look-error')
  const done=btn(apply,async()=>{
    const snapshot={...pending}
    done.disabled=true;err.textContent=''
    try{
      look=await request('/users/me/appearance','PUT',snapshot)
      pending={...look};preview()
      settings.hidden=true;launch.setAttribute('aria-expanded','false')
    }catch(e){err.textContent=e.message}
    finally{done.disabled=false}
  },'save-look')
  settings.append(done,btn(back,()=>{
    pending={...look};preview();settings.hidden=true;launch.setAttribute('aria-expanded','false')
  },'dismiss-look'),err)
  const [prefs,travel,events]=await Promise.allSettled([request('/users/me/preferences'),request('/tickets/me/travel'),TK.catalog()])
  if(prefs.status==='fulfilled'){
    const {avatar,cover}=prefs.value
    look={avatar,cover};pending={...look};launch.disabled=false;preview()
  }else launch.textContent=t('Настройки недоступны','Танзимот дастнорас аст','Settings unavailable')
  const catalog=new Map((events.value||[]).map(event=>[event.id,event]))
  badges.hidden=false
  badges.append(node('h2','',title))
  if(travel.value&&events.value){
    const {trips,points,discount}=travel.value
    const byType=trips.map(row=>catalog.get(row.event)?.category)
    hero.querySelector('#mileage').textContent=points+t(' баллов',' хол',' points')+'  ·  '+t('Скидка ','Тахфиф ','Discount ')+discount+'%'
    const milestones=[
      ['✈',t('Первый полёт','Парвози аввал','First flight'),t('Пройти контроль на рейс','Назорати парвозро гузаред','Check in for a flight'),1,byType.filter(c=>c==='flight').length],
      ['⌖',t('Путешественник','Сайёҳ','Traveller'),t('Три поездки любым транспортом','Се сафар бо нақлиёт','Take three trips'),3,byType.filter(c=>['train','bus','flight'].includes(c)).length],
      ['♫',t('Меломан','Мусиқидӯст','Music fan'),t('Посетить три концерта','Ба се консерт равед','Attend three concerts'),3,byType.filter(c=>c==='concert').length]
    ]
    badges.append(node('p','explain',t('Учитываем билеты, проверенные на входе.','Чиптаҳои санҷидашуда ба ҳисоб гирифта мешаванд.','Only scanned tickets count.')))
    for(const [icon,name,desc,total,n] of milestones){
      const row=node('div','medal')
      row.dataset.earned=n>=total
      const info=node('div','medal-info')
      const prog=node('progress')
      prog.max=total;prog.value=Math.min(n,total);prog.setAttribute('aria-label',name)
      info.append(node('b','',name),node('span','',desc),prog)
      row.append(node('div','coin',icon),info,node('strong','',n>=total?'✓':n+'/'+total))
      badges.append(row)
    }
    const globe=node('a','globe-link',t('Мои поездки и 3D-глобус ↗','Сафарҳо ва глобус ↗','My journeys and 3D globe ↗'))
    globe.href='/wallet/#journeys';badges.append(globe)
  }else badges.append(node('p','',t('Не удалось получить данные. Обновите страницу.','Маълумот дастнорас аст.','Could not load achievements.')))
  if(prefs.value&&events.value){
    const picked=prefs.value.favorites.map(id=>catalog.get(id)).filter(Boolean)
    const link=node('a','',t('Избранное','Дӯстдошта','Favorites')+' · '+picked.length+' ↗')
    link.href='/events/#favorites'
    saved.append(link)
    for(const event of picked.slice(0,4)){
      const entry=node('a','',event.title)
      entry.href='/events/?id='+event.id
      saved.append(entry)
    }
    saved.hidden=false
  }
}
