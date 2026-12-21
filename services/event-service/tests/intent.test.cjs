// Run with node --test tests/intent.test.cjs from services/event-service.
const test=require('node:test')
const assert=require('node:assert/strict')
const engine=require('../app/web/intent.js')([
  {id:'Dushanbe',pattern:/душанбе|dushanbe/i},{id:'Dubai',pattern:/дубай|dubai/i}
])
const now=Date.parse('2027-01-01T10:00:00+05:00')
const flight={date_time:'2027-01-02T14:00:00+05:00',id:1,title:'Душанбе → Дубай',venue_name:'Test',category:'flight',seat_layout:'flight-36',available_tickets:3,city:'Dushanbe',currency:'TJS',price:1850}
const events=[flight,{...flight,id:2,price:12500,seat_layout:'private-8'},
 {...flight,id:3,title:'За горизонтом',category:'cinema',price:55},
 {...flight,id:4,title:'Музыка',category:'concert',price:75},
 {...flight,id:5,available_tickets:0},
 {...flight,id:6,date_time:'2027-01-04T14:00:00+05:00'},
 {...flight,id:7,date_time:'2026-12-31T15:00:00+05:00'},
 {...flight,id:8,price:700,currency:'USD'}]
const pick=q=>engine.find(q,events,now)
test('The example budget, location and weekend select only available TJS flights',()=>{
 for(const text of ['У меня 2500 сомони. Хочу куда-нибудь слетать на выходные из Душанбе.',
  'Flights from Dushanbe this weekend under 2500 TJS','Парвоз аз Душанбе то 2500 сомонӣ рӯзҳои истироҳат']){
  const {matches,others}=pick(text)
  assert.deepEqual(matches.map(e=>e.id),[1])
  assert.deepEqual(others.map(e=>e.id),[6])
 }
})
test('Party budget and intent in three languages',()=>{
 for(const phrase of ['Кино на двоих до 150 сомони','Cinema for two under 150 TJS','Синамо барои ду нафар то 150 сомонӣ']){
  const {q,matches}=pick(phrase)
  assert.equal(q.party,2)
  assert.deepEqual([...q.kinds],['cinema'])
  assert.equal(matches.length,1)
 }
 assert.equal(pick('Кино на двоих до 100 сомони').matches.length,0)
 assert.deepEqual([...pick('Хочу на концерт').q.kinds],['concert'])
 assert.deepEqual(pick('Частный самолёт в Дубай').matches.map(e=>e.id),[2])
})
test('Exact dates use the Dushanbe calendar day',()=>{
 assert.deepEqual(pick('Самолёт 4 января 2027').matches.map(e=>e.id),[6])
 assert.deepEqual(pick('На самолёте 04.01.2027').matches.map(e=>e.id),[6])
 assert.equal(pick('Кино завтра').matches.length,1)
 assert.equal(pick('4 билета в кино завтра').matches.length,0)
})

test('Keep seaside intent across budget changes and clear it on topic switch',()=>{
  const chat=require('../app/web/conversation.js')(engine,[])
  const travel=chat.update({},'Хочу поехать к морю',now)
  const pair=chat.update(travel,'На двоих до 4000 сомони',now)
  assert.equal(pair.party,2)
  assert.equal(pair.budget,4000)
  const bus={...flight,category:'bus',title:'Душанбе → Худжанд',id:2}
  assert.deepEqual(chat.resolve(pair,'на двоих',[bus,{...flight,price:1850}],now).matches.map(e=>e.id),[1])
  assert.equal(chat.update(pair,'Кино',now).sea,false)
  assert.deepEqual(chat.update(travel,'без самолета',now).excluded,['flight'])
})
