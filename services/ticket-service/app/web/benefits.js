/* Invitations are fragments. The code never appears in HTTP paths, logs or referrers. */
if(location.pathname==='/wallet/'&&/^#gift=[a-zA-Z0-9_-]{43}$/.test(location.hash)){
  sessionStorage.setItem('pendingGift',location.hash.slice(6))
  history.replaceState(null,'',location.pathname)
}
function openPresent(){
  const token=sessionStorage.getItem('pendingGift')
  if(!token)return
  const {t}=TK
  if(!sessionStorage.access_token){
    location.replace('/login/?next=%2Fwallet%2F')
    return
  }
  show(t('Вам подарили билет','Чипта барои шумо','You have a gift'),
    t('Принять билет на текущий аккаунт? У отправителя больше не будет доступа к билету. Передать билет можно один раз.',
      'Чиптаро қабул мекунед? Фиристанда дигар ба он дастрасӣ надорад. Интиқол танҳо як бор имконпазир аст.',
      'Accept in this account? The sender will lose access. A ticket can only be transferred once.'),
    t('Принять билет','Қабул кунед','Accept ticket'),async()=>{
      try{
        const receipt=await api('/tickets/me/redeem','POST',{token})
        sessionStorage.removeItem('pendingGift')
        finishOrder(receipt.id)
      }catch(e){
        if(['GIFT_INVALID','GIFT_SELF'].includes(e.code))sessionStorage.removeItem('pendingGift')
        throw e
      }
    })
  $('#detail button').className='primary'
  dialog.addEventListener('close',()=>sessionStorage.removeItem('pendingGift'),{once:true})
}

function addBenefits(target,ticket,event){
  const {t,node,btn}=TK
  const path='/tickets/'+ticket.id
  const actions=node('section','ticket-extras')
  target.append(actions)
  const error=node('p','action-note')
  error.setAttribute('role','alert')
  const wallets=node('div','wallet-choices'),gift=node('div','give')
  actions.append(wallets,gift,error)
  function control(text,run,cls='trip-btn'){
    return btn(text,async e=>{
      const el=e.currentTarget
      el.disabled=true
      error.textContent=''
      try{await run(el)}
      catch(err){error.textContent=err.message}
      finally{el.disabled=false}
    },cls)
  }
  api('/tickets/me/wallets').then(state=>{
    if(!state.apple&&!state.google){
      const info=node('details','wallet-info')
      info.append(node('summary','',t('Добавить в Wallet','Ба Wallet илова кунед','Add to Wallet')),
        node('p','',t('Apple Wallet и Google Wallet ждут настройки издателя. Скачайте PDF, чтобы открыть QR без интернета.',
        'Танзими Apple Wallet ва Google Wallet анҷом наёфтааст. Барои QR бе интернет PDF гиред.',
        'Apple Wallet and Google Wallet require issuer setup. Download the PDF for offline use.')))
      wallets.append(info)
      return
    }
    if(state.apple)wallets.append(control('Apple Wallet',async()=>{
      const r=await fetch(path+'/wallet/apple',{headers:{Authorization:'Bearer '+sessionStorage.access_token}})
      if(!r.ok||!r.headers.get('content-type')?.includes('application/vnd.apple.pkpass'))throw Error('Apple Wallet')
      const a=node('a')
      a.href=URL.createObjectURL(await r.blob());a.download='ticketon-'+ticket.id+'.pkpass'
      document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    }))
    if(state.google)wallets.append(control('Google Wallet',async()=>{
      const {url}=await api(path+'/wallet/google')
      if(new URL(url).origin!=='https://pay.google.com')throw Error('Google Wallet')
      location.assign(url)
    }))
  }).catch(()=>{})
  if(event.date_time&&Date.parse(event.date_time)<=Date.now())return
  const invite=async()=>{
    const {token,expires}=await api(path+'/gift','POST',{})
    const link=location.origin+'/wallet/#gift='+token
    const field=node('input')
    field.readOnly=true;field.value=link
    field.setAttribute('aria-label',t('Ссылка на подарок','Пайванди туҳфа','Gift link'))
    field.onclick=()=>field.select()
    const copy=control(t('Копировать ссылку','Нусхаи пайванд','Copy link'),async el=>{
      field.select()
      if(navigator.clipboard)await navigator.clipboard.writeText(link)
      else if(!document.execCommand('copy'))throw Error(t('Скопируйте текст вручную','Матнро нусха кунед','Copy the selected text manually'))
      el.textContent=t('Скопировано','Нусха шуд','Copied')
    })
    const until=new Date(expires).toLocaleString(window.ticketLocale,{dateStyle:'medium',timeStyle:'short'})
    gift.replaceChildren(node('p','',t('Ссылка действует до ','Муҳлат то ','Expires ')+until),field,copy)
    if(navigator.share)gift.append(control(t('Поделиться','Фиристодан','Share'),async()=>{
      try{await navigator.share({title:'Ticketon',url:link})}catch(e){if(e.name!=='AbortError')throw e}
    }))
    gift.append(revoke())
  }
  function revoke(){
    return control(t('Отозвать ссылку','Бекор кардан','Revoke link'),async()=>{
      await api(path+'/gift','DELETE')
      display({})
    })
  }
  function display(state){
    gift.replaceChildren()
    if(state.received){
      gift.append(node('small','',t('Получен в подарок','Туҳфа гирифта шуд','Gift received')))
      return
    }
    const button=control(state.active?t('Заменить ссылку','Иваз кардани пайванд','Replace link'):
      t('Подарить билет','Туҳфа кардани чипта','Gift this ticket'),()=>{
      const text=t('Передайте ссылку только получателю. Первый, кто её примет, получит билет. Ваш QR перестанет действовать.',
      'Пайвандро танҳо ба гиранда диҳед. Чипта ба шахси аввал мегузарад ва QR-и шумо бекор мешавад.',
      'Share privately. The first person to accept gets this ticket and your QR stops working.')
      gift.replaceChildren(node('p','',text),control(t('Создать ссылку','Сохтани пайванд','Create link'),invite,'primary'),
        btn(t('Назад','Бозгашт','Back'),()=>display(state),'trip-btn'))
    })
    gift.append(button)
    if(state.active)gift.append(revoke())
  }
  api(path+'/gift').then(display).catch(()=>{})
}
