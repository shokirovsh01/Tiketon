/* Only explicit constraints rule out listings. Natural-language preferences are
   passed separately to the model for ranking. */
function createTripConversation(engine,places){
  const transport=new Set(['train','flight','bus'])
  const norm=v=>v.toLowerCase().replaceAll('ё','е').trim()
  const datePattern=/выходн|weekend|истироҳат|завтра|tomorrow|фардо|сегодня|today|имрӯз|недел|week|ҳафта|\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}|\d+\s+(?:янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/
  const partyPattern=/двои[хм]|вдвоем|один билет|одного|троих|втроем|два билета|two tickets|for (?:one|two|three)|ду нафар|\d+\s*(?:мест|билет|человек|персон|tickets?|seats?|people|чипта|нафар)/
  const travelPattern=/поех|съезд|уехать|едем|путешеств|поездк|отправиться|отдых|мор[еюя]|пляж|плов|кухн|seaside|cuisine|баҳр|палав|слетат|перелет|рейс|trip|travel|beach|fly |сафар|равам|парвоз/
  const localPattern=/куда (?:мне |нам )?(?:сходить|пойти)|выставк|развлеч|мероприяти|провести вечер|события в городе|местные события|things to do|local event|чорабин/
  const anyDate=/люб[а-я]+ дат|друг[а-я]+ (?:дат|дни)|без дат|неважно когда|any date|other dates|рӯзҳои дигар/
  const anyPrice=/без (?:лимита|бюджета|ограничения цен[ыа])|любой бюджет|any budget|no budget|бе маҳдудият/
  const anyMode=/любо[йм] транспорт|все виды транспорта|any transport|ҳамаи нақлиёт/
  function update(old,raw,now=Date.now()){
    const text=norm(raw)
    const q=engine.query(text,now)
    const s={...old}
    const rejected=[]
    for(const [kind,word] of Object.entries({flight:'самолет|авиа|перелет|лететь|flight|plane|fly|парвоз',bus:'автобус|bus',train:'поезд(?!к)|train|қатора'})){
      if(new RegExp('(?:без|кроме|не на|не хочу|не|no|not by|except|бе)\\s+(?:на |хочу |лететь на )?(?:'+word+')').test(text)){
        q.kinds.delete(kind);rejected.push(kind)
      }
    }
    const ride=[...q.kinds].some(k=>transport.has(k))
    const scope=ride?'travel':q.kinds.size?'local':travelPattern.test(text)||rejected.length||anyMode.test(text)?'travel':localPattern.test(text)?'local':''
    if(scope&&scope!==s.scope){
      s.scope=scope;s.kinds=[];s.private=false;s.excluded=[];s.dest='';s.kids=false;s.sea=false
    }
    if(q.kinds.size||anyMode.test(text)){
      s.kinds=[...q.kinds];s.private=q.private
      s.excluded=[]
    }
    if(rejected.length){
      s.excluded=[...new Set([...(s.excluded||[]),...rejected])]
      s.kinds=(s.kinds||[]).filter(k=>!rejected.includes(k))
      if(rejected.includes('flight'))s.private=false
    }
    if(q.budget!==null)s.budget=q.budget
    else if(/^\d{2,8}$/.test(text))s.budget=Number(text)
    if(anyPrice.test(text))s.budget=null
    if(partyPattern.test(text)||q.party>1)s.party=q.party
    const count=text.match(/(?:на|нас|for|барои)\s+(\d{1,2})(?![.\d/])(?:\s+(?:чел|пассажир|взросл|двоих|нафар)|$)/)
    if(count)s.party=Math.max(1,Number(count[1]))
    if(datePattern.test(text)||q.last){s.first=q.first;s.last=q.last}
    if(anyDate.test(text)){s.first=null;s.last=null}
    if(/не вечером|любое время|any time|ҳар вақт/.test(text))s.evening=false
    else if(q.evening)s.evening=true
    if(q.kids)s.kids=true
    if(/без детей|no kids/.test(text))s.kids=false
    if(q.cheap)s.cheap=true
    if(/любой город|куда угодно|any city|ҳар шаҳр/.test(text)){s.dest='';s.origin=''}
    if(q.cities.length>1){
      s.origin=q.cities[0].id;s.dest=q.cities[1].id
    }else if(q.cities.length){
      const p=q.cities[0]
      const prefix=text.slice(0,text.search(p.pattern))
      if(/(?:из|from|аз)\s*$/.test(prefix)||s.scope==='local')s.origin=p.id
      else if(s.scope==='travel'||/(?:в|до|to|ба)\s*$/.test(prefix))s.dest=p.id
      else s.origin=p.id
    }
    if(/мор[еюя](?:\s|$|[.!?,])|пляж|seaside|beach|баҳр/.test(text))s.sea=true
    if(/вместо моря|не на море|без моря|любой город|куда угодно|речк|рек[аиуе]|крепост|плов|кухн|cuisine|river|палав/.test(text)||q.cities.length&&s.dest)s.sea=false
    return s
  }
  function resolve(s,word,events,now=Date.now()){
    const q=engine.query(word,now)
    const items=events.filter(event=>{
      const trip=transport.has(event.category)
      if((s.scope==='travel'&&!trip)||(s.scope==='local'&&trip)||s.excluded?.includes(event.category))return false
      const names=event.title.split('→')
      if(s.sea&&(!trip||!/дубай|dubai/i.test(names.at(-1))))return false
      const cityMatch=(val,ref)=>!ref||places.find(p=>p.id===ref)?.pattern.test(val)||norm(val)===norm(ref)
      if(!cityMatch(event.city,s.origin)||!cityMatch(trip?names.at(-1):event.city,s.dest))return false
      return true
    })
    const filter={...q,private:Boolean(s.private),kids:s.scope!=='travel'&&Boolean(s.kids),
      cheap:Boolean(s.cheap),evening:Boolean(s.evening),party:s.party||1,budget:s.budget??null,
      cities:[],kinds:new Set(s.kinds||[]),first:s.first||engine.query('',now).first,last:s.last||null}
    return engine.find(word,items,now,filter)
  }
  return {update,resolve}
}
if(typeof module!=='undefined')module.exports=createTripConversation
