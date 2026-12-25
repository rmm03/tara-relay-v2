const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const I=(n,d=21)=>'<svg class="i" width="'+d+'" height="'+d+'" aria-hidden="true" viewBox="0 0 24 24">'+icons[n]+'</svg>'
const B=(action,body,cls='',label='')=>'<button type="button" class="'+cls+'" '+(label?'aria-label="'+esc(label)+'" ':'')+'data-do="'+esc(action)+'">'+body+'</button>'
const item=(action,icon,name,desc='',end=I('ChevronRight',17),tone='')=>B(action,'<span class="sq '+tone+'">'+I(icon)+'</span><span class="grow">'+name+(desc?'<small>'+desc+'</small>':'')+'</span>'+end,'item')
const heading=(a,b='')=>'<div class="between"><h3>'+a+'</h3>'+b+'</div>'
const cash=x=>'₱'+x.toLocaleString('en-PH',{maximumFractionDigits:2}),total=()=>s.bills.reduce((v,b)=>v+b[1],0)
const people=['You','Mika','Carlo'],cars=['Xpander Black Series','Montero Sport','Kona Hybrid'],colors=['','#f2ece1','#e1f3ed'],categories=['Fuel','Tolls','Food','Stay','Other'],billIcons=['Fuel','Tickets','Utensils','BedDouble','ReceiptText']
const alerts=[['Fuel','Fuel stop','I need to refuel'],['Bath','Restroom','Can we stop for a restroom?'],['Utensils','Food','Let’s stop for food'],['Gauge','Slow down','I’m falling behind'],['Wrench','Breakdown','I need vehicle assistance'],['CircleCheck','Ready','Ready to go!'],['OctagonAlert','Emergency stop','Please stop when safe']]
const places=[['Fuel stop','Fuel','Rosario',-150,-56,'#4a80c7'],['Coffee break','Coffee','Sison',112,12,'#dd9253'],['Pine lookout','Trees','Benguet',270,-171,'#4ca67a'],['Rest area','Bath','Pozorrubio',-107,180,'#6b8daf'],['Lunch stop','Utensils','Rosario',-51,-271,'#dd9253'],['Auto repair','Wrench','Sison',214,141,'#8191ab'],['Hospital','Hospital','Rosario',-260,-111,'#e16c80']]
const base={name:'Baguio Road Trip',origin:'Dagupan',dest:'Baguio',stops:[['Dagupan','06:30','Meet up',true],['Sison','07:45','Coffee break',true],['Rosario','08:15','Fuel stop',false],['Baguio','09:42','Arrive',false]],pack:[['Driver’s license','Personal',0,true],['Tire pressure','Vehicle',0,true],['Water & snacks','Food',1,true],['First aid kit','Shared',2,false],['Power bank','Personal',0,false]],bills:[['Gasoline',1800,0,0,[600,600,600]],['Breakfast',720,2,1,[240,240,240]],['Parking',90,4,2,[30,30,30]]],votes:[['Pine forest picnic',2,false],['Café in the city',1,false]],chats:[['Mika','Let’s regroup in Rosario.'],['Carlo','Sounds good. I’ll follow the convoy.']],activity:['Mika suggested a stop in Rosario.','Carlo joined as sweeper.'],roles:['Member','Leader','Sweeper'],share:true,network:true,threshold:2,watch:true,voice:false,contacts:[],photos:[],viewed:false,dist:76,eff:12,price:62,toll:0}
let s=structuredClone(base),tripID='TR8264',trips={},stored=true
try{let v=JSON.parse(localStorage.getItem('tararelay-ui-v2'));if(v){trips=v.trips;tripID=v.tripID;s=trips[tripID]}}catch{}
function save(){trips[tripID]=s;try{localStorage.setItem('tararelay-ui-v2',JSON.stringify({trips,tripID}));stored=true}catch{stored=false}}
save()
let initial=new URLSearchParams(location.search),tab=Math.max(0,['home','map','trip','wallet','connect'].indexOf(initial.get('view')||'map')),section=Math.max(0,['itinerary','packing','vote','memories'].indexOf(initial.get('tab'))),expanded=false,layer=0,pins=true,zoom=1,mx=0,my=0,focusCar=-1,speeds=[78,82,74],tick=0,timer,ai=[],formHandler,modal=$('#modal'),talkAt=0
const mobile=()=>matchMedia('(max-width:800px)').matches
const demo=()=>tripID==='TR8264'
const arrival=i=>demo()?['9:42 AM','9:40 AM','9:45 AM'][i]:'Pending'
const gap=i=>['','0.8 km ahead','1.2 km behind'][i]
const off=i=>!s.network||(i===0&&!s.share)
const speed=i=>!demo()||off(i)?'—':speeds[i]
const members=()=>demo()?[1,0,2]:[0]
function scene(style=0){
let a=[['#c7e3ff','#f1f9ff','#98c2ee','#629adc','#3668c0','#1b438e','#ffcd72'],['#fedfc7','#fff1ca','#ffc68f','#dc8d68','#96576d','#583f69','#fff8e7'],['#c2eee9','#f0fbf6','#8fd7c2','#6abbb9','#34898a','#186469','#fff5b1']][style%3]
let v='<svg class="scene" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="180" fill="'+a[0]+'"/><circle cx="316" cy="56" r="24" fill="'+a[6]+'"/><path d="M120 64h115q-6-13-29-9q-22-35-48-1q-23-7-38 10M278 32h-73q9-9 20-5q14-17 29-2q15-4 24 7" fill="'+a[1]+'"/>'
let layers=['M0 120 82 73 165 109 264 53 302 80 357 45 400 71','M0 87 88 112 175 81 223 110 264 88 297 106 400 59','M0 145 94 111 186 134 266 105 316 121 400 90','M0 166 188 142 260 156 400 118']
layers.forEach((d,i)=>v+='<path d="'+d+'V185H0Z" fill="'+a[i+2]+'"/>')
for(let i=0;i<39;i++){let x=261+i*3.8,y=157-(x-260)*.27,k=.45+Math.sin(i*1.53)*.2+(i/39)**5*2;v+='<path transform="translate('+x+' '+y+') scale('+k+')" d="M-1 0V-5H-9L-4-15H-7L-3-24H-5L0-40 5-24H3L7-15H4L9-5H1V1Z" fill="'+a[5]+'"/>'}
return v+'<path d="M279 132 Q241 141 280 148 T295 180H223Q264 164 252 156 T279 132" fill="#fff" opacity=".62"/></svg>'}
function toast(msg){clearTimeout(timer);if(modal.open)modal.append($('#toast'));else document.body.append($('#toast'));$('#toast').textContent=msg;timer=setTimeout(()=>$('#toast').textContent='',2500)}
function closeSheet(){document.body.append($('#toast'));modal.close();modal.innerHTML=''}
function sheet(name,body){document.body.append($('#toast'));modal.innerHTML='<div class="between head"><h2>'+name+'</h2>'+B('close',I('X',20),'circle','Close')+'</div>'+body;if(!modal.open)modal.showModal();modal.scrollTop=0}
function redraw(){let y=$('main')?.scrollTop||0;save();render();$('main').scrollTop=y}
function finish(msg){closeSheet();redraw();if(msg)toast(stored?msg:'Storage full. Changes are temporary.')}
function go(t,n=0){closeSheet();tab=+t;expanded=false;section=+n;render()}
function stats(){return '<div class="stats"><div class="stat"><small>Arrival</small><b>'+(demo()?'9:42 <span>AM</span>':'—')+'</b></div><div class="stat"><small>Remaining</small><b>'+(demo()?'1 <span>hr</span> 38 <span>min</span>':'—')+'</b></div>'+B('expand','<small>Convoy '+I(expanded?'ChevronDown':'ChevronUp',13)+'</small><b>'+members().length+' <span>'+(demo()?'vehicles':'vehicle')+'</span></b>','stat')+'</div>'}
function member(i){return B('car:'+i,'<span class="thumb" style="background:'+colors[i]+'"><img alt="" src="'+i+'.png"></span><span class="grow"><b>'+people[i]+'</b><small>'+cars[i].replace(' Black Series','')+' · '+s.roles[i]+'</small></span><span class="right"><b><span data-speed="'+i+'">'+speed(i)+'</span> km/h</b><small>'+(off(i)?'Last known':i?gap(i):'Your vehicle')+'</small></span>','member')}
const talk=()=>B('talk',I('Mic')+'Hold to talk','primary talk')
const alertButton=()=>B('alerts',I('Zap',19)+'Alerts','btn')
function mapView(){
return '<div id="map"><div id="world" class="'+(layer?'terrain':'')+'">'+mapSVG+
(pins?places.map(([name,ic,loc,x,y,c],i)=>'<div class="anchor" style="left:'+x+'px;top:'+y+'px">'+B('place:'+i,I(ic,15),'poi',name).replace('class="poi"','class="poi" style="background:'+c+'"')+'</div>').join(''):'')+
members().map(i=>'<div class="anchor car'+i+'" style="left:'+([0,54,-64][i])+'px;top:'+([0,-146,142][i])+'px">'+B('car:'+i,'<img draggable="false" style="transform:rotate('+[53,27,17][i]+'deg)" alt="" src="'+i+'.png"><span class="tag">'+people[i]+'<strong>'+(!demo()?'Parked':off(i)?'Last seen':'<span data-speed="'+i+'">'+speed(i)+'</span> <em>km/h</em>')+'</strong></span>','vehicle '+(i?'':'me'))+'</div>').join('')+'</div></div>'+
'<span class="demo">Demo map</span>'+B('safety',I('ShieldAlert',19)+'SOS','sos')+'<div class="controls">'+B('layers',I('Layers'),'circle','Map layers')+'<div class="zoom">'+B('in',I('Plus'),'','Zoom in')+B('out',I('Minus'),'','Zoom out')+'</div>'+B('center',I('LocateFixed',23),'circle blue','Center convoy')+'</div>'+B('ai',I('Bot',36)+'Ask Takumi','bot','Ask Takumi')+
'<section class="panel '+(expanded?'expanded':'')+'">'+B('expand','','handle','Toggle convoy list')+'<div class="intro">'+scene()+'<span class="status">'+(!s.network?'Offline':!s.share?'Paused':demo()?'Live':'Planning')+'</span>'+B('trips','<span class="clip">'+esc(s.name)+'</span>'+I('ChevronDown',19),'triptitle')+'<small class="sub">'+esc(s.origin)+' to '+esc(s.dest)+' · '+s.dist+' km</small></div>'+stats()+'<div class="members">'+heading('Convoy <span class="count">'+members().length+'</span>',B('invite',I('UserRoundPlus',17)+'Invite','text'))+members().map(member).join('')+'</div><div class="actions">'+talk()+alertButton()+'</div></section>'
}
function render(){
$('#app').innerHTML='<header>'+B('go:0','<img src="logo.svg" alt=""><span>Tara<span>Relay</span></span>','brand')+'<nav>'+['Home','Map','Trip','Wallet','Connect'].map((t,i)=>B('go:'+i,I(['House','Map','CalendarDays','Wallet','Radio'][i])+t,i===tab?'current':'')).join('')+'</nav><div class="group">'+B('bell',I('Bell',22),'circle bell '+(s.viewed?'seen':''),'Notifications')+B('settings','RM','avatar','Profile and settings')+'</div></header><main class="'+(tab===1?'mapview':'')+'">'+[home,mapView,trip,wallet,connect][tab]()+'</main>'
if(tab===1){arrange();bindMap()}if(tab===4)$('.chat').scrollTop=$('.chat').scrollHeight
}
function arrange(){
let m=$('#map');if(!m)return
let w=m.clientWidth,h=m.clientHeight,scale=Math.max(.35,Math.min((h-(mobile()?35:5))/440,mobile()?w/372:Math.min(1.65,(w-370)/430)))*zoom
let world=$('#world')
if(focusCar>=0){mx=-[0,54,-64][focusCar]*scale;my=-[0,-146,142][focusCar]*scale}
world.style.transform='translate('+mx+'px,'+my+'px) scale('+scale+')';world.style.setProperty('--inv',1/scale)
}
function bindMap(){
let map=$('#map'),start=null,points=new Map(),pinch=0,orig
map.onpointerdown=e=>{if(e.target.closest('button'))return;map.setPointerCapture(e.pointerId);points.set(e.pointerId,e);start=[e.clientX-mx,e.clientY-my];focusCar=-1;if(points.size===2){pinch=distance();orig=zoom}}
function distance(){let [a,b]=points.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
map.onpointermove=e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,e);if(points.size===2){changeZoom(orig*distance()/(pinch||1));return}if(!start)return;mx=Math.max(-480,Math.min(480,e.clientX-start[0]));my=Math.max(-340,Math.min(340,e.clientY-start[1]));arrange()}
map.onpointerup=map.onpointercancel=e=>{points.delete(e.pointerId);start=null}
map.onwheel=e=>{e.preventDefault();changeZoom(zoom*(e.deltaY>0?.88:1.12))}
let handle=$('.handle'),y
handle.onpointerdown=e=>{handle.setPointerCapture(e.pointerId);y=e.clientY}
handle.onpointerup=e=>{if(Math.abs(e.clientY-y)>14){expanded=e.clientY<y;render()}}
}
function changeZoom(n){zoom=Math.max(.7,Math.min(2.6,n));arrange()}
window.addEventListener('resize',arrange)
setInterval(()=>{if(!s.network||!demo())return;tick++;speeds=[78,82,74].map((n,i)=>n+Math.round(4*Math.sin(tick*.73+i*4)));$$('[data-speed]').forEach(el=>el.textContent=speed(+el.dataset.speed))},3000)
const page=(title,action,body)=>'<div class="page"><div class="between"><h1>'+title+'</h1>'+action+'</div>'+body+'</div>'
const card=(title,body,action='')=>'<section class="card">'+(title?heading(title,action):'')+body+'</section>'
const cols=(a,b)=>'<div class="cols"><div class="stack">'+a+'</div><div class="stack">'+b+'</div></div>'
const seg=names=>'<div class="seg">'+names.map((n,i)=>B('section:'+i,n,i===section?'selected':'')).join('')+'</div>'
const progress=(a,b)=>'<div class="progress"><div style="width:'+(100*a/(b||1))+'%"></div></div>'
const next=()=>s.stops.find(v=>!v[3])
const packed=()=>s.pack.filter(x=>x[3]).length
function home(){
let n=next()
return page('Hi, Reymark',B('trips',I('CarFront',18)+'My trips','chip'),cols('<section class="card hero">'+scene()+'<span class="status">'+(demo()?'On the road':'Planning')+'</span><h2>'+esc(s.name)+'</h2><div class="sub">'+esc(s.origin)+' to '+esc(s.dest)+' · '+s.dist+' km</div>'+B('go:1',I('Map',18)+'Open map','primary')+'</section>'+card('Up next',n?item('go:2','MapPin',esc(n[0]),esc(n[2])+' · '+n[1]):item('go:2','Flag','All stops visited','View itinerary'))+card('Trip tools',item('go:2:1','Luggage','Packing list',packed()+' of '+s.pack.length+' packed')+item('go:3','Wallet','Expenses',cash(total())+' spent',undefined,'green')+item('go:2:3','Images','Memories','Album and trip recap',undefined,'orange')),card('Convoy',members().map(member).join(''),B('invite',I('UserRoundPlus',16)+'Invite','text'))+card('',item('ai','Bot','Ask Takumi','Trip assistant · Demo',undefined,'purple')+item('alerts','Zap','Quick alerts','Send a signal to your convoy',undefined,'orange')+item('safety','ShieldAlert','Safety center','SOS, contacts and offline tools',undefined,'red'))))
}
function itinerary(){return cols(card('Stops',s.stops.map(([n,t,d,done],i)=>B('stop:'+i,'<span class="sq '+(done?'green':'')+'">'+I(done?'Check':i===s.stops.length-1?'Flag':'MapPin')+'</span><span class="grow">'+esc(n)+'<small>'+esc(d)+'</small></span><span class="sub">'+t+'</span>'+I('ChevronRight',16),'item')).join(''),B('addstop',I('Plus',17)+'Add stop','text')),card('Plan your drive',item('count','Timer','Departure countdown',s.depart?'<span id="countdown">'+countdown()+'</span>':'Set a departure time')+item('calc','Calculator','Fuel & toll estimate',cash(estimate())+' per vehicle',undefined,'green')+item('download','Download','Save offline','Download your itinerary'))+card('Along the route',[0,1,3,4].map(i=>item('place:'+i,places[i][1],places[i][0],places[i][2]+' · Demo stop')).join('')))}
const estimate=()=>s.dist/s.eff*s.price+s.toll
function countdown(){let sec=Math.floor((s.depart-Date.now())/1000);return sec<0?'Departure time reached':Math.floor(sec/86400)+'d '+Math.floor(sec%86400/3600)+'h '+Math.floor(sec%3600/60)+'m '+sec%60+'s'}
setInterval(()=>{if($('#countdown'))$('#countdown').textContent=countdown()},1000)
function packing(){return cols(card('Checklist',s.pack.map(([n,c,i,done],j)=>'<div class="row">'+B('check:'+j,'<span class="check '+(done?'done':'')+'">'+(done?I('Check',17):'')+'</span><span class="grow"><span class="'+(done?'muted':'')+'">'+esc(n)+'</span><small>'+c+' · '+people[i]+'</small></span>','item grow')+B('pack:'+j,I('Pencil',16),'circle','Edit item')+'</div>').join(''),B('pack',I('Plus',16)+'Add item','text')),card('Packing progress','<div class="stack"><small>'+packed()+' of '+s.pack.length+' items packed</small>'+progress(packed(),s.pack.length)+members().map(i=>'<div class="between">'+people[i]+'<small>'+s.pack.filter(v=>v[2]===i&&!v[3]).length+' left</small></div>').join('')+'</div>'))}
function voting(){return card('Where to next?',s.votes.map(([n,v,m],j)=>'<div class="stack" style="margin:18px 0"><div class="between"><span class="grow">'+esc(n)+'<small>'+v+' vote'+(v===1?'':'s')+'</small></span>'+B('vote:'+j,I(m?'Check':'ThumbsUp',17)+(m?'Voted':'Vote'),'chip '+(m?'selected':''))+'</div>'+progress(v,Math.max(...s.votes.map(v=>v[1]),1))+'</div>').join('')+'<small>Votes are saved on this device.</small>',B('suggest',I('Plus',16)+'Suggest','text'))}
const photos=()=>s.photos.concat(demo()?[['Dagupan',null,1],['Sison',null,0]]:[])
const photo=([n,url,k])=>url?'<img src="'+url+'" alt="'+esc(n)+'">':scene(k)
function memories(){return cols(card('Trip album','<div class="grid">'+photos().map((v,i)=>B('photo:'+i,photo(v)+'<small>'+I('MapPin',15)+' '+esc(v[0])+'</small>','album')).join('')+'</div><small style="margin-top:12px">Photos stay on this device.</small>',B('upload',I('Camera',18)+'Add','text')),card('Travel timeline',s.stops.map((v,i)=>v[3]?item('stop:'+i,'MapPin',esc(v[0]),v[1]+' · '+esc(v[2])):'').join('')+B('recap',I('Share2',18)+'Trip recap','primary wide')))}
function trip(){return page('Trip',B('trips',esc(s.name)+I('ChevronDown',15),'chip clip'),seg(['Itinerary','Packing','Vote','Memories'])+[itinerary,packing,voting,memories][section]())}
function balance(i){return s.bills.reduce((v,b)=>v+(b[3]===i?b[1]:0)-b[4][i],0)}
function wallet(){return page('Wallet',B('bill',I('Plus',17)+'Add expense','btn'),cols('<div class="card banner stack"><small>Total trip expenses</small><h1>'+cash(total())+'</h1><div class="between"><div><small>Your share</small><h3>'+cash(s.bills.reduce((v,b)=>v+b[4][0],0))+'</h3></div>'+B('pay',I('QrCode',18)+'Settle up','btn')+'</div></div>'+card('Balances',[0,1,2].map(i=>item('pay', 'UserRound',people[i],balance(i)>.005?'Gets back':balance(i)<-.005?'Owes':'Settled','<b>'+cash(Math.abs(balance(i)))+'</b>',balance(i)>=0?'green':'orange')).join('')),card('Expenses',s.bills.map(([n,v,c,i],j)=>item('bill:'+j,billIcons[c],esc(n),categories[c]+' · Paid by '+people[i],'<b>'+cash(v)+'</b>')).join('')||'<small>No expenses yet.</small>')+card('Breakdown',categories.map((n,i)=>'<div class="between" style="padding:8px 0"><small>'+n+'</small><b>'+cash(s.bills.reduce((v,b)=>v+(b[2]===i?b[1]:0),0))+'</b></div>').join(''))))}
function messages(list){return '<div class="chat">'+list.map(([n,m])=>'<div class="bubble '+(n==='You'?'mine':'')+'"><small>'+esc(n)+'</small>'+esc(m)+'</div>').join('')+'</div>'}
const compose=(id,placeholder)=>'<form id="'+id+'" class="row"><input aria-label="'+placeholder+'" required maxlength="280" name="msg" placeholder="'+placeholder+'"><button class="primary" aria-label="Send">'+I('Send',18)+'</button></form>'
function connect(){return page('Connect',B('safety',I('ShieldAlert',18)+'Safety','chip danger'),cols(card('Convoy radio','<div class="stack"><small>'+members().length+' vehicle'+(demo()?'s':'')+' · Demo channel</small><div class="actions">'+talk()+alertButton()+'</div>'+item('voice','Headphones','Hands-free mode','Preview voice controls',s.voice?'On':'Off')+'</div>')+card('',item('ai','Bot','Ask Takumi','Try the trip assistant',undefined,'purple')+item('invite','UserRoundPlus','Invite members','Trip code and QR')),card('Group chat','<div class="stack">'+messages(s.chats)+compose('chatForm','Message convoy')+'<small>Demo messages stay on your device.</small></div>')))}
function field(name,key,val='',type='text',extra='required'){return '<label>'+name+'<input type="'+type+'" name="'+key+'" value="'+esc(val)+'" '+extra+' maxlength="65"></label>'}
function pick(name,key,options,selected=0){return '<label>'+name+'<select name="'+key+'">'+options.map((n,i)=>'<option value="'+i+'" '+(+selected===i?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>'}
function form(name,body,submit,handler,more=''){formHandler=handler;sheet(name,'<form id="editor" class="stack">'+body+'<button class="primary">'+submit+'</button>'+more+'</form>')}
function removeBtn(key,i){return i!=null?B('remove:'+key+':'+i,'Remove','text danger'):''}
const num=(n,k,v,min=0)=>field(n,k,v,'number','required min="'+min+'" step="0.01" max="9999999"')
function addStop(i,place){
let v=s.stops[i]||[place?.[2]||'','08:30',place?.[0]||'Stopover',false]
form(i!=null?'Edit stop':'Add stop',field('Location','n',v[0])+field('Time','t',v[1],'time')+field('Activity','d',v[2])+pick('Status','done',['Upcoming','Visited'],+v[3]),'Save stop',f=>{
let row=[f.n,f.t,f.d,!!+f.done];if(i==null)s.stops.push(row);else s.stops[i]=row;s.stops.sort((a,b)=>a[1].localeCompare(b[1]));finish('Itinerary updated')},removeBtn('stops',i))}
function pack(i){
let v=s.pack[i]||['','Personal',0,false],categories=['Personal','Vehicle','Food','Shared']
form(i!=null?'Edit item':'Add item',field('Item','n',v[0])+pick('Category','c',categories,categories.indexOf(v[1]))+pick('Assigned to','i',people,v[2]),'Save item',f=>{s.pack[i??s.pack.length]=[f.n,categories[f.c],+f.i,v[3]];finish('Checklist updated')},removeBtn('pack',i))}
function bill(i){
let v=s.bills[i]||['','',0,0,[0,0,0]],custom=i!=null&&Math.max(...v[4])-Math.min(...v[4])>.011
form(i!=null?'Edit expense':'Add expense',field('Description','n',v[0])+num('Amount (₱)','v',v[1],.01)+'<div class="grid">'+pick('Category','c',categories,v[2])+pick('Paid by','p',people,v[3])+'</div>'+pick('Split','split',['Equally','Custom amounts'],+custom)+'<div id="shares" class="stack">'+people.map((n,i)=>num(n+' (₱)','s'+i,v[4][i])).join('')+'</div><small id="part"></small>','Save expense',f=>{
let a=Math.round(+f.v*100),b=Math.floor(a/3),shares=+f.split?people.map((_,i)=>+f['s'+i]):[0,1,2].map(k=>(b+(k<a%3?1:0))/100)
if(Math.round(shares.reduce((t,v)=>t+v,0)*100)!==a){$('#part').textContent='The shares must total '+cash(+f.v);return}
s.bills[i??s.bills.length]=[f.n,+f.v,+f.c,+f.p,shares];finish('Balances updated')},removeBtn('bills',i))
let update=()=>{let c=+$('[name=split]').value;$('#shares').style.display=c?'grid':'none';$$('#shares input').forEach(el=>el.disabled=!c);$('#part').textContent=c?'Enter each person’s share. Use zero to exclude someone.':cash(+$('[name=v]').value/3)+' each · 3 travelers'}
$('#editor').oninput=update;update()}
function activity(msg){s.activity.unshift(msg);s.viewed=false;save()}
function signal(msg){s.chats.push(['You',msg]);activity(msg);finish('Added to demo chat')}
function showAlerts(){sheet('Quick alerts','<div class="stack"><small>Choose an alert to post to the demo chat.</small><div class="grid">'+alerts.map(([ic,n,d],i)=>B('signal:'+i,'<span class="sq '+(['orange','','orange','purple','orange','green','red'][i])+'">'+I(ic)+'</span><b>'+n+'</b><small>'+d+'</small>','tile')).join('')+'</div></div>')}
function assistant(){
sheet('Ask Takumi','<div class="stack"><small>Demo assistant · Uses this trip’s sample data</small>'+messages([['Takumi','Hi Reymark! What would you like to check?'],...ai])+'<div class="row tight wrap">'+['Who’s behind?','Fuel needed?','Trip spending?','Next stop?','Food ideas?'].map((n,i)=>B('ask:'+i,n,'chip')).join('')+'</div>'+compose('aiForm','Ask about your trip')+'</div>')
let c=$('dialog .chat');c.scrollTop=c.scrollHeight}
function ask(m){
let n=next(),answer=/fuel|gas|liter/i.test(m)?'For '+s.dist+' km at '+s.eff+' km/L, budget '+(s.dist/s.eff).toFixed(1)+' L per car. With tolls, that’s about '+cash(estimate())+'.':/behind|convoy|last|slow|far/i.test(m)?(demo()?'Carlo is 1.2 km behind you. '+(s.network?'His estimated arrival is 9:45 AM.':'That was his last reported position.'):'You’re the only car in this trip.'):/spent|spending|expense|cost|budget|wallet|total/i.test(m)?'You’ve logged '+cash(total())+' in '+s.bills.length+' expenses. Your balance is '+cash(balance(0))+'.':/food|eat|lunch|restaurant|coffee/i.test(m)?'You could add a café stop in Rosario or vote on a picnic in Baguio under Trip.':/next|stop|route|arriv/i.test(m)?n?'Next up is '+n[0]+' at '+n[1]+' for '+n[2].toLowerCase()+'.':'You’ve visited all planned stops.':'In this demo I can check your convoy, fuel, spending, next stop or food ideas.'
ai.push(['You',m],['Takumi',answer]);assistant()}
function recap(){return s.name+'\n'+s.origin+' to '+s.dest+' · '+s.dist+' km planned'+(demo()?' · 38 km traveled':'')+'\nVisited: '+(s.stops.filter(v=>v[3]).map(v=>v[0]).join(', ')||'No stops yet')+'\n'+members().length+' vehicles · '+photos().length+' memories\nTrip spending: '+cash(total())}
function download(){
let text=[s.name,s.origin+' to '+s.dest,...s.stops.map(([n,t,d])=>t+'   '+n+' — '+d),'','Packing list',...s.pack.map(([n,c,i,ch])=>(ch?'✓ ':'□ ')+n+' · '+people[i])].join('\n')
let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='TaraRelay-itinerary.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast('Itinerary ready for offline use')}
async function copy(txt){try{await navigator.clipboard.writeText(txt);toast('Copied')}catch{sheet('Copy text','<textarea rows="6">'+esc(txt)+'</textarea>');$('textarea').select()}}
function upload(){
form('Add memory','<label>Photo<input type="file" accept="image/*" required name="photo"></label>'+field('Location','loc',s.origin)+'<small>Choose a small photo under 1 MB. It stays on this device.</small>','Add to album',f=>{
if(!f.photo.type.startsWith('image/')||f.photo.size>1000000)return toast('Choose an image under 1 MB')
let reader=new FileReader();reader.onload=()=>{s.photos.unshift([f.loc,reader.result]);save();if(!stored){s.photos.shift();save();toast('Storage full. Try a smaller photo.');return}finish('Photo added')};reader.readAsDataURL(f.photo)})}
function settings(){sheet('Trip settings','<div class="row"><span class="avatar">RM</span><div><b>Reymark</b><small>Xpander Black Series</small></div></div><div style="height:18px"></div>'+item('sharing','MapPin','Location sharing',s.share?'Demo · Ends with this trip':'Paused',s.share?'On':'Off')+item('network',s.network?'Wifi':'WifiOff','Simulate offline mode','Show the last known position',s.network?'Off':'On')+item('threshold','RadioTower','Gap alert','When a car falls '+s.threshold+' km behind')+item('safety','ShieldCheck','Safety center')+item('trips','Car','Switch or create trip')+'<small>Prototype only. The map, locations, radio and crew are simulated. Changes are stored in this browser.</small>')}
function safety(){sheet('Safety center','<div class="stack"><p class="sub">This is a demo. SOS only adds a message to your local chat. It cannot contact emergency services or share your real location.</p>'+B('sos',I('Siren')+'Preview SOS','primary dangerBtn')+'<div>'+item('contacts','Phone','Emergency contacts',s.contacts.length+' saved on this device')+item('nearby','Hospital','Nearby help','Sample hospitals and repair shops')+item('sharing','MapPin','Trip location',s.share?'On until trip ends · Tap to pause':'Paused · Tap to enable')+item('download','Download','Save itinerary offline')+'</div></div>')}
function tripsSheet(){sheet('My trips',Object.entries(trips).map(([k,v])=>item('switch:'+k,'Map',esc(v.name),esc(v.origin)+' to '+esc(v.dest),tripID===k?I('Check'):'')).join('')+'<div class="stack">'+B('newtrip',I('Plus')+'Create trip','primary')+B('join',I('QrCode')+'Join with code','btn')+'<small>Trips are local previews. New routes use the sample map.</small></div>')}
function switchTrip(id){tripID=id;s=trips[id];ai=[];mx=my=0;zoom=1;focusCar=-1;save();go(1)}
function act(action){
let [key,arg,extra]=action.split(':'),i=arg==null?undefined:+arg
switch(key){
case 'close':closeSheet();break
case 'go':go(i,extra);break
case 'section':section=i;render();break
case 'expand':if(!mobile()){sheet('Convoy',members().map(member).join('')+B('invite','Invite members','btn wide'));break}expanded=!expanded;render();break
case 'in':changeZoom(zoom*1.2);break
case 'out':changeZoom(zoom*.83);break
case 'center':focusCar=-1;mx=my=0;changeZoom(1);break
case 'layers':sheet('Map layers',item('style:0','Map','Standard','Roads and towns',!layer?I('Check'):'')+item('style:1','Mountain','Terrain','Higher contrast',layer?I('Check'):'')+item('pins','MapPin','Stop suggestions','Show places on the map',pins?'On':'Off')+item('go:2','Route','See itinerary'));break
case 'style':layer=i;finish();break
case 'pins':pins=!pins;finish();break
case 'car':sheet(people[i]+' · '+s.roles[i],'<div class="stack"><div class="row"><span class="thumb"><img src="'+i+'.png" alt=""></span><div><b>'+cars[i]+'</b><small>'+(off(i)?'Last known location · Sison area':i?gap(i):'Your vehicle')+'</small></div></div><div class="grid"><div class="card"><small>Speed</small><h3><span data-speed="'+i+'">'+speed(i)+'</span> km/h</h3></div><div class="card"><small>Arrival</small><h3>'+arrival(i)+'</h3></div></div>'+B('locate:'+i,I('LocateFixed')+'View on map','primary')+B('role:'+i,'Change role','btn')+'</div>');break
case 'locate':focusCar=i;zoom=1.35;go(1);break
case 'role':{let roles=['Leader','Member','Sweeper'];form('Convoy role',pick(people[i],'r',roles,roles.indexOf(s.roles[i])),'Assign role',f=>{let n=roles[f.r],old=s.roles.indexOf(n);if(n!=='Member'&&old>=0)s.roles[old]=s.roles[i];s.roles[i]=n;finish('Role saved')});break}
case 'settings':settings();break
case 'sharing':s.share=!s.share;finish(s.share?'Demo sharing enabled':'Sharing paused');break
case 'network':s.network=!s.network;finish(s.network?'Back online':'Last known positions shown');break
case 'threshold':form('Gap alert',num('Alert distance in km','km',s.threshold,.1),'Save distance',f=>{s.threshold=+f.km;s.watch=true;finish('Gap alert updated')});break
case 'bell':s.viewed=true;save();$('.bell').classList.add('seen');sheet('Notifications',s.activity.map(n=>item('go:4','Bell',esc(n),'Demo convoy')).join('')||'<small>No alerts yet.</small>');break
case 'trips':tripsSheet();break
case 'switch':switchTrip(arg);break
case 'newtrip':form('Create trip',field('Name','name')+field('From','origin')+field('Destination','dest')+num('Distance in km','dist',50,1)+'<small>Start with a sample map and three demo wallet participants.</small>','Create trip',f=>{let id='TR'+Date.now().toString().slice(-7);trips[id]={...structuredClone(base),...f,dist:+f.dist,stops:[[f.origin,'07:00','Depart',false],[f.dest,'09:00','Arrive',false]],pack:[],bills:[],votes:[],chats:[],activity:[],roles:['Leader','Member','Member']};switchTrip(id)});break
case 'join':form('Join trip',field('Trip code','code')+'<small>Try TR8264 or enter the code from a trip on this device.</small>','Join preview',f=>{let id=f.code.toUpperCase().trim();if(Object.hasOwn(trips,id))switchTrip(id);else toast('Code not found on this device')});break
case 'invite':sheet('Invite members','<div class="stack center">'+(demo()?'<img style="width:200px;justify-self:center" src="join.svg" alt="Demo trip code">':'')+'<h1>'+tripID+'</h1><p class="sub">Use this code under My trips to open this local preview. Cross-device joining is simulated.</p>'+B('copy',I('Copy',17)+'Copy code','primary')+'</div>');break
case 'copy':copy(tripID);break
case 'place':{let [n,ic,loc]=places[i];sheet(n,'<div class="stack"><div class="row"><span class="sq">'+I(ic)+'</span>'+loc+' · Sample location</div>'+B('addstop:'+i,'Add to itinerary','primary')+B('propose:'+i,'Suggest for a vote','btn')+'</div>');break}
case 'propose':s.votes.push([places[i][0]+' in '+places[i][2],0,false]);save();go(2,2);break
case 'addstop':addStop(undefined,places[i]);break
case 'stop':addStop(i);break
case 'pack':pack(i);break
case 'check':s.pack[i][3]=!s.pack[i][3];redraw();break
case 'remove':s[arg].splice(+extra,1);finish('Removed');break
case 'vote':s.votes[i][1]+=s.votes[i][2]?-1:1;s.votes[i][2]=!s.votes[i][2];redraw();break
case 'suggest':form('Suggest a place',field('Destination or restaurant','place'),'Start vote',f=>{s.votes.push([f.place,0,false]);finish('Added to voting')});break
case 'count':form('Departure time',field('Local date and time','time','','datetime-local'),'Set countdown',f=>{s.depart=+new Date(f.time);finish('Departure saved')});break
case 'calc':form('Fuel & tolls',num('Distance (km)','dist',s.dist,.1)+num('Fuel efficiency (km/L)','eff',s.eff,.1)+num('Fuel price (₱/L)','price',s.price)+num('Tolls (₱)','toll',s.toll)+'<small>Sample rates. Enter your own costs for an estimate.</small>','Calculate',f=>{for(let k in f)s[k]=+f[k];finish('Estimated cost '+cash(estimate()))});break
case 'download':download();break
case 'upload':upload();break
case 'photo':sheet(esc(photos()[i][0]),photo(photos()[i]).replace('<img','<img style="width:100%"')+((i<s.photos.length)?removeBtn('photos',i):''));break
case 'recap':sheet('Trip recap','<div class="stack">'+scene(2)+'<p style="white-space:pre-line">'+esc(recap())+'</p>'+B('copyrecap',I('Copy',17)+'Copy recap to share','primary')+'</div>');break
case 'copyrecap':copy(recap());break
case 'bill':bill(i);break
case 'pay':sheet('Settle up','<div class="stack"><small>Choose a wallet to preview the payment screen. No money will move.</small><div>'+item('qr:0','Wallet','GCash')+item('qr:1','WalletCards','Maya',undefined,undefined,'green')+'</div></div>');break
case 'qr':sheet(i?'Maya':'GCash','<div class="stack center"><img style="width:220px;justify-self:center" src="'+(i?'maya':'gcash')+'.svg" alt="Preview QR"><h3>Demo QR only</h3><small>This code contains sample text and cannot accept payments.</small>'+B('pay','Change wallet','btn')+'</div>');break
case 'alerts':showAlerts();break
case 'signal':if(i===6)sheet('Emergency stop','<div class="stack"><p>Post an emergency stop alert in the demo chat?</p>'+B('stopalert','Post demo alert','primary dangerBtn')+'</div>');else signal(alerts[i][2]);break
case 'stopalert':signal(alerts[6][2]);break
case 'voice':sheet('Hands-free mode','<div class="stack"><p>Preview a voice command by selecting a phrase. The microphone stays off.</p>'+B('hands',s.voice?'Disable preview':'Enable preview','btn')+(s.voice?B('signal:0','“Request a fuel stop”','chip')+B('signal:5','“Ready to go”','chip'):'')+'</div>');break
case 'hands':s.voice=!s.voice;redraw();act('voice');break
case 'ai':assistant();break
case 'ask':ask(['Who’s behind?','Fuel needed?','Trip spending?','Next stop?','Food ideas?'][i]);break
case 'safety':safety();break
case 'sos':sheet('SOS preview','<div class="stack"><p>Sample location near Sison, Pangasinan. Add a simulated SOS to the local chat?</p><small>No emergency services or contacts will be notified.</small>'+B('sosconfirm','Post demo SOS','primary dangerBtn')+B('close','Cancel','btn')+'</div>');break
case 'sosconfirm':signal('Demo SOS · Help requested near Sison, Pangasinan');break
case 'contacts':sheet('Emergency contacts',s.contacts.map(([n,p],j)=>item('contact:'+j,'Phone',esc(n),esc(p))).join('')+B('contact','Add contact','btn wide'));break
case 'contact':form('Contact',field('Name','n',s.contacts[i]?.[0])+field('Phone','p',s.contacts[i]?.[1],'tel')+'<small>Use test details for this local preview.</small>','Save contact',f=>{s.contacts[i??s.contacts.length]=[f.n,f.p];finish('Contact saved')},removeBtn('contacts',i));break
case 'nearby':sheet('Nearby help','<small>Fictional locations for this preview only.</small>'+item('place:6','Hospital','Rosario · Hospital','Sample listing')+item('place:5','Wrench','Sison · Repair shop','Sample listing'));break
}}
document.addEventListener('click',e=>{let b=e.target.closest('[data-do]');if(b)act(b.dataset.do);if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet()}})
document.addEventListener('submit',e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));if(Object.values(f).some(v=>typeof v==='string'&&!v.trim()))return toast('Enter a value first');if(e.target.id==='editor')formHandler(f);if(e.target.id==='chatForm'){s.chats.push(['You',f.msg]);redraw();$('.chat').scrollTop=$('.chat').scrollHeight}if(e.target.id==='aiForm')ask(f.msg)})
function beginTalk(b){if(talkAt)return;talkAt=Date.now();b.classList.add('active');b.innerHTML=I('AudioLines')+'Demo · release'}
function endTalk(cancel){if(!talkAt)return;let d=(Date.now()-talkAt)/1000;talkAt=0;let b=$('.talk');if(b){b.classList.remove('active');b.innerHTML=I('Mic')+'Hold to talk'}if(cancel)return;if(d<.35)return toast('Hold to simulate a radio message');signal('Radio demo · '+Math.ceil(d)+'s · No audio recorded')}
document.addEventListener('pointerdown',e=>{let b=e.target.closest('.talk');if(b){b.setPointerCapture(e.pointerId);beginTalk(b)}})
document.addEventListener('pointerup',()=>endTalk(false));document.addEventListener('pointercancel',()=>endTalk(true))
window.addEventListener('blur',()=>endTalk(true))
document.addEventListener('keydown',e=>{if(e.target.closest('.talk')&&[' ','Enter'].includes(e.key)){e.preventDefault();beginTalk(e.target)}})
document.addEventListener('keyup',e=>{if([' ','Enter'].includes(e.key))endTalk(false)})
setInterval(()=>{if(demo()&&s.network&&s.watch&&s.threshold<=1.2&&!modal.open){s.watch=false;activity('Carlo is 1.2 km behind.');$('.bell').classList.remove('seen');toast('Carlo is 1.2 km behind.')}},4000)
render()
window.addEventListener('storage',e=>{
 if(e.key!=='tararelay-ui-v2'||!e.newValue)return
 const update=JSON.parse(e.newValue)
 if(!update.trips?.[update.tripID])return
 trips=update.trips;tripID=update.tripID;s=trips[tripID]
 if(modal.open||talkAt||document.activeElement?.tagName==='INPUT')return
 const y=$('main').scrollTop;render();$('main').scrollTop=y
})
