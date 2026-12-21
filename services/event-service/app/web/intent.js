/* Local intent retrieval with character trigrams, TF-IDF weighting and explicit filters.
   No queries, customer data or travel preferences leave the browser. */
function createTicketSearch(places) {
  const examples={
    flight:'авиабилет самолет самолеты самолетом перелет улететь полететь самолете слетать рейс лететь авиа полет частный джет | flight flights plane fly airline jet | парвоз ҳавопаймо ҳавопаймоҳо тайёра ҳавоӣ парвозҳо',
    train:'железная дорога жд поезд поездом поезде вагон электричка | train rail railway | қатора роҳи оҳан',
    bus:'автобус автобусом автобусе маршрутка автовокзал | bus coach | автобус автобуси',
    cinema:'фильм кинотеатр кино кинотеатре кинозал сеанс фильмы | movie cinema film | синамо филм кинотеатр',
    park:'парк карусель колесо аттракционы горки развлечений парк аттракционов | park ferris rides amusement | боғ чархи фалак аттраксионҳо',
    ocean:'океанариум аквариум рыбы акулы медузы океан подводный мир рыбок | aquarium fishes fish sharks ocean | уқёнусхона аквариум моҳӣ наҳангҳо',
    concert:'музыка концерт концертный джаз послушать музыку концерты фестиваль симфония шашмаком | concert live music jazz | консерт мусиқӣ ҷаз',
    opera:'опера оперу оперы оперный балет | opera ballet | опера балет',
    theatre:'театр спектакль постановка театр драма | theatre theater play | театр намоишнома',
    exhibition:'выставка выставку ремесла экспозиция галерея музей | museum exhibition gallery | намоишгоҳ осорхона'
  }
  const normalize=x=>x.toLowerCase().replaceAll('ё','е').replace(/[\u00a0\u202f]/g,' ')
  const words=x=>normalize(x).match(/[\p{L}]+/gu)||[]
  function grams(word){
    const text='^'+word+'$'
    const set=new Set()
    for(let k=0;k<text.length-2;k++)set.add(text.slice(k,k+3))
    return set
  }
  const train=[],df=new Map()
  for(const [kind,list] of Object.entries(examples)){
    for(const word of new Set(words(list))){
      if(word.length<2)continue
      const bag=grams(word)
      train.push({word,kind,bag})
      for(const g of bag)df.set(g,1+(df.get(g)||0))
    }
  }
  const magnitude=bag=>Array.from(bag).reduce((sum,g)=>sum+Math.log((train.length+1)/((df.get(g)||0)+1))**2,0)
  for(const row of train)row.mass=magnitude(row.bag)
  function classify(text){
    const top=new Set()
    for(const w of words(text)){
      if(w.length<2)continue
      const bag=grams(w)
      const mass=magnitude(bag)
      let best=.56,hit
      for(const row of train){
        if(row.word===w){hit=row.kind;break}
        if(w.length<4)continue
        const overlap=Array.from(bag).filter(g=>row.bag.has(g))
        const score=magnitude(overlap)/Math.sqrt(mass*row.mass)
        if(score>best){hit=row.kind;best=score}
      }
      if(hit)top.add(hit)
    }
    return top
  }
  const localDay=stamp=>new Date(stamp+5*3600000).toISOString().slice(0,10)
  const monthRoots=['январ|янв|jan|январ','феврал|фев|feb|феврал','март|мар|mar','апрел|апр|apr','май|мая|may','июн|jun','июл|jul','август|авг|aug','сентябр|сен|sep','октябр|окт|oct','ноябр|ноя|nov','декабр|дек|dec']
  function query(raw,now=Date.now()){
    const text=normalize(raw).replace(/(\d)\s(?=\d{3}(?:\D|$))/g,'$1')
    const kinds=classify(text)
    if(/поездк/.test(text)&&!/поезд(?:ом|а|е|у)?(?:\s|$)/.test(text))kinds.delete('train')
    if(/бизнес.?джет|частн|private|хусусӣ/.test(text))kinds.add('flight')
    const cities=places.filter(p=>p.pattern.test(text)).sort((a,b)=>text.search(a.pattern)-text.search(b.pattern))
    const amount=text.match(/(\d+(?:[,.]\d+)?)\s*(?:сомони|сомон|сом\b|tjs|смн|сум|тҷс)/i)||
      text.match(/(?:бюджет(?:ом)?|дешевле|до|не дороже|under|below|budget|up to|то)\s*(\d+(?:[,.]\d+)?)(?![.\d])/i)
    const budget=/бесплат|ройгон|free\b/.test(text)?0:amount?Number(amount[1].replace(',','.')):null
    const party=Math.min(999,Number(text.match(/(\d+)\s*(?:мест|билет|человек|персон|tickets?|seats?|people|чипта|нафар)/)?.[1])||
      (/двои[хм]|вдвоем|два билета|two tickets|for two|ду нафар/.test(text)?2:/троих|втроем|for three/.test(text)?3:1))
    const today=localDay(now)
    const day=i=>localDay(now+i*86400000)
    let first=today,last=null
    const date=text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
    const short=text.match(/(?:^|\D)(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?(?:$|\D)/)
    const named=text.match(/(\d{1,2})\s+([\p{L}]+)(?:\s+(\d{4}))?/u)
    const month=named?monthRoots.findIndex(part=>new RegExp('^('+part+')').test(named[2]))+1:0
    if(date||short||month){
      const year=date?.[1]||short?.[3]||named?.[3]
      const suffix='-'+String(Number(date?.[2]||short?.[2]||month)).padStart(2,'0')+'-'+String(Number(date?.[3]||short?.[1]||named[1])).padStart(2,'0')
      first=(year||today.slice(0,4))+suffix
      if(!year&&first<today)first=(Number(today.slice(0,4))+1)+suffix
      last=first
    }else if(/выходн|weekend|истироҳат/.test(text)){
      const wd=new Date(today).getUTCDay()
      const sat=wd===0?-1:6-wd
      first=day(Math.max(0,sat));last=day(sat+1)
    }else if(/послезавтра|day after tomorrow|пасфардо/.test(text))first=last=day(2)
    else if(/завтра|tomorrow|фардо/.test(text))first=last=day(1)
    else if(/сегодня|today|имрӯз/.test(text))last=today
    else if(/недел|week|ҳафта/.test(text))last=day(6)
    return {text,kinds,cities,first,last,budget,party,
      private:/бизнес.?джет|частн|private|хусусӣ/.test(text),
      kids:/ребен|детск|детьми|семь|family|kids|кӯдак|оила/.test(text),
      cheap:/дешев|недорог|cheap|арзон/.test(text),
      evening:/вечер|evening|бегоҳ/.test(text)}
  }
  function find(raw,catalog,now=Date.now(),q=query(raw,now)){
    const matches=[],others=[]
    for(const e of catalog){
      const time=Date.parse(e.date_time)
      if(!Number.isFinite(time)||time<=now||e.available_tickets<q.party)continue
      if(q.budget!==null&&(e.currency!=='TJS'||Math.round(e.price*100)*q.party>Math.round(q.budget*100)))continue
      if(q.kinds.size&&!q.kinds.has(e.category))continue
      if(q.private&&e.seat_layout!=='private-8')continue
      if(q.kids&&!q.kinds.size&&!['cinema','park','ocean'].includes(e.category)&&!/детск|family/i.test(e.title))continue
      if(q.evening&&new Date(time+5*3600000).getUTCHours()<17)continue
      const names=e.title.split('→').map(v=>v.trim())
      const [from,to]=q.cities
      if(to){
        if(!from.pattern.test(e.city)||!to.pattern.test(names[1]||''))continue
      }else if(from){
        const pre=q.text.slice(0,q.text.search(from.pattern))
        const origin=/(?:из|from|аз)\s*$/.test(pre)
        if(origin&&!from.pattern.test(e.city))continue
        if(!origin&&!from.pattern.test(names[1]||e.city)&&!from.pattern.test(e.city))continue
      }
      const date=localDay(time)
      const exact=date>=q.first&&(!q.last||date<=q.last)
      ;(exact?matches:others).push(e)
    }
    const terms=words(q.text).filter(w=>w.length>3)
    const rank=e=>terms.filter(w=>normalize(e.title+' '+e.venue_name).includes(w)).length
    const sort=(a,b)=>(q.cheap?a.price-b.price:0)||rank(b)-rank(a)||Date.parse(a.date_time)-Date.parse(b.date_time)
    return {q,matches:matches.sort(sort),others:others.sort(sort)}
  }
  return {query,find}
}
if(typeof module!=='undefined')module.exports=createTicketSearch
