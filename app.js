'use strict';
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),mon=n=>Number(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' $',norm=s=>s.trim().toLowerCase().replace(/[أإآ]/g,'ا').replace(/\s+/g,' '),today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
function check(cond,m='بيانات غير صالحة'){if(!cond)throw Error(m)}
function day(d){check(typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().startsWith(d),'تحقق من التاريخ')}
function num(n,min=1,max=9e14){check(Number.isSafeInteger(n)&&n>=min&&n<=max,'تحقق من المبلغ أو الكمية')}
function nameOK(s,opt=false){check(typeof s==='string'&&(opt||s.trim())&&s.length<=180,'تحقق من الاسم أو الملاحظة')}
function availableOld(i,d,end,hires){
 let a=[d,...i.lots.map(l=>l.d),...hires.filter(x=>x.id===i.id).map(x=>x.d)].filter(t=>t>=d&&t<=end);
 return Math.min(...a.map(t=>sum(i.lots.filter(l=>l.d<=t),l=>l.q)-sum(hires.filter(x=>x.id===i.id&&x.d<=t&&x.end>=t),x=>x.q)))
}
const rate=e=>e?.cur==='SYP'?e.rate:1,usd=(n,e)=>n/rate(e);
function validateFX(e){
 check(e.cur===undefined||['USD','SYP'].includes(e.cur));
 if(e.cur!=='SYP')check(e.rate===undefined);if(e.cur==='SYP')check(typeof e.rate==='number'&&e.rate>=0.01&&e.rate<=1e7&&Math.round(e.rate*100)/100===e.rate,'أدخل سعر صرف صحيحاً مقابل دولار واحد')
}

function inUse(i,hires,d=today()){
 const list=hires.filter(x=>x.id===i.id&&!x.returned&&(!x.end||x.end>=d));
 let open=sum(list.filter(x=>!x.end),x=>x.q),scheduled=list.filter(x=>x.end);
 return open+Math.max(0,...scheduled.map(h=>sum(scheduled.filter(x=>x.d<=h.d&&x.end>=h.d),x=>x.q)))
}
function free(i,hires,d=today()){return i.blocked?0:i.q-inUse(i,hires,d)}
function lines(cart,items,d,fx){
 let usage=new Map();
 return cart.map(l=>{
 num(l.p);num(l.q,1,99999);let cost=Math.floor(l.p/2),name='باقة ورد';
 if(l.id!==0){
 let i=items.find(x=>x.id===l.id&&x.k==='stock');check(i,'الصنف غير موجود');
 check(i.last<=d,'تاريخ البيع يسبق آخر حركة لهذا الصنف');
 let a=usage.get(l.id)||0;check(a+l.q<=i.q,'الكمية تتجاوز المخزون المتاح');
 const share=n=>i.precise?i.value*(n/i.q):Math.round(i.value*n/i.q);
 cost=(share(a+l.q)-share(a))*rate(fx);usage.set(l.id,a+l.q);name=i.name
 }else check(l.q===1);
 return {...l,cost,name,total:l.p*l.q}
 })
}
function replay(log){
 let items=[],partners=[],hires=[],sales=[],expenses=[],moves=[],debts=[];
 for(let [index,e] of log.entries()){
 let {k,d,id,q,p,name,note}=e;validateFX(e);check(e.returned===undefined);if(id!==undefined)num(id);if(q!==undefined)num(q);if(p!==undefined)num(p,0);
 if(e.credit!==undefined){check(typeof e.credit==='boolean');if(e.credit)check(['sale','stock','asset','rent'].includes(k))}
 const debt=(total,title,person)=>{
 num(total,0);if(!e.credit)return;
 nameOK(person);num(e.paid,0,total);check(e.paid<total,'الدفعة تساوي الإجمالي أو تتجاوزه. اختر نقداً للسداد الكامل');
 if(e.due!==undefined)nameOK(e.due,true);if(e.due){day(e.due);check(e.due>=d,'الاستحقاق يسبق تاريخ العملية')}
 debts.push({ref:index+1,out:k==='stock'||k==='asset',title,person,phone:e.phone,d,cur:e.cur,rate:e.rate,due:e.due,total,paid:e.paid,left:total-e.paid,payments:e.paid?[{p:e.paid,d,note:'دفعة أولى'}]:[]})
 };
 for(let field of ['customer','phone','note','supplier'])if(e[field]!==undefined)nameOK(e[field],true);day(d);check(d<=today(),'لا يمكن تسجيل حركة مستقبلية سوى الحجز');let i=items.find(x=>x.id===id),a=partners.find(x=>x.id===id);
 if(k==='stock'||k==='asset'){
 nameOK(name);num(q,1,99999);num(p,0);num(e.price,0);num(id);
 if(!i){check(id===items.length+1&&!items.some(x=>x.k===k&&norm(x.name)===norm(name)),'صنف مكرر');items.push(i={id,k,name,value:0,q:0,lots:[]})}
 check(i.name===name&&i.k===k);check(!i.last||d>=i.last,'التاريخ يسبق آخر حركة للصنف');
 debt(q*p,'توريد '+name,e.supplier);i.value+=usd(q*p,e);if(e.cur==='SYP')i.precise=true;
 if(k==='asset'&&e.blocked!==undefined){check(typeof e.blocked==='boolean');i.blocked=e.blocked}
 i.q+=q;check(i.value<=9e14);num(i.q,1,9000000);i.last=d;i.price=e.price;i.lots.push(e)
 }else if(k==='sale'){
 check(Array.isArray(e.cart)&&e.cart.length,'الفاتورة فارغة');let ls=lines(e.cart,items,d,e);
 ls.forEach(l=>{if(l.id){let it=items.find(x=>x.id===l.id);it.q-=l.q;it.value=it.q?Math.max(0,it.value-usd(l.cost,e)):0;it.last=d}});
 let total=sum(ls,l=>l.total);num(total,1,9e14);debt(total,'فاتورة #'+(sales.length+1),e.customer);sales.push({cur:e.cur,rate:e.rate,customer:e.customer,credit:e.credit,ref:index+1,note:e.note,d,no:sales.length+1,ls,total,profit:total-sum(ls,l=>l.cost)})
 }else if(k==='rent'){
 check(i?.k==='asset','اختر خدمة من المدخلات');num(p);num(q,1,99999);nameOK(note,true);
 if(e.end!==undefined){day(e.start);day(e.end);check(e.end>=e.start);check(availableOld(i,e.start,e.end,hires)>=q,'حجز سابق متعارض')}
 else{check(d>=i.last,'تاريخ التأجير يسبق آخر حركة للأصل');check(free(i,hires,d)>=q,'الأصل غير متوفر بهذه الكمية');i.last=d}
 debt(q*p,'إيجار '+i.name,e.customer);
 hires.push({...e,d:e.end?e.start:d,booked:d,name:i.name,ref:index+1})
 }else if(k==='return'){
 let h=hires.find(x=>x.ref===e.ref);check(h&&!h.returned&&h.d<=d,'تحقق من تاريخ الاستلام');h.returned=d;let asset=items[h.id-1];asset.last=[asset.last,d].sort().at(-1)
 }else if(k==='status'){
 check(i?.k==='asset'&&typeof e.blocked==='boolean'&&d>=i.last);i.blocked=e.blocked;i.last=d
 }else if(k==='payment'){
 let debt=debts.find(x=>x.ref===e.ref);check(debt&&d>=debt.d,'تحقق من تاريخ الدفعة');num(p);check(p<=debt.left,'الدفعة أكبر من المبلغ المتبقي');check(e.cur===debt.cur&&rate(e)===rate(debt),'عملة الدفعة غير مطابقة');nameOK(note,true);
 debt.left-=p;debt.paid+=p;debt.payments.push({p,d,note})
 }else if(k==='expense'){nameOK(name);num(p);expenses.push(e)}
 else if(k==='capital'||k==='draw'){
 num(id);num(p,k==='draw'?1:0);nameOK(note,true);
 if(!a){nameOK(name);check(k==='capital'&&id===partners.length+1&&!partners.some(x=>norm(x.name)===norm(name)),'تحقق من اسم الشريك');partners.push(a={id,name,capital:0,draw:0,d})}
 check(d>=a.d,'التاريخ يسبق فتح حساب الشريك');if(k==='capital')a.capital+=usd(p,e);else a.draw+=usd(p,e);moves.push({...e,name:a.name})
 }else throw Error('نوع حركة غير معروف')
 }
 return {items,partners,hires,sales,expenses,moves,debts}
}
const csvHead='Ward_v1,Date,Type,ID,Quantity,AmountCents,Details';
function legacyCSV(log){return [csvHead,...log.map((e,i)=>[i+1,e.d,e.k,e.id||'',e.q||'',e.p??'','"'+JSON.stringify(e).replaceAll('"','""')+'"'].join(',')),'END,'+log.length+',,,,,'].join('\r\n')}
const header3='Ward_v3,Date,Type,ID,Quantity,Amount,Currency,SYP_per_USD,Payment,Details';
function csv(log){
 let rows=log.map((e,i)=>{
 let total=e.k==='sale'?sum(e.cart,l=>l.q*l.p):e.p===undefined?null:e.p*(e.q||1);
 return [i+1,e.d,e.k,e.id||e.ref||'',e.q||'',total===null?'':(total/100).toFixed(2),total===null?'':e.cur||'USD',e.rate||'',e.credit?'دين':e.k==='payment'?'سداد':['sale','stock','asset','rent'].includes(e.k)?'نقداً':'','"'+JSON.stringify(e).replaceAll('"','""')+'"'].join(',')
 });
 return [header3,...rows,'END,'+log.length+','.repeat(8)].join('\r\n')
}
function parse(s){
 let raw=s.replace(/^\uFEFF/,'').trim().replaceAll('\r\n','\n'),arr=raw.split('\n'),h=arr.shift(),end=arr.pop();
 check((h===csvHead||h===header3)&&end==='END,'+arr.length+','.repeat(h===csvHead?5:8),'ملف ورد ناقص أو غير متوافق');
 let log=arr.map(r=>JSON.parse(r.slice(r.indexOf('"')+1,-1).replaceAll('""','"')));replay(log);
 check((h===csvHead?legacyCSV:csv)(log).replaceAll('\r','')===raw,'الملف معدّل أو تالف');return log
}
const $=s=>document.querySelector(s),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),money=(n,e)=>'<bdi>'+(e?.cur==='SYP'?(n/100).toLocaleString('en-US',{maximumFractionDigits:2})+' ل.س':mon(n))+'</bdi>',fmt=d=>d.split('-').reverse().join('/'),paths=[
'M3 4h2l3 12h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0M20 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
'M3 19h18M2 16h20M4 16a8 8 0 0 1 16 0M12 8V5m-2 0h4',
'M2 7l10-5 10 5v11l-10 5-10-5ZM2 7l10 5 10-5M12 12v11M7 5l10 5v4',
'M20 8V5H5a2 2 0 0 0 0 4h16v12H5q-2 0-2-2V7M21 13h-5v4h5',
'M4 20v-6m7 6V4m7 16V9',
'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7m1 4q4 1 4 6',
'M10 2h4l1 3 3 1 3 0 2 4-3 2 1 3 1 2-3 3-3-1-2 3h-4l-2-3-3 1-3-3 2-3v-3l-2-2 2-4 4 1zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
'M12 4v16M4 12h16','M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6','M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2ZM9 9h6m-6 5h4',
'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2','M4 5h16v16H4ZM4 10h16M8 3v4m8-4v4',
'M5 12l5 5L20 7','M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6','M5 5l14 14M5 19 19 5','M4 12h16','M3 7h18M6 7l1 14h10l1-14M9 7V3h6v4M10 11v6m4-6v6','M12 21V10m0 6Q1 16 3 12q6-1 9 4m0 3q1-6 9-6-1 7-9 6M6 3q4 0 6 3 3-3 6-3 0 8-6 8T6 3','M12 16V3M7 8l5-5 5 5M4 15v6h16v-6'];
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[n]+'"/></svg>',tabs=['المبيعات','الخدمات','المدخلات','المصاريف','الإحصائيات','الشركاء','الإعدادات','الديون'],btn=(label,act,ic,cl='')=>'<button type="button" class="'+cl+'" onclick="'+act+'">'+(ic==null?'':icon(ic))+label+'</button>',heading=(n,t)=>'<h2>'+icon(n)+t+'</h2>',field=(t,html)=>'<label><span>'+t+'</span>'+html+'</label>',inp=(id,t,ph='',val='')=>field(t,'<input autocomplete="off" maxlength="180" id="'+id+'" placeholder="'+ph+'" value="'+esc(val)+'">'),price=(id,t,v='')=>field(t,'<div class="box"><input id="'+id+'" inputmode="decimal" placeholder="0.00" value="'+v+'"><b>$</b></div>'),qty=()=>field('الكمية','<div class="box step">'+btn('','step(1)',7)+'<input aria-label="الكمية" id="q" inputmode="numeric" value="1">'+btn('','step(-1)',15)+'</div>'),date=(id='date',t='التاريخ',d=today(),future=false)=>field(t,'<input type="date" id="'+id+'" value="'+d+'" '+(future?'':'max="'+today()+'"')+'>'),pair=(a,b)=>'<div class="pair">'+a+b+'</div>',val=id=>$('#'+id).value.trim(),empty=t=>'<p class="empty">'+t+'</p>';
let log=[],db,state=replay([]),page=0,cart=[],selected=null,kind='stock',busy=false,rev='',timer,installPrompt;
function notify(t){let m=$('#msg');m.textContent=t;m.hidden=false;clearTimeout(timer);timer=setTimeout(()=>m.hidden=true,3800)}
function digits(s){return s.replace(/[٠-٩۰-۹]/g,c=>c.charCodeAt(0)&15).replace(/[٫,]/g,'.')}
function amount(id,optional=false){let s=digits(val(id));if(!s&&optional)return 0;check(/^(\d+|\d*\.\d{1,2})$/.test(s),'أدخل مبلغاً صحيحاً بمنزلتين عشريتين كحد أقصى');let n=Math.round(+s*100);num(n,optional?0:1);return n}
function fxUI(){
 let last=[...log].reverse().find(x=>x.cur==='SYP'&&x.k!=='payment');
 return '<div class="fx"><div class="switch">'+btn('دولار $',"currencyChange('USD')",null,'active')+btn('ليرة سورية',"currencyChange('SYP')")+'</div><label id="fxRate" hidden><span>ليرة لكل 1 دولار</span><input id="rate" inputmode="decimal" placeholder="سعر الصرف" value="'+(last?.rate||'')+'" onchange="refreshPrice()"></label></div>'
}
function fx(){
 let cur=$('#fxRate')?.hidden===false?'SYP':'USD';
 if(cur==='USD')return {cur};
 let raw=digits(val('rate'));check(/^\d+(\.\d{1,2})?$/.test(raw),'أدخل سعر الصرف بالليرة مقابل دولار واحد');let e={cur,rate:Number(raw)};validateFX(e);return e
}
function currencyChange(cur){
 if(cart.length)return notify('احذف بنود الفاتورة قبل تغيير العملة');
 if((cur==='USD')===$('#fxRate').hidden)return;
 $('#fxRate').hidden=cur==='USD';
 document.querySelectorAll('.fx button').forEach((b,j)=>b.classList.toggle('active',j===Number(cur==='SYP')));
 document.querySelectorAll('main .box b').forEach(b=>{b.textContent=cur==='USD'?'$':'ل.س';b.parentNode.querySelector('input').value=''});
 if(page===0)invoice();if(selected&&(cur==='USD'||val('rate')))refreshPrice()
 if(cur==='SYP')$('#rate').focus()
}
function refreshPrice(){
 if(!selected)return;
 let e=fx(),l=selected.lots.at(-1),show=n=>(l.cur===e.cur&&e.cur==='SYP'?n:usd(n,l)*rate(e))/100;
 $('#price').value=l.price?show(l.price).toFixed(2):'';
 if(page===2)$('#cost').value=show(l.p).toFixed(2)
}
function terms(purchase=false,rental=false){
 return '<div class="terms"><div class="switch">'+btn('نقداً','payMode(false)',null,'active')+btn('بالدَّين','payMode(true)')+'</div><div id="creditFields" hidden>'+
 (rental?'':pair(purchase?'':inp('customer','اسم العميل'),inp('phone','الهاتف (اختياري)')).replace('<div class="pair"></div>',''))+
 pair(price('paid','دفعة أولى (اختياري)'),date('due','الاستحقاق (اختياري)','',true))+'<small>يُسدّد المتبقي بعملة الفاتورة من صفحة الديون.</small></div></div>'
}
function payMode(credit){
 $('#creditFields').hidden=!credit;document.querySelectorAll('.terms button').forEach((b,j)=>b.classList.toggle('active',j===Number(credit)))
}
function termsData(purchase=false){
 if($('#creditFields').hidden)return {credit:false};
 check(val(purchase?'supplier':'customer'),purchase?'أدخل اسم المورّد':'أدخل اسم العميل');
 return {credit:true,paid:amount('paid',true),due:val('due'),phone:val('phone'),...(purchase?{}:{customer:val('customer')})}
}
function termsText(e,total){
 return (e.cur==='SYP'?'<small>سعر الصرف '+e.rate+' ل.س للدولار</small>':'')+(e.credit?'<p>بالدَّين · '+esc(e.customer||e.supplier)+'<br>الدفعة الأولى '+money(e.paid,e)+' · المتبقي '+money(total-e.paid,e)+'</p>':'<small>نقداً</small>')
}
function quantity(){check(/^\d+$/.test(digits(val('q'))),'أدخل كمية صحيحة');let q=+digits(val('q'));num(q,1,99999);return q}
function step(n){$('#q').value=Math.max(1,Math.min(99999,(parseInt(digits(val('q')))||0)+n));$('#q').dispatchEvent(new Event('input'))}
function modal(title,body){let d=$('dialog');d.innerHTML='<div class="row"><h2>'+esc(title)+'</h2>'+btn('','closeBox()',14,'small')+'</div>'+body;d.showModal()}
function closeBox(){$('dialog').close()}
function ask(t,html,action){modal(t,html+pair('<button class="primary" id="yes">تأكيد</button>',btn('إلغاء','closeBox()')));$('#yes').onclick=()=>{closeBox();action()}}
function save(e){commit([...log,e])}
function commit(next){
 if(busy)return;navigator.storage?.persist?.().catch(()=>{});let result=replay(next);busy=true;let tx=db.transaction('data','readwrite'),os=tx.objectStore('data'),read=os.get(1),newRev=crypto.randomUUID?.()||Date.now()+'-'+Math.random(),conflict=false;
 read.onsuccess=()=>{if((read.result?.rev||'')!==rev){conflict=true;tx.abort();return}os.put({log:next,rev:newRev},1)};
 tx.onabort=()=>{busy=false;notify(conflict?'تغيّرت البيانات في نافذة أخرى، حدّث الصفحة':'فشل الحفظ، تحقق من مساحة التخزين')};
 tx.oncomplete=()=>{busy=false;log=next;rev=newRev;state=result;cart=[];render();notify('تم الحفظ بنجاح')};
}
function nav(n){if(page===n)return;if(cart.length)return ask('مغادرة الفاتورة؟','سيتم تفريغ الفاتورة غير المحفوظة.',()=>{cart=[];nav(n)});page=n;render();scrollTo(0,0)}
function pick(k,title){
 return '<div class="picker">'+field(title,'<div class="box">'+icon(8)+'<input id="search" autocomplete="off" placeholder="ابحث بالاسم أو رقم الصنف" onfocus="suggest()" oninput="resetSearch()"></div>')+'<div id="options" hidden></div><small id="stockInfo"></small></div>'
}
function resetSearch(){
 if(selected){$('#price').value='';if(page===2)$('#cost').value=''}
 if(page===1)$('#avail').textContent='';if($('#assetState'))$('#assetState').value='yes';
 selected=null;suggest()
}
function suggest(){
 let k=page===0?'stock':page===1?'asset':kind,s=norm(digits(val('search'))),list=state.items.filter(i=>i.k===k&&(norm(i.name).includes(s)||String(i.id).includes(s.replace('#',''))));
 $('#options').innerHTML=list.map(i=>btn(esc(i.name)+' #'+i.id+' · '+(page===1?free(i,state.hires):i.q)+' قطعة','choose('+i.id+')')).join('')||(page===2?'<small>اكتب الاسم لتسجيل صنف جديد</small>':btn('إضافة من المدخلات','goInput()',7));$('#options').hidden=false;$('#stockInfo').textContent=''
}
function goInput(){let k=page===1?'asset':'stock';kind=k;nav(2)}
function choose(id){
 let i=selected=state.items.find(x=>x.id===id);$('#options').hidden=true;$('#search').value=i.name;$('#stockInfo').textContent='#'+id+' · '+i.q+' قطعة · متوسط التكلفة '+mon(i.q?i.value/i.q:0);
 if(page===1)availability();if($('#assetState'))$('#assetState').value=i.blocked?'no':'yes';refreshPrice()
}
function badge(t){
 let cls=['متوفرة','مسدّد','مساهمة','متاح','جارٍ','بضاعة'].includes(t)?'green':['متأخر','غير متوفرة','مصروف','نفد','منخفض','قادم'].includes(t)?'amber':'pink';
 return '<span class="tag '+cls+'">'+esc(t)+'</span>'
}
function table(cols,rows,search='',extras=[]){
 if(!rows.length)return '<div class="records noRows"><div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead></table>'+empty('لا توجد سجلات بعد')+'</div></div>';
 const dateIndex=cols.indexOf('التاريخ'),typeIndex=cols.indexOf('النوع');
 const choices=typeIndex<0?[]:[...new Set(rows.map(r=>r[typeIndex]))];
 const filters=search?'<div class="tools"><div class="box">'+icon(8)+'<input type="search" aria-label="بحث" placeholder="'+search+'" oninput="filterRows(this)"></div>'+
 (choices.length>1?'<select aria-label="نوع الحركة" onchange="filterRows(this)"><option value="">كل الأنواع</option>'+choices.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select>':'')+
 (dateIndex>=0?'<input type="date" title="تصفية حسب التاريخ" aria-label="تصفية حسب التاريخ" onchange="filterRows(this)">':'')+
 btn('مسح الفلاتر','filterRows(this,0,true)',null,'clear')+'</div>':'';
 return '<div class="records">'+filters+'<div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr data-key="'+esc(extras[i])+'" data-day="'+(dateIndex<0?'':r[dateIndex].split('/').reverse().join('-'))+'" data-type="'+esc(r[typeIndex])+'" '+(search&&i>=10?'hidden':'')+'>'+r.map((v,j)=>'<td data-label="'+esc(cols[j])+'">'+(['النوع','الحركة','الحالة'].includes(cols[j])?badge(v):v===0?0:v||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 (search?'<div class="pager"><small>عرض 1 – '+Math.min(10,rows.length)+' من '+rows.length+'</small><div '+(rows.length<=10?'hidden':'')+'><button disabled onclick="filterRows(this,-1)">السابق</button><button onclick="filterRows(this,1)">التالي</button></div></div>':'')+'</div>'
}
function filterRows(el,delta=0,reset=false){
 const root=el.closest('.records'),get=s=>root.querySelector(s);
 if(reset)root.querySelectorAll('input,select').forEach(x=>x.value='');
 let key=norm(digits(get('input[type=search]').value)),d=get('input[type=date]')?.value,k=get('select')?.value;
 let rows=[...root.querySelectorAll('tbody tr')],matched=rows.filter(r=>(!k||r.dataset.type===k)&&(!d||r.dataset.day===d)&&norm(digits([...r.cells].map(c=>c.textContent).join(' ')+' '+r.dataset.key)).includes(key));
 let n=matched.length,start=delta?Math.max(0,Math.min(Math.max(0,n-1),Number(root.dataset.offset||0)+delta*10)):0;
 root.dataset.offset=start;rows.forEach(r=>r.hidden=true);matched.slice(start,start+10).forEach(r=>r.hidden=false);
 get('.pager small').textContent=n?'عرض '+(start+1)+' – '+Math.min(n,start+10)+' من '+n:'لا توجد نتائج مطابقة';
 get('.pager div').hidden=n<=10;get('.pager button').disabled=!start;get('.pager button:last-child').disabled=start+10>=n;get('.scroll').scrollTop=0
}
function historyList(a,filter=false){return table(['رقم الفاتورة','التاريخ','الدفع','الإجمالي','الربح',''],a.map(x=>['#'+x.no,fmt(x.d),x.credit?'دين':'نقداً',money(x.total,x),money(x.profit,x),btn('التفاصيل','details('+x.no+')')]),filter?'البحث برقم الفاتورة أو المنتج أو الملاحظة':'',a.map(x=>x.ls.map(l=>l.name).join(' ')+' '+(x.note||'')+' '+(x.customer||'')))}
function details(n){let x=state.sales[n-1];modal('فاتورة #'+n+' • '+fmt(x.d),'<p>'+esc(x.note)+'</p>'+table(['البند','الكمية','السعر','التكلفة الكلية','الإجمالي'],x.ls.map(l=>[esc(l.name),l.q,money(l.p,x),money(l.cost,x),money(l.total,x)]))+'<p>الإجمالي '+money(x.total,x)+' · الربح '+money(x.profit,x)+(x.credit?'<br>'+esc(x.customer)+' · المتبقي '+money(state.debts.find(b=>b.ref===x.ref).left,x):' · نقداً')+(x.rate?'<br>سعر الصرف '+x.rate:'')+'</p>')}
function historySales(){modal('سجل المبيعات',historyList([...state.sales].reverse(),true))}
function sales(){
 return '<div class="grid"><div class="stack"><section>'+heading(2,'إضافة منتج')+pick('stock','المنتج')+pair(price('price','سعر بيع القطعة'),qty())+btn('إضافة إلى الفاتورة','add(false)',7,'primary')+'</section><section class="bouquet"><div>'+heading(17,'باقة ورد')+price('rose','سعر الباقة الكامل')+btn('إضافة الباقة','add(true)',7,'outline')+'</div></section></div><section id="invoice"></section></div><section>'+heading(10,'آخر المبيعات')+historyList(state.sales.slice(-5).reverse())+'</section>'
}
function add(rose){
 let i=selected;if(!rose&&!i){$('#search').focus();suggest();notify('اختر المنتج من القائمة أولاً');return}
 let currency=fx();let next=[...cart,{id:rose?0:i.id,p:amount(rose?'rose':'price'),q:rose?1:quantity()}];lines(next,state.items,val('date'),currency);cart=next;invoice();
 if(rose)$('#rose').value='';else{selected=null;$('#search').value=$('#stockInfo').textContent=$('#price').value='';$('#q').value=1}
 if(innerWidth<740)notify('تمت الإضافة • '+sum(cart,x=>x.q)+' في الفاتورة')
}
function removeLine(n){cart.splice(n,1);invoice()}
function invoice(){
 let draft=$('#saleNote')?.value||'', credit=$('#creditFields')?.hidden===false;
 let previous=['customer','phone','paid','due'].map(id=>[id,$('#'+id)?.value||'']);
 let currency=cart.length?fx():{cur:$('#fxRate').hidden?'USD':'SYP'};
 $('#rate').disabled=!!cart.length;document.querySelectorAll('.fx button').forEach(b=>b.disabled=!!cart.length);
 let ls=lines(cart,state.items,today(),currency),total=sum(ls,l=>l.total),gain=total-sum(ls,l=>l.cost);
 $('#invoice').innerHTML='<div class="row">'+heading(9,'الفاتورة الحالية')+'<em>'+sum(ls,l=>l.q)+' قطعة</em></div><div class="lines">'+(ls.length?ls.map((l,n)=>'<div class="row line"><div><b>'+esc(l.name)+'</b><small>'+l.q+' × '+money(l.p,currency)+'</small></div>'+money(l.total,currency)+btn('','removeLine('+n+')',16,'small')+'</div>').join(''):'<div class="blank"><div class="paper">'+icon(9)+'</div><b>الفاتورة فارغة</b><small>أضف منتجاً أو باقة ورد لبدء البيع</small></div>')+'</div>'+terms()+inp('saleNote','ملاحظة الفاتورة (اختياري)','اسم العميل أو تفاصيل الطلب',draft)+'<div class="totals"><div class="row">الربح المتوقع <strong class="'+(gain<0?'loss':'gain')+'">'+money(gain,currency)+'</strong></div><div class="row total">الإجمالي '+money(total,currency)+'</div></div><button class="primary" onclick="checkout()" '+(!cart.length?'disabled':'')+'>'+icon(12)+'إتمام البيع</button>'
 payMode(credit);for(let [id,v] of previous)$('#'+id).value=v;
 $('#paid').closest('.box').querySelector('b').textContent=currency.cur==='USD'?'$':'ل.س'
}
function checkout(){let currency=fx();let e={k:'sale',...fx(),...termsData(),d:val('date'),cart,note:val('saleNote')};let x=replay([...log,e]).sales.at(-1);ask('تأكيد البيع',table(['الصنف','الكمية','المجموع'],x.ls.map(l=>[esc(l.name),l.q,money(l.total,currency)]))+'<p>'+fmt(x.d)+' · الإجمالي '+money(x.total,currency)+' · '+(x.profit<0?'خسارة ':'ربح ')+money(Math.abs(x.profit),currency)+'</p>'+termsText(e,x.total),()=>save(e))}

function inputs(){
 let asset=kind==='asset';
 return '<div class="grid"><section>'+heading(2,'إدخال بضاعة أو أصل')+pair(btn('بضاعة للبيع',"setKind('stock')",2,asset?'':'active'),btn('أصل للتأجير',"setKind('asset')",1,asset?'active':''))+pick(kind,'اسم '+(asset?'الخدمة':'المنتج')+' أو رقم صنف سابق')+pair(price('cost','تكلفة الوحدة'),qty())+inp('supplier','المورّد (مطلوب للدَّين)')+(asset?field('حالة الأصل','<select id="assetState"><option value="yes">متوفرة</option><option value="no">غير متوفرة</option></select>'):'')+price('price',asset?'أجرة مقترحة للوحدة (اختياري)':'سعر بيع مقترح (اختياري)')+terms(true)+date()+btn('حفظ المدخلات','receive()',12,'primary')+'</section><section>'+heading(2,'المخزون الحالي')+inp('filter','بحث في المخزون','الاسم أو الرقم')+'<div id="inventory"></div></section></div><section>'+heading(10,'سجل التوريد')+table(['التاريخ','الصنف','النوع','المورّد','العدد','تكلفة الوحدة','الإجمالي','الدفع','سعر الصرف'],log.filter(e=>['asset','stock'].includes(e.k)).reverse().map(e=>[fmt(e.d),esc(e.name),e.k==='asset'?'أصل':'بضاعة',esc(e.supplier),e.q,money(e.p,e),money(e.q*e.p,e),e.credit?'دين':'نقداً',e.rate||'—']),'بحث بالصنف أو المورّد')+'</section>'
}
function inventory(){
 let s=norm(digits(val('filter')));$('#inventory').innerHTML=table(['الصنف','العدد','متوسط التكلفة',''],state.items.filter(i=>i.k===kind&&(norm(i.name).includes(s)||String(i.id).includes(s))).map(i=>[esc(i.name)+' #'+i.id,i.q+(i.k==='stock'&&i.q<=3?' '+badge(i.q?'منخفض':'نفد'):''),money(i.q?i.value/i.q:0),btn('توريد','choose('+i.id+')',7)]))
}
function setKind(k){if(kind===k)return;let local=!$('#fxRate').hidden,r=val('rate');kind=k;render();if(local){$('#rate').value=r;currencyChange('SYP')}}
function receive(){
 let name=val('search');nameOK(name);let i=state.items.find(x=>x.k===kind&&norm(x.name)===norm(name)),e={k:kind,...fx(),...termsData(true),...(kind==='asset'?{blocked:val('assetState')==='no'}:{}),d:val('date'),id:i?.id||state.items.length+1,name:i?.name||name,supplier:val('supplier'),p:amount('cost',true),q:quantity(),price:amount('price',true)};
 check(val('cost')!=='','أدخل تكلفة الوحدة ولو كانت صفراً');let item=replay([...log,e]).items[e.id-1];
 ask(i?'تحديث المخزون':'تسجيل صنف جديد',esc(e.name)+' #'+e.id+' · '+e.q+' × '+money(e.p,e)+'<p>إجمالي التوريد '+money(e.p*e.q,e)+termsText(e,e.p*e.q)+'</p>الكمية بعد الإضافة '+item.q+' · متوسط التكلفة الجديد '+money(item.value/item.q),()=>save(e))
}
function services(){
 let assets=state.items.filter(i=>i.k==='asset'),rents=[...state.hires].reverse();
 return '<div class="grid"><section>'+heading(1,'تأجير خدمة')+pick('asset','الخدمة أو الأصل')+'<small id="avail"></small>'+pair(price('price','أجرة الوحدة'),qty())+pair(inp('customer','اسم العميل'),inp('phone','الهاتف (اختياري)'))+inp('note','ملاحظة (اختياري)','مكان الحفل أو وقت التسليم')+date('date','تاريخ التأجير')+terms(false,true)+btn('تسجيل الإيجار','rent()',12,'primary')+'</section><section>'+heading(2,'توافر الأصول')+
 table(['الأصل','المتاح','الحالة',''],assets.map(i=>{
 let q=free(i,state.hires);
 return [esc(i.name),q+' من '+i.q,q?'متوفرة':'غير متوفرة',i.blocked||q?btn(i.blocked?'إتاحة':'إيقاف','toggleAsset('+i.id+')'):'مؤجرة']
 }))+'<small>تعود القطع المؤجرة للمخزون عند تسجيل الإرجاع من السجل أدناه.</small></section></div><section>'+heading(10,'سجل التأجير')+table(['التاريخ','الخدمة','العميل','العدد','الأجرة','الدفع','ملاحظة','الإرجاع'],rents.map(x=>[fmt(x.d),esc(x.name),esc(x.customer)+'<small dir="ltr">'+esc(x.phone)+'</small>',x.q,money(x.p*x.q,x),x.credit?'دين':'نقداً',esc(x.note),x.returned?fmt(x.returned):x.end&&x.end<today()?'منتهٍ':x.d>today()?'حجز سابق':btn('تسجيل الإرجاع','returnAsset('+x.ref+')')]),'بحث بالخدمة أو العميل أو الهاتف')+'</section>'
}
function toggleAsset(id){
 let i=state.items[id-1],blocked=!i.blocked;
 ask(blocked?'إيقاف تأجير الأصل':'إتاحة الأصل',esc(i.name),()=>save({k:'status',id,d:today(),blocked}))
}
function returnAsset(ref){
 let h=state.hires.find(x=>x.ref===ref);
 ask('تسجيل الإرجاع',esc(h.name)+' × '+h.q+' · '+fmt(today())+'<p>يبقى مبلغ الإيجار وأي دين مرتبط به كما هو.</p>',()=>save({k:'return',ref,d:today()}))
}
function availability(){if(selected)$('#avail').textContent='المتاح الآن '+free(selected,state.hires)+' قطعة'}
function rent(){
 let e={k:'rent',...fx(),...termsData(),customer:val('customer'),phone:val('phone'),d:val('date'),id:selected?.id,q:quantity(),p:amount('price'),note:val('note')};replay([...log,e]);
 ask('تأكيد الإيجار',esc(selected.name)+' · '+fmt(e.d)+'<p>إجمالي الأجرة '+money(e.q*e.p,e)+'</p>'+termsText(e,e.q*e.p),()=>save(e))
}
function debtStatus(b){return !b.left?'مسدّد':b.due&&b.due<today()?'متأخر':b.paid?'جزئي':'مفتوح'}
function debtTotals(list){
 let parts=['USD','SYP'].map(cur=>({cur,n:sum(list.filter(b=>(b.cur||'USD')===cur),b=>b.left)})).filter(x=>x.n);
 return parts.length?parts.map(x=>money(x.n,x)).join(' · '):money(0)
}
function debtsPage(){
 const list=state.debts;
 return '<div class="pair debtCards"><article>لنا عند العملاء<strong>'+debtTotals(list.filter(x=>!x.out))+'</strong></article><article>علينا للمورّدين<strong>'+debtTotals(list.filter(x=>x.out))+'</strong></article></div><section>'+heading(9,'دفتر الديون')+
 '<div class="debtFilters">'+field('عرض','<select id="debtView" onchange="showDebts()"><option value="open">غير المسدّدة</option><option value="late">المتأخرة</option><option value="done">المسدّدة</option><option value="all">كل الديون</option></select>')+field('الطرف','<select id="side" onchange="showDebts()"><option value="">الجميع</option><option value="in">العملاء</option><option value="out">المورّدون</option></select>')+inp('person','بحث','الاسم أو الهاتف أو رقم الفاتورة')+'</div><div id="debtList"></div></section>'
}
function showDebts(){
 let view=val('debtView'),side=val('side'),key=norm(digits(val('person')));
 let list=state.debts.filter(b=>(!side||b.out===(side==='out'))&&(view==='all'||(view==='late'?debtStatus(b)==='متأخر':view==='done'?!b.left:b.left>0))&&norm(digits([b.person,b.phone,b.title].join(' '))).includes(key)).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||b.ref-a.ref);
 $('#debtList').innerHTML=(key?'<div class="summaryLine">لنا '+debtTotals(list.filter(x=>!x.out))+' • علينا '+debtTotals(list.filter(x=>x.out))+'</div>':'')+table(['التاريخ','الاسم','البيان','الإجمالي','المدفوع','المتبقي','الاستحقاق','الحالة',''],list.map(b=>[fmt(b.d),esc(b.person)+'<small>'+ (b.out?'مورّد':'عميل')+'</small>',esc(b.title),money(b.total,b),money(b.paid,b),money(b.left,b),b.due?fmt(b.due):'—',debtStatus(b),btn(b.left?'سداد / كشف':'الكشف','debtDialog('+b.ref+')')]))
}
function debtDialog(ref){
 let b=state.debts.find(x=>x.ref===ref);
 modal(b.person+' · '+b.title,'<div>'+esc(b.phone)+' · '+fmt(b.d)+'<br>'+esc(log[ref-1].note)+'</div><div class="row">الإجمالي '+money(b.total,b)+'</div><div class="row">المتبقي '+money(b.left,b)+'</div>'+
 (b.left?pair(price('amountDue',b.out?'دفعة للمورّد':'دفعة من العميل'),date('paymentDate','تاريخ الدفعة'))+inp('payNote','ملاحظة (اختياري)')+pair(btn('تسجيل الدفعة','payDebt('+ref+')',12,'primary'),btn('ملء كامل المتبقي','fillDebt('+ref+')'))+'<small role="alert" id="paymentError"></small>':'')+
 heading(10,'سجل الدفعات')+table(['التاريخ','المبلغ','ملاحظة'],b.payments.map(x=>[fmt(x.d),money(x.p,b),esc(x.note)])));
 if(b.left){$('#paymentDate').min=b.d;$('#amountDue').closest('.box').querySelector('b').textContent=b.cur==='SYP'?'ل.س':'$'}
}
function fillDebt(ref){$('#amountDue').value=(state.debts.find(x=>x.ref===ref).left/100).toFixed(2)}
function payDebt(ref){
 try{
 let b=state.debts.find(x=>x.ref===ref),e={k:'payment',ref,d:val('paymentDate'),p:amount('amountDue'),cur:b.cur,rate:b.rate,note:val('payNote')};
 replay([...log,e]);ask('تأكيد الدفعة',esc(b.person)+' · '+money(e.p,b)+'<p>المتبقي بعد الدفعة '+money(b.left-e.p,b)+'</p>',()=>save(e))
 }catch(err){$('#paymentError').textContent=err.message}
}
function partnerSelect(newAccount){return field('الشريك','<select id="who"><option value="">'+(newAccount?'فتح حساب جديد':'اختر شريكاً')+'</option>'+state.partners.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join('')+'</select>')}
function expenses(){return '<div class="grid"><section>'+heading(3,'مصاريف المحل')+inp('type','نوع المصروف','مثال، نقل أو كهرباء')+price('cost','التكلفة')+inp('expenseNote','ملاحظة (اختياري)')+date()+btn('تسجيل المصروف','expense()',7,'primary')+'</section><section>'+heading(5,'مسحوبات الشركاء')+'<small class="hint">للتسجيل فقط، دون خصم من الرصيد أو رأس المال أو الأرباح.</small>'+(state.partners.length?partnerSelect(false)+price('draw','مبلغ السحب')+inp('note','ملاحظة (اختياري)')+date('withdraw')+btn('تسجيل السحب',"move('draw')",7,'primary'):empty('افتح حساب الشريك أولاً لتسجيل مسحوباته')+btn('إضافة شريك','nav(5)',7,'outline'))+'</section></div><section>'+heading(10,'سجل المصاريف والمسحوبات')+table(['التاريخ','البند','النوع','المبلغ','ملاحظة'],log.filter(x=>['expense','draw'].includes(x.k)).reverse().map(e=>[fmt(e.d),esc(e.k==='draw'?state.partners[e.id-1].name:e.name),e.k==='draw'?'سحب':'مصروف',money(e.p,e),esc(e.note)]),'اسم الشريك أو المصروف أو الملاحظة')+'</section>'}
function expense(){let e={k:'expense',...fx(),name:val('type'),note:val('expenseNote'),p:amount('cost'),d:val('date')};nameOK(e.name);ask('تأكيد المصروف',esc(e.name)+' · '+money(e.p,e)+' · '+fmt(e.d),()=>save(e))}
function partners(){return '<div class="grid"><section>'+heading(5,'مساهمة في رأس المال')+partnerSelect(true)+'<div id="new">'+inp('name','اسم الشريك')+'</div>'+price('capital','مبلغ المساهمة')+inp('note','ملاحظة (اختياري)')+date()+btn('حفظ المساهمة',"move('capital')",12,'primary')+'</section><section>'+heading(5,'حسابات الشركاء')+table(['الشريك','رصيد المساهمات','المسحوبات'],state.partners.map(a=>[btn(esc(a.name),'statement('+a.id+')'),money(a.capital),money(a.draw)]))+'<small>اضغط على اسم الشريك لكشف الحساب. الأرصدة المجمّعة بالدولار. المسحوبات للتوثيق فقط، ولا تغيّر الرصيد أو رأس المال أو الأرباح.</small></section></div><section>'+heading(10,'سجل الشركاء')+table(['التاريخ','الشريك','النوع','المبلغ','ملاحظة'],[...state.moves].reverse().map(e=>[fmt(e.d),esc(e.name),e.k==='draw'?'سحب':'مساهمة',money(e.p,e),esc(e.note)]),'اسم الشريك أو الملاحظة')+'</section>'}
function statement(id){modal(state.partners[id-1].name,table(['التاريخ','الحركة','المبلغ','ملاحظة'],state.moves.filter(e=>e.id===id).reverse().map(e=>[fmt(e.d),e.k==='capital'?'مساهمة':'سحب',money(e.p,e),esc(e.note)]),'بحث في كشف الحساب'))}
function move(k){let draw=k==='draw',id=+val('who'),a=state.partners[id-1];check(!draw||a,'اختر الشريك');let e={k,...fx(),d:val(draw?'withdraw':'date'),id:id||state.partners.length+1,name:a?.name||val('name'),p:amount(k,!draw&&!a),note:val('note')};check(val(k)!=='','أدخل المبلغ');let b=replay([...log,e]).partners[e.id-1];ask(draw?'تأكيد السحب':'تأكيد المساهمة',esc(b.name)+' · '+money(e.p,e)+' · '+fmt(e.d)+(draw?'<p>سيُسجّل السحب دون خصم.</p>':'')+'<p>رصيد المساهمات '+money(b.capital)+'</p>',()=>save(e))}
function stats(){
 return '<section class="periods"><div class="ranges">'+['اليوم','هذا الشهر','من البداية'].map((t,i)=>btn(t,'period('+i+')',null,i===1?'active':'')).join('')+'</div>'+pair(date('from','من تاريخ',today().slice(0,8)+'01',true),date('to','حتى تاريخ',today(),true))+'</section><div id="report"></div>'
}
function period(m){
 let now=today();
 $('#from').value=m===0?now:m===1?now.slice(0,8)+'01':[now,...log.map(x=>x.start||x.d)].sort()[0];
 $('#to').value=now;report(m)
}
function summary(data,f,t){
 let inside=x=>x.d>=f&&x.d<=t,s=data.sales.filter(inside),h=data.hires.filter(inside);
 let sales=sum(s,x=>usd(x.total,x)),cost=sum(s,x=>usd(x.total-x.profit,x)),rent=sum(h,x=>usd(x.q*x.p,x)),expenses=sum(data.expenses.filter(inside),x=>usd(x.p,x));
 return {sales,cost,rent,expenses,net:sales+rent-cost-expenses,count:s.length,bookings:h.length,rose:sum(s,x=>sum(x.ls.filter(l=>!l.id),l=>usd(l.total,x)))}
}
function report(mode=1){
 let f=val('from'),t=val('to'),out=$('#report');
 document.querySelectorAll('.ranges button').forEach((b,i)=>b.classList.toggle('active',i===mode));
 if(!f||!t||f>t){out.innerHTML=empty('تحقق من الفترة');return}
 let x=summary(state,f,t),row=(t,n)=>'<div class="row">'+t+money(n)+'</div>';
 out.innerHTML='<div class="simpleStats"><article>صافي الربح<strong class="'+(x.net<0?'loss':'')+'">'+money(x.net)+'</strong></article><section>'+row('المبيعات والإيجارات',x.sales+x.rent)+row('التكاليف والمصاريف',x.cost+x.expenses)+'<small>بالدولار حسب سعر كل عملية. يشمل البيع بالدَّين، ولا يُحتسب السداد كبيع جديد.</small><details><summary>عرض التفصيل</summary>'+row('المبيعات',x.sales)+row('الإيجارات',x.rent)+row('تكلفة المباع',x.cost)+row('مصاريف المحل',x.expenses)+'</details></section></div>'
}
function settings(){return '<div class="grid"><section>'+heading(13,'تصدير كافة البيانات')+'<p>البيانات محفوظة على هذا الجهاز فقط. احتفظ بنسخة دورية قبل مسح بيانات المتصفح أو تغيير الجهاز.</p>'+btn('تصدير CSV','download()',13,'primary')+'</section><section>'+heading(18,'استيراد البيانات')+'<p>اختر نسخة CSV أصلية من ورد. سنفحص السجلات قبل طلب تأكيد الاستبدال.</p><input hidden id="file" type="file" accept=".csv,text/csv" onchange="restore(this)">'+btn('اختيار ملف CSV',"document.getElementById('file').click()",18,'outline')+'</section></div>'}
function download(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv(log)],{type:'text/csv;charset=utf-8'}));a.download='Ward-'+today()+'-'+Date.now()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
async function restore(el){let file=el.files[0];if(!file)return;el.value='';try{let next=parse(await file.text());check(next.length||!log.length);ask('استبدال البيانات؟','سيتم استبدال '+log.length+' حركة حالية بـ '+next.length+' حركة. احفظ نسخة من بياناتك أولاً.',()=>{if(log.length)download();commit(next)})}catch{notify('تعذّر الاستيراد. اختر نسخة ورد كاملة وسليمة.')}}
function render(){
 selected=null;$('nav').innerHTML=[0,1,2,3,7,4,5,6].map(n=>btn(tabs[n],'nav('+n+')',n===7?9:n,page===n?'current':'')).join('');
 $('main').innerHTML='<div class="title"><h1>'+tabs[page]+'</h1>'+(page===0?'<div class="actions">'+date('date','')+btn('سجل المبيعات','historySales()',10)+'</div>':'')+'</div>'+[sales,services,inputs,expenses,stats,partners,settings,debtsPage][page]();
 if([0,1,2,3,5].includes(page))$('.title').insertAdjacentHTML('afterend',fxUI());
 if(!page)invoice();
 if(page===1)$('#phone').type='tel';
 if(page===7){$('#person').oninput=showDebts;showDebts()}
 if(page===2){$('#filter').oninput=inventory;inventory()}
 if(page===4){$('#from').onchange=$('#to').onchange=()=>report(-1);report()}
 if(page===5)$('#who').onchange=()=>$('#new').hidden=!!val('who')
}
document.addEventListener('click',e=>{if(!e.target.closest('.picker')&&$('#options'))$('#options').hidden=true});
window.addEventListener('error',e=>{if(e.error)notify(e.error.message)});
$('#install').innerHTML=icon(13);window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
$('#install').onclick=()=>{if(installPrompt){installPrompt.prompt();installPrompt=null}else modal('تثبيت ورد','افتح الرابط في Chrome على أندرويد. من قائمة ⋮ اختر «إضافة إلى الشاشة الرئيسية» ثم «تثبيت التطبيق» إن ظهر الخيار.')}
let req=indexedDB.open('WardAccounts',1);req.onupgradeneeded=()=>req.result.createObjectStore('data');req.onerror=()=>notify('تعذّر فتح قاعدة البيانات. تحقق من إعدادات التخزين.');
req.onsuccess=()=>{db=req.result;let r=db.transaction('data').objectStore('data').get(1);r.onsuccess=()=>{log=r.result?.log||[];rev=r.result?.rev||'';state=replay(log);render()}};
document.addEventListener('focusin',e=>{if(!e.target.closest('.picker')&&$('#options'))$('#options').hidden=true});
if('serviceWorker' in navigator&&!location.hostname.includes('preview'))navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>notify('تعذر تفعيل الاستخدام دون اتصال'));

