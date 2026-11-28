'use strict';
const $ = id => document.getElementById(id);
const months = 'янв фев мар апр май июн июл авг сен окт ноя дек'.split(' ');
const colors = ['#3158c8','#087e77'];
const num = new Intl.NumberFormat('ru', {maximumFractionDigits:1});
let atlas, fullYears = true;
let catalogue = {}, data, requestId = 0, expanded = false;
const years = () => ['base','target'].map(id=>$(id).value ? Number($(id).value) : null);
const period = (s,e) => s===1 && e===12 ? 'Полный год' : s===e ? months[s-1] : months[s-1]+' – '+months[e-1];
const label = mode => mode==='months' ? 'По месяцам' : period(...mode.split('-').map(Number));
const approx = p => p.precision !== 'чел.';
const fmt = p => (p.precision.includes('более')?'более ':approx(p)?'≈ ':'')+num.format(p.value);
const signed = n => (n>0?'+':'')+num.format(n);
function change(row, percent) {
  const n = percent ? row.pct : row.diff;
  if(n===null) return '—';
  return (row.totals.some(approx)?'≈ ':'')+signed(n)+(percent?'%':' пасс.');
}
function options(id, values, selected, names=String) {
  $(id).replaceChildren(...values.map(v=>new Option(names(v),v)));
  if(values.map(String).includes(String(selected))) $(id).value=selected;
}
function monthList(ms){
  if(!ms.length) return 'нет';
  return ms.length>1 && ms.at(-1)-ms[0]+1===ms.length ? period(ms[0],ms.at(-1)) : ms.map(m=>months[m-1]).join(', ');
}
function setYears(preserve=false){
  const previous=preserve?years():[];
  const available=(fullYears?atlas.years:catalogue[$('airport').value])??[];
  let choices=available;
  if(!fullYears){
    const fallback=available.length<2 ? atlas.airports.flatMap(a=>catalogue[a.name]??[]) : [];
    choices=[...new Set([...available,...fallback,...previous.filter(y=>y!==null)])].sort((a,b)=>a-b);
  }
  const base=previous[0]??available.at(-2)??available[0]??choices[0];
  const target=previous[1]??(available.length>1?available.at(-1):choices.find(y=>y!==base));
  const name=y=>String(y)+(!fullYears&&!available.includes(y)?' · нет данных':'');
  options('base',choices,base,name);options('target',choices,target,name);
  for(const id of ['base','target'])$(id).disabled=choices.length<2;
}
function svg(tag, attrs, content) {
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
  if(content!==undefined)n.textContent=content;
  return n;
}
function chart(){
  if(!data?.selected)return;
  const box=$('chart');box.replaceChildren();
  $('chartDetail').textContent='';
  if(data.mode!=='months'){
    const max=Math.max(1,...data.selected.totals.map(p=>p.value));
    data.selected.totals.forEach((p,i)=>{
      const line=document.createElement('div'),bar=document.createElement('i'),year=document.createElement('b');
      line.className='singlebar'; year.textContent=years()[i];bar.style.background=colors[i];bar.style.width=p.value/max*100+'%';
      line.append(year,bar);box.append(line);
    });return;
  }
  const w=Math.max(275,box.clientWidth),h=210,left=48,right=w-16,bottom=180;
  const plot=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'group','aria-label':'Пассажиры по сопоставимым месяцам'});
  const max=Math.max(1,...data.points.flat().map(p=>p.value));
  const x=m=>left+(right-left)*(m-1)/11,y=v=>bottom-(bottom-15)*v/max;
  for(let i=0;i<=4;i++){
    const v=max*i/4,py=y(v);
    plot.append(svg('line',{x1:left,x2:right,y1:py,y2:py,stroke:'#dde6f1'}),svg('text',{x:left-5,y:py+4,'text-anchor':'end','font-size':11,fill:'#53657d'},new Intl.NumberFormat('ru',{notation:'compact',maximumFractionDigits:1}).format(v)));
  }
  months.forEach((m,i)=>{if(w>450||i%2===0)plot.append(svg('text',{x:x(i+1),y:202,'text-anchor':'middle','font-size':12,fill:'#53657d'},m));});
  data.points.forEach((rows,i)=>{
    let prev=null;
    for(const p of rows){
      if(prev && prev.start===p.start-1)plot.append(svg('line',{x1:x(prev.start),y1:y(prev.value),x2:x(p.start),y2:y(p.value),stroke:colors[i],'stroke-width':2.6}));
      const tip=months[p.start-1]+' '+p.year+' · '+fmt(p)+' пасс.';
      const dot=svg('circle',{cx:x(p.start),cy:y(p.value),r:4,fill:colors[i],stroke:'white',tabindex:0,class:'chart-point','aria-label':tip});
      dot.append(svg('title',{},tip));for(const ev of ['focus','click','pointerenter'])dot.addEventListener(ev,()=>{$('chartDetail').textContent=tip;});
      plot.append(dot);prev=p;
    }
  });box.append(plot);
}
function ranking(){
  const list=data.ranking.filter(r=>r.name.toLowerCase().includes($('search').value.toLowerCase().trim()));
  $('rows').replaceChildren();
  for(const r of expanded?list:list.slice(0,10)){
    const row=$('rows').insertRow(), button=document.createElement('button');button.className='airport-link';button.textContent=r.name;
    button.onclick=()=>{$('airport').value=r.name;setYearsForRanking();};row.insertCell().append(button);
    for(const v of [...r.totals.map(fmt),change(r,true)])row.insertCell().textContent=v;
  }
  if(!list.length){const cell=$('rows').insertRow().insertCell();cell.colSpan=4;cell.textContent='Совпадений нет';}
  $('more').hidden=list.length<=10;$('more').textContent=expanded?'Свернуть':'Показать все';
}
function setYearsForRanking(){
  const mode=data?.mode??'';setYears(true);refresh(mode);
}
function sourceURL(value){
  if(typeof value!=='string'||!/^https?:\/\//i.test(value.trim()))return '';
  try{
    const url=new URL(value.trim());
    return ['http:','https:'].includes(url.protocol)&&url.hostname&&!url.username&&!url.password ? url.href : '';
  }catch{return '';}
}
function entry(parent, description, url){
  const p=document.createElement('p');p.className='entry';p.textContent=description;
  const href=sourceURL(url);
  if(href){const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=new URL(href).hostname;p.append(a);}
  $(parent).append(p);
}
function render(){
  const ys=years(), selected=data.selected;
  $('results').hidden=!selected;
  options('mode',data.options,data.mode,label);$('mode').disabled=!data.mode;
  $('coverage').textContent=ys.map((y,i)=>y+' · отдельные месяцы: '+monthList(data.coverage[i])).join(' | ');
  $('sources').replaceChildren();$('extra').replaceChildren();
  for(const r of data.alternatives)entry('extra',r.year+' · '+period(+r.month_start,+r.month_end)+' · '+fmt({value:+r.passengers,precision:r.precision})+' · Альтернативная публикация. '+r.note,r.source_url);
  for(const r of data.milestones)entry('extra',r.airport+' · '+r.publication_date+' · С начала года достигнута отметка '+num.format(r.passengers_threshold)+' пасс.',r.source_url);
  $('notes').hidden=!$('extra').childElementCount;
  $('unmatched').hidden=Boolean(selected);
  if(!selected){
    $('availableRows').replaceChildren();
    for(const r of data.available.flat())entry('availableRows',r.year+' · '+period(r.start,r.end)+' · '+fmt(r)+' пасс.',r.url);
    if(!data.available.flat().length)$('availableRows').textContent='За выбранные годы наблюдений для этого аэропорта нет.';
    $('status').textContent='У выбранных лет нет общего опубликованного периода. Выберите другую пару лет, период или аэропорт.';$('sources').textContent='Ссылки на доступные публикации приведены выше.';return;}
  $('status').textContent='';
  const caption=data.mode==='months'?monthList(data.months):label(data.mode);
  document.querySelectorAll('.period').forEach(el=>el.textContent=caption);
  $('legend').replaceChildren();
  ys.forEach((y,i)=>{
    $('label'+i).textContent='Пассажиры · '+y;$('rank'+i).textContent=y;$('value'+i).textContent=fmt(selected.totals[i]);
    const key=document.createElement('span');key.className='key';key.style.setProperty('--series',colors[i]);key.textContent=y;$('legend').append(key);
  });
  $('percent').textContent=change(selected,true);$('diff').textContent=selected.diff===null?'Источник указывает нижнюю границу':change(selected,false)+(selected.pct===null?' · нулевая база':'');
  $('chartTitle').textContent=$('airport').value;$('scope').textContent=data.mode==='months'?'Сопоставлено месяцев: '+data.months.length+' из 12':'Пассажиры за период · '+caption;
  $('basis').textContent='Расчёт карточек: '+data.basis.toLowerCase()+' · '+caption;
  $('rankScope').textContent=caption+' · аэропортов с данными за оба года: '+data.ranking.length;
  const observations=new Map();
  for(const p of [...selected.totals,...data.points.flat()])if(p.year)observations.set([p.year,p.start,p.end].join('/'),p);
  for(const p of observations.values())entry('sources',p.year+' · '+period(p.start,p.end)+' · '+fmt(p)+' пасс. '+(p.note||''),p.url);
  $('formula').replaceChildren();
  selected.totals.forEach((p,i)=>{
    entry('formula',ys[i]+' · '+caption+' · '+fmt(p)+' пасс.',p.url);
    if(!p.year)for(const item of data.points[i])entry('formula',period(item.start,item.end)+' · '+fmt(item),item.url);
  });
  const [left,right]=selected.totals;
  if(selected.diff===null)entry('formula','Одна из публикаций задаёт нижнюю границу. Точное изменение определить нельзя.');
  else {
    entry('formula',num.format(right.value)+' − '+num.format(left.value)+' = '+change(selected,false));
    entry('formula',left.value ? num.format(selected.diff)+' / '+num.format(left.value)+' × 100 = '+change(selected,true) : 'Процент не определён при нулевой базе.');
  }
  const comparable=data.mode==='months' ? data.points[0].map((p,i)=>[p,data.points[1][i]]).filter(pair=>pair.every(p=>!p.precision.includes('более'))) : [];
  $('insight').hidden=comparable.length<2;
  if(comparable.length>=2){
    const [a,b]=comparable.reduce((best,next)=>Math.abs(next[1].value-next[0].value)>Math.abs(best[1].value-best[0].value)?next:best);
    $('insight').textContent='Наибольшее изменение среди месяцев с числовой оценкой: '+months[a.start-1]+' · '+change({totals:[a,b],diff:b.value-a.value},false);
  }
  $('monthlyDetail').hidden=data.mode!=='months';
  $('monthlyRows').replaceChildren();
  if(data.mode==='months'){
    ys.forEach((year,i)=>{$('my'+i).textContent=year;});
    months.forEach((name,i)=>{
      const row=$('monthlyRows').insertRow();row.insertCell().textContent=name;
      const pair=data.available.map(items=>items.find(p=>p.start===i+1 && p.end===i+1));
      for(const p of pair)row.insertCell().textContent=p?fmt(p):'Нет данных';
      let diff='—';
      if(pair.every(p=>p && !p.precision.includes('более'))){
        diff=change({totals:pair,diff:pair[1].value-pair[0].value},false);
      }
      row.insertCell().textContent=diff;
    });
  }
  chart();ranking();$('download').disabled=false;
}
async function refresh(mode=''){
  const id=++requestId,[base,target]=years();$('results').hidden=true;$('download').disabled=true;$('mode').disabled=true;$('status').textContent='Загрузка…';
  data=null;$('unmatched').hidden=true;$('sources').replaceChildren();$('extra').replaceChildren();$('coverage').textContent='';$('notes').hidden=true;
  if(fullYears&&atlas.years.length<2){
    options('mode',[]);
    $('status').textContent='Для сравнения нужны два года с 12 месяцами у каждого из 20 аэропортов. Перейдите в «Все доступные периоды», чтобы сравнить архивные данные.';
    return;
  }
  if(base===null||target===null||base===target){
    options('mode',[]);
    $('status').textContent='Для сравнения нужны данные за два разных года. В архиве пока недостаточно лет.';
    return;
  }
  try{
    const res=await fetch('/api/compare?'+new URLSearchParams({airport:$('airport').value,base,target,mode,sample:20}));
    const json=await res.json();if(id!==requestId)return;if(!res.ok)throw Error(json.error);data=json;expanded=false;render();
  }catch(e){if(id===requestId)$('status').textContent=e.message;}
}
function download(){
  if(!data?.selected||$('download').disabled)return;
  const airport=$('airport').value,ys=years();
  const rows=[['Аэропорт','Год','С месяца','По месяц','Пассажиры','Точность','Источник','Показатель','Месяцы']];
  data.points.flat().forEach(p=>rows.push([airport,p.year,p.start,p.end,p.value,p.precision,sourceURL(p.url),'График','']));
  const contiguous=data.months.length>0&&data.months.at(-1)-data.months[0]+1===data.months.length;
  data.selected.totals.forEach((p,i)=>rows.push([airport,ys[i],p.start??(contiguous?data.months[0]:''),p.end??(contiguous?data.months.at(-1):''),p.value,p.precision,sourceURL(p.url),data.basis,p.start===undefined?data.months.join(', '):'']));
  const csv=rows.map(r=>r.map(s=>'"'+String(s).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='aeropotok-'+years().join('-')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function reset(){
  const names=[...$('airport').options].map(o=>o.value);
  $('airport').value=names.find(k=>k.startsWith('Владивосток'))??names[0]??'';$('search').value='';setYears();refresh();
}
async function init(){
  try{
    const responses=await Promise.all(['/api/catalogue','/api/atlas'].map(path=>fetch(path)));
    if(responses.some(r=>!r.ok))throw Error('Ошибка загрузки справочника');
    [catalogue,atlas]=await Promise.all(responses.map(r=>r.json()));
    options('airport',atlas.airports.map(a=>a.name).sort((a,b)=>a.localeCompare(b,'ru')));
    function scope(full){
      fullYears=full;
      $('full').setAttribute('aria-pressed',String(full));$('archive').setAttribute('aria-pressed',String(!full));
      const archiveYears=[...new Set(atlas.airports.flatMap(a=>catalogue[a.name]??[]))].sort((a,b)=>a-b);
      $('sampleInfo').textContent=full ? (atlas.years.length>=2?'Все 12 месяцев у каждого из 20 аэропортов · '+atlas.years.join(', '):'Недостаточно полных лет для сравнения · доступно: '+(atlas.years.join(', ')||'нет')) : 'Та же выборка · доступные месяцы и итоги'+(archiveYears.length?' за '+archiveYears.join(', ')+' годы':': наблюдений пока нет');
      setYears();refresh();
    }
    $('full').onclick=()=>scope(true);$('archive').onclick=()=>scope(false);
    $('airport').value=atlas.airports.find(a=>a.code==='VVO')?.name??$('airport').options[0]?.value??'';scope(true);
  }catch(e){$('status').textContent=e.message;return;}
  $('airport').onchange=()=>{const mode=data?.mode??'';setYears(true);refresh(mode);};
  for(const id of ['base','target'])$(id).onchange=()=>{if(years()[0]===years()[1]){const other=$(id==='base'?'target':'base'),option=[...other.options].find(o=>o.value!==$(id).value);if(option)other.value=option.value;}refresh();};
  $('mode').onchange=()=>refresh($('mode').value);$('reset').onclick=reset;$('search').oninput=()=>{if(data?.selected)ranking();};$('more').onclick=()=>{expanded=!expanded;ranking();};$('download').onclick=download;
  new ResizeObserver(()=>{if(data?.selected)chart();}).observe($('chart').parentElement);
}
init();
