(() => {
  'use strict';
  const data=window.GUIDE;if(!data)return;
  const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
  const days=data.days,sections=$$('.day-section'),isGuide=sections.length>0,maps=new Map();let activeDay=0;
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function toast(msg){const e=$('#toast');if(!e)return;e.textContent=msg;e.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>e.hidden=true,4200);}
  const range=r=>r[0]===r[1]?`${Math.round(r[0])} $`:`${Math.round(r[0])}–${Math.round(r[1])} $`;
  function baseBudget(d){return [0,1].map(j=>d.budget.reduce((s,x)=>s+x[j+1],0)+d.fare[j]+d.activities[j]+(d.airport?.[j]||0));}
  function selectDay(i,scroll=false){
    if(!isGuide)return;activeDay=i;
    sections.forEach((e,j)=>e.hidden=j!==i);
    $$('.day-tab').forEach((e,j)=>{e.classList.toggle('active',j===i);if(j===i)e.setAttribute('aria-current','date');else e.removeAttribute('aria-current');});
    requestAnimationFrame(()=>{initMap(i);const m=maps.get(i);if(m)m.map.invalidateSize();if(scroll)$('#'+days[i].id).scrollIntoView({block:'start',behavior:'instant'});});
  }
  function routeHash(initial=false){
    if(!isGuide)return;let h;try{h=decodeURIComponent(location.hash.slice(1));}catch{h='';}
    let i=days.findIndex(d=>d.id===h);
    if(i>=0){selectDay(i,!initial);return;}
    if(h.startsWith('lugar-')){const p=data.places.find(p=>p.id===h.slice(6));if(p){selectDay(p.day);const c=$('#'+h);for(let a=c.parentElement;a;a=a.parentElement){if(a.tagName==='DETAILS')a.open=true;}$('.place-info',c).open=true;requestAnimationFrame(()=>c.scrollIntoView({block:'start',behavior:'instant'}));return;}}
    const target=document.getElementById(h),parent=target?.closest('.day-section');
    if(parent){selectDay(+parent.dataset.day);if(target.tagName==='DETAILS')target.open=true;requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));return;}
    if(initial&&i<0)selectDay(activeDay);
    if(h)requestAnimationFrame(()=>document.getElementById(h)?.scrollIntoView({block:'start',behavior:'instant'}));
  }
  // El fondo geográfico se dibuja con datos vectoriales locales. No hay peticiones de teselas.
  function revealMap(i){
    const box=$(`#map-${i}`);if(!box)return;
    const rect=box.getBoundingClientRect();
    if(rect.top<95||rect.bottom>innerHeight)box.scrollIntoView({block:'start',behavior:'instant'});
  }
  function initMap(i){
    if(maps.has(i))return;
    if(!window.L||!window.GUIDE_MAPS)return;
    const wrap=$(`[data-map="${i}"]`);if(!wrap)return;
    const box=$('.map',wrap),button=$(`.load-map[data-day="${i}"]`);box.hidden=false;$('.map-fallback',wrap).hidden=true;
    const map=L.map(box,{scrollWheelZoom:false,zoomControl:false,preferCanvas:true,minZoom:11,maxZoom:18});
    L.control.zoom({zoomInTitle:'Acercar',zoomOutTitle:'Alejar'}).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="assets/map-credits.txt" target="_blank">NYC DCP</a>');
    L.geoJSON(window.GUIDE_MAPS.land,{interactive:false,style:{stroke:true,color:'#b7c5c6',weight:1,fillColor:'#f0ede4',fillOpacity:1}}).addTo(map);
    const geo=window.GUIDE_MAPS.days[i];
    const area=geo.features.filter(f=>f.properties.kind!=='road');
    const roads=geo.features.filter(f=>f.properties.kind==='road');
    L.geoJSON(area,{interactive:false,style:f=>({color:f.properties.kind==='water'?'#d8e6e9':'#c6d0bc',weight:.5,fillColor:f.properties.kind==='water'?'#d8e6e9':'#d5dfcc',fillOpacity:1})}).addTo(map);
    L.geoJSON(roads,{interactive:false,style:f=>({color:['motorway','trunk','primary','secondary'].includes(f.properties.class)?'#c9bdab':'#c7c4b9',weight:['motorway','trunk','primary','secondary'].includes(f.properties.class)?2:1,opacity:.8})}).addTo(map);
    const main=data.places.filter(p=>p.day===i&&p.kind==='principal'),alt=data.places.filter(p=>p.day===i&&p.kind==='alternativa');
    const focus=main.filter(p=>i!==4||p.id!=='chickfila'),bounds=focus.map(p=>[p.lat,p.lon]);
    const layers={main:L.layerGroup().addTo(map),alt:L.layerGroup(),focus:L.layerGroup()},names=L.layerGroup().addTo(map);
    const legend=document.createElement('div');legend.className='map-choice-legend';legend.hidden=true;legend.setAttribute('aria-live','polite');wrap.after(legend);
    function markers(arr,layer,isAlt=false){arr.forEach((p,j)=>L.marker([p.lat,p.lon],{icon:L.divIcon({className:'',html:`<div class="map-pin ${isAlt?'alt-pin':''}">${isAlt?'·':j+1}</div>`,iconSize:[25,25],iconAnchor:[12,12]}),title:p.name,alt:p.name}).addTo(layer).bindPopup(`<strong>${escape(p.name)}</strong><p>${escape(p.time)}</p><a href="#lugar-${p.id}">Ver ficha →</a>`));}
    markers(main,layers.main);markers(alt,layers.alt,true);
    L.polyline(bounds,{color:'#7d302e',weight:2,opacity:.7,dashArray:'4 7',interactive:false}).addTo(layers.main);
    function fit(ps=bounds,maxZoom=15){map.fitBounds(ps,{padding:[35,35],maxZoom});}
    function streetNames(){
      names.clearLayers();if(map.getZoom()<13)return;
      const taken=new Set(),cells=new Set();let count=0;
      const candidates=roads.filter(f=>f.properties.name).sort((a,b)=>b.geometry.coordinates.length-a.geometry.coordinates.length);
      for(const f of candidates){if(count>=35)break;const n=f.properties.name;if(taken.has(n))continue;const co=f.geometry.coordinates[Math.floor(f.geometry.coordinates.length/2)];const ll=L.latLng(co[1],co[0]);if(!map.getBounds().contains(ll))continue;const xy=map.latLngToContainerPoint(ll);const cell=Math.round(xy.x/100)+','+Math.round(xy.y/45);if(cells.has(cell))continue;if(main.some(p=>map.latLngToContainerPoint([p.lat,p.lon]).distanceTo(xy)<35))continue;
        L.marker(ll,{interactive:false,keyboard:false,icon:L.divIcon({className:'map-street-name',html:escape(n),iconSize:[110,18],iconAnchor:[55,9]})}).addTo(names);taken.add(n);cells.add(cell);count++;
      }
    }
    function reset(){map.removeLayer(layers.focus);layers.focus.clearLayers();legend.hidden=true;layers.main.addTo(map);if(toggle.checked)layers.alt.addTo(map);fit();}
    map.on('moveend zoomend',streetNames);maps.set(i,{map,layers,fit,reset});fit();button.textContent='Centrar recorrido';
    const toggle=$(`.map-alternatives[data-day="${i}"]`);if(toggle.checked)layers.alt.addTo(map);
    $$(`[data-map-view^="${i}:"]`).forEach(b=>b.addEventListener('click',()=>{
      const view=data.mapViews[i][+b.dataset.mapView.split(':')[1]];
      const points=view.bounds||view.ids.map(id=>data.places.find(p=>p.id===id)).filter(Boolean).map(p=>[p.lat,p.lon]);
      reset();
      if(view.isolate){
        map.removeLayer(layers.main);map.removeLayer(layers.alt);layers.focus.addTo(map);
        const choices=view.ids.map(id=>data.places.find(p=>p.id===id)).filter(Boolean);let n=0;
        legend.innerHTML=`<p>${escape(view.note||'Opciones por decidir; elegir una.')}</p><ul>`+choices.map(p=>{
          const label=p.id===view.anchor?'★':String.fromCharCode(65+n++);
          L.marker([p.lat,p.lon],{icon:L.divIcon({className:'',html:`<div class="map-pin ${p.id===view.anchor?'':'alt-pin'}">${label}</div>`,iconSize:[25,25],iconAnchor:[12,12]}),title:p.name,alt:p.name}).addTo(layers.focus).bindPopup(`<strong>${label} · ${escape(p.name)}</strong><p>${escape(p.time)}</p><a href="#lugar-${p.id}">Ver ficha →</a>`);
          return `<li><strong>${label}</strong> <a href="#lugar-${p.id}">${escape(p.name)}</a></li>`;
        }).join('')+'</ul>';legend.hidden=false;
      }
      if(points.length){fit(points,16);revealMap(i);}
    }));
  }
  if(isGuide){routeHash(true);addEventListener('hashchange',()=>routeHash());$$('.day-tab,.next-day').forEach(a=>a.addEventListener('click',()=>{if(a.hash===location.hash)routeHash();}));}
  $$('.load-map').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.day;initMap(i);maps.get(i)?.reset();revealMap(i);}));
  $$('.map-alternatives').forEach(b=>b.addEventListener('change',()=>{const i=+b.dataset.day;initMap(i);const m=maps.get(i);if(m){m.reset();b.checked?m.layers.alt.addTo(m.map):m.map.removeLayer(m.layers.alt);}}));
  function updateBudget(){
    if(!$('#budget-grand'))return;
    const skate=$('#skate-choice').value,show=$('#show-choice').value,extras=days.map(()=>[0,0]);
    if(skate==='sat')extras[1]=[21,71];if(skate==='mon')extras[3]=[21,71];if(skate==='wollman')extras[1]=[28,60];if(show==='rockettes')extras[3]=extras[3].map((v,j)=>v+[80,180][j]);
    let total=[0,0];days.forEach((d,i)=>{const transport=d.fare.map((v,j)=>v+(d.airport?.[j]||0));const base=baseBudget(d),sum=base.map((v,j)=>v+extras[i][j]);$(`[data-transport="${i}"]`).textContent=range(transport);$(`[data-extra="${i}"]`).textContent=extras[i][1]?range(extras[i]):'—';$(`[data-budget-total="${i}"]`).textContent=range(sum);total=total.map((v,j)=>v+sum[j]);});
    $('#budget-grand').textContent=range(total);
    $('#budget-conflict').textContent=(skate==='mon'&&show!=='none')?'Has sumado patinaje y espectáculo el lunes. Son alternativas de horario: elige uno para conservar una tarde viable.':'Elige alternativas para comparar escenarios; esto no realiza reservas.';
  }
  ['skate-choice','show-choice'].forEach(id=>$('#'+id)?.addEventListener('change',updateBudget));updateBudget();
  const dialog=$('#search-dialog'),input=$('#search-input'),results=$('#search-results');
  const norm=s=>s.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function search(){const q=norm(input.value.trim());const list=data.places.filter(p=>!q||norm(p.name+' '+p.address+' '+p.desc).includes(q));results.innerHTML=list.slice(0,30).map(p=>`<li><a href="${isGuide?'':'index.html'}#lugar-${p.id}"><small>${days[p.day].weekday} ${days[p.day].date} · ${p.kind==='principal'?'Recorrido':p.kind==='opcional'?'Si encaja':p.kind==='pausa'?'Pausa opcional':'Alternativa'}</small>${escape(p.name)}</a></li>`).join('')||'<li>No hay coincidencias. Prueba otro nombre o barrio.</li>';}
  if(dialog){$('#open-search')?.addEventListener('click',()=>{dialog.showModal();search();input.focus();});$('.close-dialog').addEventListener('click',()=>dialog.close());input.addEventListener('input',search);results.addEventListener('click',e=>{if(e.target.closest('a'))dialog.close();});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});}
  $$('[data-check]').forEach(e=>{const key='nyc2026-check-'+e.dataset.check;try{e.checked=localStorage.getItem(key)==='yes';}catch{}e.addEventListener('change',()=>{$$('[data-check]').filter(x=>x.dataset.check===e.dataset.check).forEach(x=>x.checked=e.checked);try{localStorage.setItem(key,e.checked?'yes':'no');}catch{toast('La marca se mantiene durante esta visita.');}});});
  $$('.copy-day').forEach(b=>b.addEventListener('click',async()=>{const d=days[+b.dataset.day];const text=`NUEVA YORK · ${d.weekday.toUpperCase()} ${d.date}/12/2026\n${d.title}\n\n`+d.steps.map(([t,h,s])=>`${t} · ${h}\n${s}`).join('\n\n')+`\n\nPresupuesto base por adulto: ${range(baseBudget(d))}. Opcionales y compras aparte.\nReservas pendientes; ver gestiones al inicio del día.`;try{await navigator.clipboard.writeText(text);toast('Resumen copiado.');}catch{let e=$('.copy-fallback',b.parentNode);if(!e){e=document.createElement('textarea');e.className='copy-fallback';e.setAttribute('aria-label','Resumen para copiar');b.parentNode.append(e);}e.value=text;e.select();toast('Selecciona y copia el resumen.');}}));
  $$('img').forEach(img=>img.addEventListener('error',()=>{img.style.display='none';const f=img.closest('figure');if(f&&!$('.photo-missing',f)){const box=document.createElement('div');box.className='photo-missing';box.textContent='Fotografía disponible en la fuente ↗';f.prepend(box);}}));
})();
