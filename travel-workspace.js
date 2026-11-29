/* Connected travel tools. Catalog records are resolved from their existing hash IDs. */
(() => {
  const core = window.TravelCore;
  let cleanup;
  const storage = {getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)};
  const word = (th,en) => document.documentElement.lang === 'en' ? en : th;
  const money = amount => '฿' + new Intl.NumberFormat('th-TH',{maximumFractionDigits:2}).format(amount);
  const el = (tag,value,cls) => {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  function action(label,run,cls='btn-ghost') {
    const button = el('button',label,cls);
    button.type = 'button';
    button.addEventListener('click',run);
    return button;
  }
  function link(label,href) { const anchor=el('a',label,'travel-link'); anchor.href=href; return anchor; }
  function announce() { const node=el('p','','travel-feedback'); node.setAttribute('role','status'); return node; }
  const icons = {
    wishlist:'M6 3h12v18l-6-4-6 4z', route:'M5 6h9a4 4 0 0 1 0 8H9a3 3 0 0 0 0 6h10M3 6h2m14 14h2',
    budget:'M4 6h16v13H4zM4 9h16m-5 5h5', districts:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
    passport:'M5 3h14v18H5zM8 3v18m3-10h5m-5 4h5', weather:'M7 17a4 4 0 1 1 1-8 5 5 0 0 1 9 2 3 3 0 1 1 1 6zM12 2v2m8 2-2 2',
    concierge:'M3 4h18v13H9l-6 4zM7 9h10m-10 4h6', rain:'M6 14a4 4 0 1 1 2-8 5 5 0 0 1 9 2 3 3 0 1 1 1 6zM8 17l-1 3m5-3-1 3m5-3-1 3',
    sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  };
  function icon(name) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('travel-icon');
    const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[name]);
    svg.append(path);return svg;
  }
  function emptyPanel(kind,title,description) {
    const panel=el('div','','travel-empty');
    panel.append(icon(kind),el('h2',title),el('p',description));
    return panel;
  }
  function placeVisual(item) {
    const visual=el('div','','travel-place-media');
    const category=window.PHATTHALUNG_DATA.categories[item.category];
    visual.append(window.DestinationMedia.create(item.key.slice(7),item.name,word(category?.name,category?.nameEn||category?.name)));
    return visual;
  }
  let fieldId=0;
  function field(label,control) {
    const node=el('label','','travel-field');
    const caption=el('span',label);caption.id='travel-field-label-'+(++fieldId);
    control.setAttribute('aria-labelledby',caption.id);
    node.append(caption,control);
    return node;
  }
  function select(options) { const node=el('select'); options.forEach(([id,label])=>node.add(new Option(label,id))); return node; }
  function catalog() {
    const data=window.PHATTHALUNG_DATA;
    return Object.entries(data.places).flatMap(([district,groups])=>Object.entries(groups).flatMap(([category,places])=>places.filter(place=>place?.id!=null && place.name).map(place=>({
      key:'#place/'+district+'/'+category+'/'+place.id,district,category,place,
      name:word(place.name,place.nameEn || place.name), districtName:word(data.getDistrict(district)?.name,data.getDistrict(district)?.nameEn),
    }))));
  }
  const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();
  const reference = item => item && window.TourismMap.reference({districtId:item.district,categoryId:item.category,id:item.place.id});
  const point = item => reference(item)?.point;
  const roadPoint = item => reference(item)?.roadPoint || point(item);
  function persist(state,status) {
    try { core.write(storage,state); return true; }
    catch { status.textContent=word('บันทึกไม่ได้ เบราว์เซอร์ไม่อนุญาตให้เก็บข้อมูล','Browser storage is unavailable.'); return false; }
  }
  function bookmark(key) {
    const control=action('',()=>{
      try {
        core.toggleSaved(storage,key);
        document.dispatchEvent(new CustomEvent('nola:wishlist'));
      } catch { control.textContent=word('บันทึกไม่ได้','Could not save'); }
    });
    control.dataset.bookmark=key;
    syncBookmark(control);
    return control;
  }
  function syncBookmark(control) {
    const active=core.readWishlist(storage).includes(control.dataset.bookmark);
    control.textContent=active ? word('บันทึกแล้ว','Saved') : word('บันทึก','Save');
    control.setAttribute('aria-pressed',String(active));
  }
  function addRoute(key,status) {
    const state=core.read(storage);
    if (state.stops.includes(key)) { status.textContent=word('มีจุดนี้ในเส้นทางแล้ว','Already on the route.'); return; }
    if (state.stops.length>=10) { status.textContent=word('เส้นทางรองรับสูงสุด 10 จุด','Routes support up to 10 stops.'); return; }
    state.stops.push(key);
    if (persist(core.invalidateRoute(state),status)) status.textContent=word('เพิ่มในเส้นทางแล้ว','Added to route.');
  }
  function placeRow(item,status,includeSave=true) {
    const row=el('article','','travel-card travel-place-card');
    const category=window.PHATTHALUNG_DATA.categories[item.category];
    const copy=el('div','','travel-place-copy');
    const title=el('h3');title.append(link(item.name,item.key));
    copy.append(el('small',[item.districtName,category && word(category.name,category.nameEn || category.name)].filter(Boolean).join(' · ')),title);
    const description=word(item.place.description,item.place.descriptionEn || item.place.description);
    if(description)copy.append(el('p',description));
    const buttons=el('div','','travel-actions');
    if (includeSave) buttons.append(bookmark(item.key));
    buttons.append(action(word('เพิ่มในเส้นทาง','Add to route'),()=>addRoute(item.key,status)));
    if (item.category!=='accommodations') buttons.append(action(word('เพิ่มเข้าแผนเที่ยว','Add to itinerary'),()=>{
      const result=window.TripPlanner.addRequestedStop(item.key);
      if (result!=='added') status.textContent=word('เพิ่มไม่ได้ ตรวจจำนวนจุดแวะหรือพื้นที่จัดเก็บ','Unable to add. Check the stop limit or browser storage.');
    }));
    copy.append(buttons);row.append(placeVisual(item),copy);
    return row;
  }
  function wishlist(root,places) {
    const search=el('input'); search.type='search';
    const list=el('div','','travel-list wishlist-grid'); const status=announce();
    const count=el('strong','','travel-count');
    const redraw=()=>{
      const saved=new Set(core.readWishlist(storage));
      const savedPlaces=places.filter(item=>saved.has(item.key));
      const matches=savedPlaces.filter(item=>normalize(item.name+' '+item.districtName).includes(normalize(search.value)));
      count.textContent=savedPlaces.length+word(' จุดหมาย',' saved places');
      list.replaceChildren(...matches.map(item=>{
        const row=placeRow(item,status,false);
        row.querySelector('.travel-actions').append(action(word('นำออก','Remove'),()=>{
          try {
            core.toggleSaved(storage,item.key); redraw();
            const undo=action(word('เลิกทำ','Undo'),()=>{try {core.toggleSaved(storage,item.key);redraw();status.replaceChildren();search.focus();}catch {status.textContent=word('บันทึกไม่ได้','Could not save');}});
            status.replaceChildren(document.createTextNode(word('นำออกแล้ว ','Removed. ')),undo); undo.focus();
          } catch { status.textContent=word('นำออกไม่ได้','Could not remove'); }
        }));
        return row;
      }));
      if (!matches.length) {
        const empty=emptyPanel('wishlist',savedPlaces.length?word('ไม่พบรายการที่ตรงกัน','No saved places match.'):word('ยังไม่มีสถานที่บันทึก','No saved places yet.'),
          savedPlaces.length?word('ลองค้นหาด้วยชื่อสถานที่หรืออำเภอ','Try a place or district name.'):word('กดบันทึกที่เที่ยวที่ชอบ แล้วกลับมาจัดเส้นทางได้ที่นี่','Save places you like, then come back to plan a route.'));
        empty.append(savedPlaces.length?action(word('ล้างคำค้น','Clear search'),()=>{search.value='';redraw();search.focus();}):link(word('สำรวจสถานที่ท่องเที่ยว','Explore destinations'),'#explore'));
        list.append(empty);
      }
    };
    search.addEventListener('input',redraw);
    const bar=el('div','','travel-toolbar wishlist-toolbar');
    const tools=el('div','','travel-actions');
    const plan=link(word('สร้างแผนเที่ยว','Create itinerary'),'#planner');plan.classList.add('btn-primary');
    tools.append(count,link(word('เปิดเส้นทาง','Open route'),'#route'),plan);
    bar.append(field(word('ค้นหารายการบันทึก','Filter saved places'),search),tools);
    root.append(bar,status,list); redraw();
  }
  function routePage(root,places) {
    const byKey=new Map(places.map(item=>[item.key,item]));
    const state=core.read(storage);
    const list=el('ol','','travel-stops'); const status=announce(); const summary=el('div','','travel-route-summary');
    const mapStatus=announce();
    const picker=select([['',word('เลือกสถานที่','Choose a place')],...places.map(item=>[item.key,item.name+' · '+item.districtName+(point(item)?'':' · '+word('ยังไม่มีพิกัดอ้างอิง','no sourced coordinates'))])]);
    const keepEnd=el('input');keepEnd.type='checkbox';
    const mode=select([['car',word('รถยนต์','Car')],['bike',word('จักรยาน','Bicycle')],['foot',word('เดิน','Walking')]]);
    mode.value=state.routeMode;
    const mapNode=el('div','','travel-map'); mapNode.hidden=true;
    const mapDialog=el('dialog','','travel-map-dialog');
    mapDialog.setAttribute('aria-label',word('แผนที่เส้นทางแบบเต็มจอ','Full-screen route map'));
    const dialogMap=el('div','','travel-map-stage');
    const mapStops=el('details','','travel-map-sheet');
    const mapStopList=el('ol');
    mapStops.append(el('summary',word('จุดแวะในเส้นทาง','Route stops')),mapStopList);
    const closeMap=action(word('ปิดแผนที่','Close map'),()=>mapDialog.close());
    mapDialog.append(closeMap,dialogMap,mapStops);
    const expandMap=action(word('เปิดแผนที่เต็มจอ','Open full-screen map'),()=>{
      if(!map || mapDialog.open)return;
      dialogMap.append(mapNode);
      mapDialog.showModal();
      map.invalidateSize({pan:false});
    });
    expandMap.hidden=true;
    const inlineMap=el('div','','route-map-frame');
    const mapStats=el('div','','route-map-stats');mapStats.hidden=true;mapStats.setAttribute('aria-hidden','true');
    const placeholder=emptyPanel('route',word('เส้นทางของคุณจะปรากฏที่นี่','Your route appears here'),
      word('เพิ่มอย่างน้อย 2 จุดที่มีพิกัด แล้วเลือกคำนวณเส้นทาง','Add at least two stops with mapped coordinates, then calculate your route.'));
    inlineMap.append(placeholder,mapNode,mapStats);
    mapDialog.addEventListener('close',()=>{
      inlineMap.append(mapNode);
      map?.invalidateSize({pan:false});
      if(root.isConnected&&!expandMap.hidden)expandMap.focus();
    });
    const controls=el('div','','travel-actions');
    let controller, map, sequence=0, selected=null;
    const markers=new Map();
    function highlight(key,pan=false) {
      selected=key;
      for(const [id,marker] of markers) marker.getElement()?.classList.toggle('route-number--selected',id===key);
      list.querySelectorAll('[data-route-stop]').forEach(row=>row.classList.toggle('travel-card--selected',row.dataset.routeStop===key));
      const marker=markers.get(key);
      if(pan&&marker) {map.panTo(marker.getLatLng(),{animate:false});marker.openTooltip();}
    }
    cleanup=()=>{controller?.abort(); if(mapDialog.open)mapDialog.close(); map?.remove();map=null;};
    function change(stops) {
      controller?.abort(); sequence++;
      const next={...core.invalidateRoute(core.read(storage)),stops,routeMode:mode.value};
      if (!persist(next,status)) { calculate.disabled=optimize.disabled=false; return; }
      Object.assign(state,next); summary.replaceChildren(); mapStatus.textContent=''; map?.remove(); map=null; markers.clear(); selected=null; mapNode.hidden=expandMap.hidden=mapStats.hidden=true;placeholder.hidden=false;
      draw(); status.textContent=word('อัปเดตจุดแวะแล้ว คำนวณใหม่เพื่อดูระยะทาง','Stops updated. Recalculate for road distance.');
    }
    function draw() {
      list.replaceChildren();
      state.stops.forEach((key,index)=>{
        const item=byKey.get(key);
        const li=el('li','','travel-card'); li.draggable=true; li.dataset.routeStop=key;
        li.append(item ? link(item.name,key) : el('span',key));
        if (!item || !point(item)) li.append(el('small',word('จุดนี้ยังไม่มีพิกัดอ้างอิง','Sourced coordinates unavailable')));
        const access=reference(item);
        if(access?.roadName)li.append(link(word(...access.roadName),access.roadSource));
        const buttons=el('div','','travel-actions');
        const move=(from,to)=>{
          const before=new Map([...list.querySelectorAll('[data-route-stop]')].map(row=>[row.dataset.routeStop,row.getBoundingClientRect().top]));
          const stops=[...state.stops];stops.splice(to,0,stops.splice(from,1)[0]);change(stops);
          if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
            list.querySelectorAll('[data-route-stop]').forEach(row=>{
              const offset=before.get(row.dataset.routeStop)-row.getBoundingClientRect().top;
              if(offset)row.animate([{transform:`translateY(${offset}px)`},{transform:'translateY(0)'}],{duration:150,easing:'ease-out'});
            });
          }
          list.children[to]?.querySelector('a,button')?.focus();
        };
        const up=action(word('เลื่อนขึ้น','Move up'),()=>move(index,index-1));
        const down=action(word('เลื่อนลง','Move down'),()=>move(index,index+1));
        up.disabled=index===0; down.disabled=index===state.stops.length-1;
        li.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',String(index)));
        li.addEventListener('dragover',e=>e.preventDefault());
        li.addEventListener('drop',e=>{e.preventDefault();const value=e.dataTransfer.getData('text/plain');const from=Number(value);if(value && Number.isInteger(from)&&from>=0&&from<state.stops.length&&from!==index) move(from,index);});
        if(markers.has(key))buttons.append(action(word('ดูหมุด','Show pin'),()=>highlight(key,true)));
        buttons.append(up,down,action(word('นำออก','Remove'),()=>{change(state.stops.filter(id=>id!==key));picker.focus();}));
        li.append(buttons);list.append(li);
      });
      if (!state.stops.length) list.append(el('li',word('เพิ่มอย่างน้อย 2 จุดเพื่อคำนวณเส้นทาง','Add at least two stops to calculate a route.')));
      highlight(selected);
      calculate.disabled=state.stops.length<2; optimize.disabled=state.stops.length<3;
    }
    async function calculateRoute(reorder) {
      const items=state.stops.map(key=>byKey.get(key));
      if (items.length<2 || items.some(item=>!item||!point(item))) {
        status.textContent=word('คำนวณไม่ได้ บางจุดยังไม่มีพิกัดอ้างอิง ให้เลือกจุดที่มีพิกัดแล้วลองใหม่','Select at least two stops with sourced coordinates and try again.'); return;
      }
      controller?.abort(); controller=new AbortController();
      const run=++sequence;
      calculate.disabled=optimize.disabled=true;
      status.textContent=word('กำลังขอเส้นทางถนน…','Requesting a road route…');
      try {
        const result=await TravelServices.route(items.map(roadPoint),reorder,controller.signal,keepEnd.checked,mode.value);
        if (run!==sequence || !root.isConnected) return;
        const ordered=result.order.map(index=>items[index]);
        const next={...core.read(storage),stops:ordered.map(item=>item.key),distance:result.distance,drivingMinutes:result.duration,routeMode:mode.value};
        if (persist(next,status)) Object.assign(state,next);
        summary.replaceChildren(el('h2',word('สรุปเส้นทาง · ','Route · ')+mode.selectedOptions[0].textContent),
          el('p',result.distance.toFixed(1)+' km · '+Math.round(result.duration)+' '+word('นาทีบนถนน','min en route')),
          el('p',word('เวลาเดินทางเป็นค่าประมาณ ไม่รวมเวลาแวะ สภาพจราจร หรือการเดินทางจากถนนไปยังหมุด','Travel estimate excludes visits, traffic and access between the road and the reference point.')),
          link(word('นำระยะทางไปคำนวณงบ','Use distance in budget'),'#budget'));
        if(result.legs.length){
          const segments=el('ol','','travel-stops');
          result.legs.forEach((leg,index)=>{
            if(!ordered[index+1]||!Number.isFinite(leg.distance)||!Number.isFinite(leg.duration))return;
            segments.append(el('li',ordered[index].name+' → '+ordered[index+1].name+' · '+(leg.distance/1000).toFixed(1)+' km · '+Math.round(leg.duration/60)+' '+word('นาที','min')));
          });
          summary.append(segments);
        }
        summary.append(el('p',ordered.length+word(' จุดแวะ',' stops')));
        if(result.waypoints.some(waypoint=>waypoint.distance>1000)) summary.append(el('p',word('บางหมุดอยู่ห่างจากถนนที่ระบบใช้มากกว่า 1 กม. ตรวจสอบจุดเข้าถึงก่อนออกเดินทาง','A reference point is more than 1 km from its routed road. Check access before leaving.')));
        if(result.waypoints.length){
          const roadPoints=result.waypoints.map(waypoint=>[waypoint.location[1],waypoint.location[0]].join(','));
          const navigation=new URLSearchParams({api:'1',travelmode:{car:'driving',bike:'bicycling',foot:'walking'}[mode.value],origin:roadPoints[0],destination:roadPoints.at(-1)});
          if(roadPoints.length>2) navigation.set('waypoints',roadPoints.slice(1,-1).join('|'));
          summary.append(link(word('เปิดจุดบนถนนใน Google Maps','Open road points in Google Maps'),'https://www.google.com/maps/dir/?'+navigation));
        }
        status.textContent=!reorder ? word('คำนวณเส้นทางแล้ว','Route calculated.') :
          result.order.some((value,index)=>value!==index) ? word('จัดลำดับด้วยเวลาเดินทาง โดยคงจุดเริ่มต้นไว้','Reordered using travel time. First stop kept fixed.') :
            word('คงลำดับเดิมไว้ ระบบไม่พบลำดับที่ใช้เวลาน้อยกว่า','Kept the original order. No faster order was found.');
        draw();
        try {
          mapStatus.textContent=word('กำลังโหลดแผนที่…','Loading map…');
          const L=await window.TourismMap.loadLeaflet();
          if (run!==sequence || !root.isConnected) return;
          map?.remove(); markers.clear(); mapNode.hidden=false;
          placeholder.hidden=true;
          map=L.map(mapNode,{scrollWheelZoom:false}); window.TourismMap.addTiles(L,map,mapStatus);
          const line=L.geoJSON(result.geometry,{style:{color:'#176B70',weight:5,className:'travel-route-line'}}).addTo(map);
          ordered.forEach((item,i)=>{
          const marker=L.marker(roadPoint(item),{title:item.name,icon:L.divIcon({className:'route-number',html:String(i+1),iconSize:[30,30]})}).addTo(map).bindTooltip(el('span',item.name));
            marker.on('click',()=>highlight(item.key));
            markers.set(item.key,marker);
          });
          map.fitBounds(line.getBounds(),{padding:[20,20],animate:false});
          mapStats.textContent=result.distance.toFixed(1)+' km · '+Math.round(result.duration)+word(' นาที',' min')+' · '+ordered.length+word(' จุดแวะ',' stops');
          mapStats.hidden=false;
          mapStopList.replaceChildren(...ordered.map(item=>el('li',item.name)));
          expandMap.hidden=false;
        } catch {
          if(run!==sequence || !root.isConnected)return;
          map?.remove(); map=null; markers.clear(); mapNode.hidden=expandMap.hidden=mapStats.hidden=true;placeholder.hidden=false;
          mapStatus.textContent=word('โหลดแผนที่ไม่ได้ ยังดูระยะทางและรายการจุดแวะได้','Map unavailable. Distance and stops are still available.');
        }
      } catch {
        if (run===sequence && root.isConnected) status.textContent=word('บริการเส้นทางไม่ตอบกลับ จุดแวะยังอยู่ กดคำนวณเพื่อลองอีกครั้ง','Routing service unavailable. Your stops are preserved. Select Calculate to retry.');
      } finally { if(run===sequence && root.isConnected) draw(); }
    }
    const calculationLabel=()=>mode.value==='car'?word('คำนวณเส้นทางรถยนต์','Calculate driving route'):word('คำนวณเส้นทาง','Calculate route');
    const calculate=action(calculationLabel(),()=>calculateRoute(false),'btn-primary');
    mode.addEventListener('change',()=>{
      calculate.textContent=calculationLabel();
      change(state.stops);
    });
    const optimize=action(word('จัดลำดับให้เดินทางน้อยลง','Optimize stop order'),()=>calculateRoute(true));
    const add=action(word('เพิ่มจุดแวะ','Add stop'),()=>{
      if (!picker.value || state.stops.includes(picker.value) || state.stops.length>=10) {status.textContent=word('เลือกจุดใหม่ที่ยังไม่อยู่ในรายการ สูงสุด 10 จุด','Choose a new stop. Limit: ten stops.');return;}
      change([...state.stops,picker.value]);picker.value='';
    });
    const importTrip=action(word('นำเข้าจุดแวะจากแผนที่บันทึก','Import saved itinerary stops'),()=>{
      try {
        const trip=JSON.parse(storage.getItem('phatthalung_saved_route')||'null');
        const stops=trip?.days?.flatMap(day=>day.stops.map(({place})=>'#place/'+place.districtId+'/'+place.categoryId+'/'+place.id)).filter(key=>byKey.has(key));
        if(!stops?.length) throw Error();
        change([...new Set([...state.stops,...stops])].slice(0,10));
      } catch {status.textContent=word('ไม่พบแผนที่บันทึกไว้','No saved itinerary found.');}
    });
    controls.append(add,importTrip,calculate,optimize);
    const columns=el('div','','travel-columns route-layout'); const side=el('section','','travel-surface route-controls');
    const endLabel=el('label',word('คงจุดสุดท้ายเมื่อจัดลำดับ','Keep final stop fixed when optimizing'),'travel-check');endLabel.prepend(keepEnd);
    const stopPanel=el('details','','route-stop-panel');stopPanel.open=true;
    stopPanel.append(el('summary',word('ลำดับจุดแวะ','Stop order')),list);
    side.append(el('h2',word('จัดจุดแวะ','Build your route')),field(word('จุดแวะ (จุดแรกคือจุดเริ่มต้น)','Stops (first is the start)'),picker),field(word('รูปแบบการเดินทาง','Travel mode'),mode),endLabel,controls,status,stopPanel);
    const visual=el('section','','route-visual');
    const mapHeader=el('div','','route-map-header');
    mapHeader.append(el('h2',word('แผนที่เส้นทาง','Route map')),expandMap);
    visual.append(mapHeader,inlineMap,summary,mapStatus,link(word('เส้นทางจาก FOSSGIS / OpenStreetMap','Routing by FOSSGIS / OpenStreetMap'),'https://map.project-osrm.org/about.html'),link(word('แก้ไขข้อมูลแผนที่','Fix the map'),'https://www.openstreetmap.org/fixthemap'),mapDialog);
    columns.append(side,visual); root.append(columns);
    if(state.distance!==null&&state.drivingMinutes!==null) summary.append(el('h2',word('เส้นทางที่บันทึก','Saved road route')),
      el('p',state.distance.toFixed(1)+' km · '+Math.round(state.drivingMinutes)+' '+word('นาทีบนถนน','min en route')),
      link(word('ใช้ระยะทางในงบ','Use distance in budget'),'#budget'));
    draw();
  }
  function budgetPage(root) {
    const state=core.read(storage), form=el('form'), summary=el('section','','travel-summary');
    const mobileTotal=el('div','','budget-mobile-total');
    const mobileAmount=el('strong');
    mobileTotal.append(el('span',word('ยอดที่คำนวณได้','Known costs')),mobileAmount);
    const roadKm=state.routeMode==='car' ? state.distance : null;
    let useRouteDistance=state.budget.useRouteDistance ?? (state.budget.km==null);
    const mode=select([['fuel',word('คำนวณค่าน้ำมัน','Fuel calculation')],['manual',word('กรอกค่าเดินทางเอง','Manual transport cost')]]);
    const fields={}; const status=announce();
    const spec=[
      ['travelers','จำนวนคน','Travelers',1],['days','จำนวนวัน','Days',1],['km','ระยะทาง (กม.)','Distance (km)',roadKm ?? ''],
      ['efficiency','อัตราสิ้นเปลือง (กม./ลิตร)','Fuel economy (km/L)',''],['fuel','ราคาน้ำมัน (บาท/ลิตร)','Fuel price (THB/L)',''],
      ['transport','ค่าเดินทางรวม','Total transport',''],['lodging','ค่าที่พักรวม','Total accommodation',''],
      ['food','ค่าอาหารต่อคนต่อวัน','Food per person per day',''],['admission','ค่าเข้าชมต่อคนรวมทั้งทริป','Admission per person for the trip',''],
      ['misc','ค่าใช้จ่ายอื่นรวม','Other expenses',''],['target','งบเป้าหมายรวม','Total budget target',''],
    ];
    const fieldNodes={};
    mode.value=state.budget.mode==='manual'?'manual':'fuel';
    spec.forEach(([id,th,en,fallback])=>{
      const input=el('input');input.type='number';input.min=id==='travelers'||id==='days'?'1':'0';input.step=id==='travelers'||id==='days'?'1':'any';input.max='10000000';
      if(id==='efficiency')input.min='0.1';
      input.value=id==='km'&&useRouteDistance ? fallback : state.budget[id]??fallback;
      fields[id]=input; fieldNodes[id]=field(word(th,en),input);
    });
    const expenseGroup=(title,children,open=false)=>{
      const group=el('details','','budget-group');group.open=open;
      const content=el('div','','budget-fields');content.append(...children);
      group.append(el('summary',title),content);return group;
    };
    form.append(
      expenseGroup(word('รายละเอียดทริป','Trip details'),[fieldNodes.travelers,fieldNodes.days,fieldNodes.target],true),
      expenseGroup(word('การเดินทาง','Transportation'),[field(word('วิธีประมาณค่าเดินทาง','Transport estimate'),mode),fieldNodes.km,fieldNodes.efficiency,fieldNodes.fuel,fieldNodes.transport],true),
      expenseGroup(word('ที่พัก','Accommodation'),[fieldNodes.lodging]),
      expenseGroup(word('อาหาร','Food'),[fieldNodes.food]),
      expenseGroup(word('ค่าเข้าชม','Attractions'),[fieldNodes.admission]),
      expenseGroup(word('ค่าใช้จ่ายอื่น','Miscellaneous'),[fieldNodes.misc]),
    );
    for(const group of form.querySelectorAll('details')){
      if([...group.querySelectorAll('input')].some(input=>input.value!==''))group.open=true;
    }
    form.addEventListener('invalid',event=>{const group=event.target.closest('details');if(group)group.open=true;},true);
    function values(){return {mode:mode.value,...Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.validity.valid?input.value:'']))};}
    function update(){
      for(const id of ['km','efficiency','fuel']) fields[id].disabled=fields[id].parentElement.hidden=mode.value!=='fuel';
      fields.transport.disabled=fields.transport.parentElement.hidden=mode.value!=='manual';
      useLast.hidden=mode.value!=='fuel';
      const result=core.budget(values());
      mobileAmount.textContent=money(result.total);
      const wasOpen=summary.querySelector('details')?.open ?? false;
      summary.replaceChildren(icon('budget'),el('h2',word('ประมาณการค่าใช้จ่าย','Budget estimate')),el('strong',money(result.total)),el('p',money(result.perPerson)+' '+word('ต่อคน','per person')));
      const labels={transport:word('เดินทาง','Transport'),lodging:word('ที่พัก','Accommodation'),food:word('อาหาร','Food'),admission:word('ค่าเข้าชม','Admission'),misc:word('อื่น ๆ','Other')};
      const breakdown=el('details');breakdown.open=wasOpen;
      breakdown.append(el('summary',word('ดูค่าใช้จ่ายแยกตามหมวด','See cost breakdown')));
      const chart=el('div','','budget-chart');chart.setAttribute('aria-hidden','true');
      Object.entries(result.costs).forEach(([id,cost])=>{
        if(cost>0){const segment=el('span');segment.dataset.expense=id;segment.style.flexGrow=cost;chart.append(segment);}
        const row=el('p',labels[id]+' · '+(cost===null?word('ยังไม่ทราบ','Unknown'):money(cost)),'budget-cost');
        row.dataset.expense=id;breakdown.append(row);
      });
      if(chart.children.length)summary.append(chart);
      summary.append(breakdown);
      if(result.incomplete) summary.append(el('p',word('ยอดยังไม่ครบ ไม่รวมรายการที่เว้นว่าง กรอก 0 หากไม่มีค่าใช้จ่าย','Subtotal excludes unknown amounts. Enter zero for costs that do not apply.')));
      if(result.target!==null) {
        const progress=el('progress');progress.max=result.target || 1;progress.value=result.total;
        progress.setAttribute('aria-label',word('ยอดที่ทราบเทียบงบเป้าหมาย','Known costs against target budget'));
        summary.append(progress,el('p',result.total>result.target?word('เกินงบ ','Over budget ')+money(result.total-result.target):word('งบที่เหลือจากยอดที่ทราบ ','Remaining against known costs ')+money(result.target-result.total)));
      }
    }
    form.addEventListener('input',event=>{if(event.target===fields.km)useRouteDistance=false;update();});form.addEventListener('submit',event=>event.preventDefault());
    form.append(el('p',word('ค่าน้ำมันไม่รวมค่าจอดรถ ทางด่วน หรือการสึกหรอ เว้นแต่กรอกในค่าใช้จ่ายอื่น','Fuel excludes parking, tolls and wear unless entered under other expenses.')));
    const useLast=action(word('ใช้ระยะทางจากเส้นทางล่าสุด','Use last road distance'),()=>{if(roadKm!==null){useRouteDistance=true;fields.km.value=roadKm;update();status.textContent=word('ใช้ระยะทางรถยนต์ล่าสุดแล้ว','Using the latest driving distance.');}else status.textContent=word('ยังไม่มีระยะทางรถยนต์ที่คำนวณไว้','No calculated driving distance yet.');});
    const reset=el('dialog','','travel-confirm');
    const resetTitle=el('h2',word('ล้างค่าที่กรอกไว้','Reset the current inputs?'));resetTitle.id='budget-reset-title';
    reset.setAttribute('aria-labelledby',resetTitle.id);
    const resetButton=action(word('ล้างค่า','Reset inputs'),()=>reset.showModal());
    const resetActions=el('div','','travel-actions');
    resetActions.append(action(word('ยกเลิก','Cancel'),()=>reset.close()),action(word('ยืนยันล้างค่า','Confirm reset'),()=>{
      spec.forEach(([id,,,fallback])=>fields[id].value=fallback);useRouteDistance=true;mode.value='fuel';update();reset.close();
      status.textContent=word('คืนค่าเริ่มต้นแล้ว กดบันทึกเพื่อเก็บค่าใหม่','Defaults restored. Save to keep these values.');
    },'btn-primary'));
    reset.append(resetTitle,el('p',word('งบที่บันทึกไว้จะเปลี่ยนเมื่อกดบันทึกอีกครั้ง','The saved budget changes when you save again.')),resetActions);
    const controls=el('div','','travel-actions');
    controls.append(useLast,action(word('บันทึกงบในแผน','Save trip budget'),()=>{if(!form.reportValidity())return;const budget={...values(),useRouteDistance};if(useRouteDistance)delete budget.km;if(persist({...core.read(storage),budget},status))status.textContent=word('บันทึกงบแล้ว','Budget saved.');},'btn-primary'),resetButton);
    form.append(controls,status,reset);
    const cols=el('div','','travel-columns budget-layout');cols.append(form,summary);root.append(mobileTotal,cols);update();
  }
  function passport(root,places) {
    const state=core.read(storage), status=announce(), list=el('div','','travel-list');
    const cover=el('section','','passport-cover');
    const recent=el('div','','passport-recent');
    const dates=new Intl.DateTimeFormat(word('th-TH','en-GB'),{dateStyle:'medium',timeZone:'Asia/Bangkok'});
    const pick=select([['',word('เลือกสถานที่','Select destination')],...places.map(item=>[item.key,item.name+' · '+item.districtName])]);
    function stamp(item){
      const collected=state.visited.includes(item.key);
      const card=el('li','','passport-stamp');card.dataset.collected=String(collected);
      card.append(icon(item.category==='attractions'?'districts':'passport'),link(item.name,item.key),el('small',item.districtName),
        el('small',collected?word('สะสมแล้ว','Collected'):word('ยังไม่ได้สะสม','Uncollected')));
      const date=state.visitDates?.[item.key];
      if(date){const time=el('time',dates.format(new Date(date)));time.dateTime=date;card.append(time);}
      return card;
    }
    function draw(){
      const groups=core.progress(places,state.visited);
      const counts=Object.values(groups);
      const visited=counts.reduce((sum,g)=>sum+g.visited,0);
      const metrics=el('dl','','passport-metrics');
      for(const [label,value] of [[word('สถานที่ที่ไปแล้ว','Places visited'),visited],[word('อำเภอที่สำรวจ','Districts explored'),counts.filter(g=>g.visited).length],[word('ชุดที่สะสมครบ','Collections completed'),counts.filter(g=>g.visited===g.total).length]]){
        const metric=el('div');metric.append(el('dt',label),el('dd',String(value)));metrics.append(metric);
      }
      const ring=el('div','','passport-ring');ring.style.setProperty('--progress',100*visited/Math.max(1,places.length)+'%');
      ring.append(el('strong',visited+' / '+places.length));
      const coverCopy=el('div');coverCopy.append(el('p','NORATALUNG / PHATTHALUNG','travel-eyebrow'),el('h2',word('บันทึกการเดินทาง','My Phatthalung Passport')),metrics);
      cover.replaceChildren(coverCopy,ring);
      const latest=[...state.visited].reverse().map(key=>places.find(item=>item.key===key)).filter(Boolean).slice(0,3);
      const recentList=el('ul','','passport-stamps');recentList.append(...latest.map(stamp));
      recent.replaceChildren(el('h2',word('ตราประทับล่าสุด','Recent stamps')),latest.length?recentList:el('p',word('เลือกสถานที่ที่คุณเคยไปเพื่อเพิ่มตราแรก','Choose a place you have visited to collect your first stamp.')));
      const expanded=new Set([...list.querySelectorAll('details[open]')].map(group=>group.dataset.district));
      list.replaceChildren(...Object.entries(groups).map(([district,group])=>{
        const card=el('details','','travel-card travel-stamp');card.dataset.district=district;card.open=expanded.has(district);
        const record=window.PHATTHALUNG_DATA.getDistrict(district);
        const heading=el('summary');heading.append(el('strong',word(record.name,record.nameEn)),el('span',group.visited+' / '+group.total));
        card.append(heading);
        if(group.visited===group.total) card.append(el('p',word('สะสมครบทั้งอำเภอ','District collection complete'),'travel-complete'));
        else card.append(el('p',word('เหลืออีก ','Remaining: ')+(group.total-group.visited)));
        const track=el('progress');track.max=group.total;track.value=group.visited;track.setAttribute('aria-label',word(record.name,record.nameEn));card.append(track);
        const stamps=el('ul','','passport-stamps');
        stamps.append(...places.filter(item=>item.district===district).map(stamp));card.append(stamps);
        return card;
      }));
      status.textContent=word('ไปแล้ว ', 'Visited ')+Object.values(groups).reduce((sum,g)=>sum+g.visited,0)+word(' แห่งในคู่มือ',' catalog places');
    }
    const reset=el('details');reset.append(el('summary',word('ล้างข้อมูลพาสปอร์ต','Reset passport')),el('p',word('ยืนยันเพื่อลบประวัติการไปเที่ยวในเบราว์เซอร์นี้','Confirm to clear visits in this browser.')));
    reset.append(action(word('ยืนยันการล้าง','Confirm reset'),()=>{const next={...core.read(storage),visited:[],visitDates:{}};if(persist(next,status)){Object.assign(state,next);draw();reset.open=false;reset.querySelector('summary').focus();}}));
    const download=action(word('ส่งออกพาสปอร์ต','Export passport'),()=>{
      const blob=new Blob([JSON.stringify({version:1,visited:state.visited,visitDates:state.visitDates || {}},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob);const anchor=link('',url);anchor.download='noratalung-passport.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    const toolbar=el('div','','travel-toolbar passport-toolbar');
    const actions=el('div','','travel-actions');
    actions.append(action(word('สลับสถานะไปแล้ว','Toggle visited'),()=>{if(!pick.value)return;const next=core.toggleVisit(core.read(storage),pick.value);if(persist(next,status)){Object.assign(state,next);draw();}},'btn-primary'),download);
    toolbar.append(field(word('สถานที่ที่ไปแล้ว','Visited destination'),pick),actions);
    const collectionTitle=el('h2',word('ชุดสะสมรายอำเภอ','District collections'));
    root.append(cover,el('p',word('บันทึกการไปเที่ยวด้วยตนเอง ข้อมูลเก็บในเบราว์เซอร์นี้','Self-reported visits are stored in this browser.'),'passport-note'),toolbar,reset,status,recent,collectionTitle,list);
    draw();
  }
  function concierge(root,places) {
    const history=el('div','','travel-conversation');history.setAttribute('role','log');
    history.setAttribute('aria-label',word('บทสนทนา','Conversation'));
    const greeting=el('div',word('สวัสดีครับ ลองถามถึงสถานที่ อำเภอ หรือบรรยากาศที่คุณอยากไป','Hello! Ask about a place, a district, or the kind of trip you are looking for.'),'chat-assistant');
    history.append(greeting);
    const status=announce(), input=el('input');input.required=true;input.maxLength=180;
    const form=el('form','','travel-actions'); const submit=el('button',word('ค้นหาในคู่มือ','Search guide'),'btn-primary');submit.type='submit';
    const processing=el('p',word('กำลังค้นในคู่มือ…','Searching the guide…'),'chat-processing');
    processing.hidden=true;processing.setAttribute('role','status');
    let lastQuery='';
    let frame;
    const queue=[];
    cleanup=()=>cancelAnimationFrame(frame);
    function search(query){
      lastQuery=query;
      queue.push(query);
      processing.hidden=false;
      history.setAttribute('aria-busy','true');
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=undefined;
        for(const entry of queue.splice(0))renderResults(entry);
        processing.hidden=true;history.removeAttribute('aria-busy');
      });
    }
    function renderResults(query){
      const source=normalize(query);
      const terms=source.split(/\s+/).filter(term=>term.length>2&&!/^[0-9,]+$/.test(term));
      const nature=/ธรรมชาติ|nature/.test(source), cafe=/คาเฟ่|cafe/.test(source), excludeCafe=/ไม่เน้นคาเฟ่|ไม่เอาคาเฟ่|no caf/.test(source);
      const free=/ประหยัด|budget|free/.test(source), itinerary=/จัดทริป|itinerary|[1-3]\s*day/.test(source);
      const ranked=places.map(item=>{
        const district=window.PHATTHALUNG_DATA.getDistrict(item.district);
        const searchable=normalize([item.name,item.place.name,item.place.nameEn,district?.name,district?.nameEn,item.place.tag,...(item.place.tags||[])].join(' '));
        const cafePlace=/คาเฟ่|caf[eé]/.test(searchable);
        let score=terms.reduce((sum,term)=>sum+Number(searchable.includes(term)),0);
        if ([item.place.name,item.place.nameEn].some(name=>name&&source.includes(normalize(name)))) score+=10;
        if ([district?.name,district?.nameEn].some(name=>name&&source.includes(normalize(name)))) score+=5;
        if(nature&&item.category==='attractions'&&/ธรรมชาติ|nature/.test(searchable)) score+=3;
        if(cafe&&!excludeCafe&&cafePlace) score+=3;
        if(free&&/^(ฟรี|free)$/i.test(String(item.place.price).trim()))score+=3;
        if(itinerary&&item.category==='attractions'&&point(item))score+=3;
        if(excludeCafe&&cafePlace) score=0;
        return {item,score};
      }).filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score).slice(0,4);
      const nearBottom=history.scrollHeight-history.clientHeight-history.scrollTop<96;
      const reply=el('section','','travel-chat-reply');
      reply.append(el('p',query,'travel-chat-message'));
      const answer=el('div','','chat-assistant');
      answer.append(el('p',ranked.length?word('ผลจากข้อมูลในคู่มือ เลือกเพิ่มจุดแวะเข้าแผนได้','Matches from the guide. Choose stops to add to your itinerary.'):word('ไม่พบจุดหมายที่ตรงกัน ลองชื่ออำเภอหรือสถานที่','No matches. Try a district or destination name.')));
      if(itinerary)answer.append(link(word('เปิดตัวจัดแผนและเลือกจำนวนวัน','Open the planner to choose the number of days'),'#planner'));
      const cards=el('div','','chat-destinations');ranked.forEach(({item})=>cards.append(placeRow(item,status)));
      answer.append(cards);reply.append(answer);
      if(history.children.length>=11) history.querySelector('.travel-chat-reply')?.remove();
      history.append(reply);
      if(nearBottom)history.scrollTop+=reply.getBoundingClientRect().top-history.getBoundingClientRect().top;
    }
    form.append(field(word('ถามชื่อสถานที่ อำเภอ หรือแนวเที่ยว','Ask for a place, district or interest'),input),submit);
    form.addEventListener('submit',event=>{event.preventDefault();const query=input.value.trim();if(query){search(query);input.value='';}});
    const layout=el('div','','concierge-layout');
    const sidebar=el('aside','','concierge-sidebar');
    sidebar.append(icon('concierge'),el('h2',word('เพื่อนร่วมทางพัทลุง','Your local travel companion')),
      el('p',word('ผู้ช่วยค้นจากคู่มือในเบราว์เซอร์','This assistant searches the destination guide in your browser.')),
      el('h3',word('ลองถามว่า','Try asking')));
    sidebar.append(
      action(word('จัดทริปพัทลุง 2 วัน','Plan a 2-day itinerary'),()=>search(word('จัดทริปพัทลุง 2 วัน','Plan a 2-day itinerary'))),
      action(word('อยากเที่ยวธรรมชาติ','Find nature spots'),()=>search(word('อยากเที่ยวธรรมชาติ','Find nature spots'))),
      action(word('ค้นหาทะเลน้อย','Find Thale Noi'),()=>search('ทะเลน้อย')),
      action(word('เที่ยวแบบประหยัด','Find budget-friendly places'),()=>search(word('เที่ยวแบบประหยัด','Find budget-friendly places'))));
    const chat=el('section','','concierge-chat');const chatTools=el('div','','chat-tools travel-actions');
    chatTools.append(el('h2',word('บทสนทนา','Conversation')),
      action(word('ลองคำถามล่าสุดอีกครั้ง','Retry last query'),()=>{if(lastQuery)search(lastQuery);}),
      action(word('ล้างบทสนทนา','Clear conversation'),()=>{
        lastQuery='';queue.length=0;
        history.querySelectorAll('.travel-chat-reply').forEach(reply=>reply.remove());input.focus();
      }));
    chat.append(chatTools,history,processing,form,status);layout.append(sidebar,chat);root.append(layout);
  }
  function weatherPage(root,places) {
    const candidates=places.filter(point);
    const byKey=new Map(places.map(place=>[place.key,place]));
    const input=select(candidates.map(item=>[item.key,item.name]));
    const day=el('input');day.type='date';
    let saved;try{saved=JSON.parse(storage.getItem('phatthalung_saved_route')||'null');}catch{}
    let tripDates=[];
    if(typeof saved?.startDate==='string' && /^\d{4}-\d\d-\d\d/.test(saved.startDate)) {
      const date=new Date(saved.startDate);
      if(Number.isFinite(date.valueOf()) && Array.isArray(saved.days)) {
        tripDates=saved.days.slice(0,3).map((_,index)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format(new Date(date.getTime()+index*86400000)));
      }
    }
    const results=el('div','','travel-list weather-results'), status=announce();let controller;
    const initial=emptyPanel('weather',word('ทริปนี้ฟ้าจะเป็นอย่างไร','What will the weather be like?'),
      word('เลือกจุดหมายและวันที่ หรือดูทุกวันในช่วงพยากรณ์','Choose a destination and date, or see all days in the forecast window.'));
    results.append(initial);
    cleanup=()=>controller?.abort();
    const load=action(word('ดูพยากรณ์','Get forecast'),async()=>{
      const item=candidates.find(place=>place.key===input.value);if(!item)return;
      controller?.abort();controller=new AbortController();
      load.disabled=true;results.replaceChildren(el('div','','weather-skeleton'));results.setAttribute('aria-busy','true');
      status.textContent=word('กำลังโหลดพยากรณ์…','Loading forecast…');
      try{
        const {daily,receivedAt}=await TravelServices.weather(point(item),controller.signal);
        if(!root.isConnected)return;
        const visible=daily.time.map((date,i)=>({date,i})).filter(({date})=>day.value?date===day.value:!tripDates.length||tripDates.includes(date));
        results.replaceChildren();
        status.textContent=visible.length?word('ดึงข้อมูลเมื่อ ','Retrieved ')+new Date(receivedAt).toLocaleString(word('th-TH','en-GB'),{timeZone:'Asia/Bangkok'})+' (ICT)':word('วันที่เลือกอยู่นอกช่วงพยากรณ์','The selected date is outside the forecast window.');
        const metric=(values,index,unit)=>Number.isFinite(values?.[index])?values[index]+unit:'—';
        const condition=code=>{
          if(code===0)return word('ฟ้าโปร่ง','Clear');
          if([1,2,3].includes(code))return word('มีเมฆ','Cloudy');
          if([45,48].includes(code))return word('มีหมอก','Fog');
          if([95,96,99].includes(code))return word('ฝนฟ้าคะนอง','Thunderstorms');
          if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code))return word('มีฝน','Rain');
          return word('ไม่มีคำอธิบายสภาพอากาศ','Weather description unavailable');
        };
        if(!visible.length)results.append(emptyPanel('weather',word('ไม่มีพยากรณ์สำหรับวันที่นี้','No forecast for these dates'),
          word('ช่วงที่ดูได้คือ ','Forecast window: ')+daily.time[0]+' – '+daily.time.at(-1)));
        const formatDate=new Intl.DateTimeFormat(word('th-TH','en-GB'),{dateStyle:'medium',timeZone:'Asia/Bangkok'});
        visible.forEach(({date,i},position)=>{
          const rain=daily.precipitation_probability_max?.[i];
          const card=el('article','','travel-card weather-card'+(position===0?' weather-lead':''));
          if(position===0&&window.DestinationMedia.photo(item.key.slice(7))){
            const setting=window.DestinationMedia.create(item.key.slice(7),item.name,word('จุดพยากรณ์','Forecast location'),{sizes:'45vw',decorative:true});
            setting.classList.add('weather-photo');card.append(setting);
          }
          const heading=el('div','','weather-card-heading');
          heading.append(icon(rain>=60?'rain':daily.weather_code?.[i]===0?'sun':'weather'));
          const when=el('div');if(position===0)when.append(el('p',item.name,'travel-eyebrow'));
          const dateHeading=el('h2');
          const dateValue=new Date(date+'T00:00:00+07:00');
          const time=el('time',Number.isFinite(dateValue.valueOf())?formatDate.format(dateValue):date);time.dateTime=date;
          dateHeading.append(time);when.append(dateHeading,el('p',condition(daily.weather_code?.[i])));heading.append(when);
          const conditions=el('div','','weather-metrics');
          conditions.append(el('span',word('โอกาสฝน ','Rain ') + metric(daily.precipitation_probability_max,i,'%')),
            el('span',word('ปริมาณฝน ','Precipitation ') + metric(daily.precipitation_sum,i,' mm')),
            el('span',word('ลม ','Wind ') + metric(daily.wind_speed_10m_max,i,' km/h')));
          card.append(heading,el('p',metric(daily.temperature_2m_min,i,' °C')+' – '+metric(daily.temperature_2m_max,i,' °C'),'weather-temperature'),conditions);
          if(core.weatherAdvice(rain)==='wet') {
            card.append(el('p',word('ฝนมีโอกาสสูง ตรวจสอบสภาพอากาศก่อนออกเดินทาง และพิจารณากิจกรรมในร่ม','High rain probability. Check conditions and consider indoor activities.')));
            const indoor=places.filter(p=>p.district===item.district&&/พิพิธภัณฑ์|museum/i.test(p.place.name+' '+p.place.nameEn));
            indoor.slice(0,2).forEach(alternative=>card.append(link(alternative.name,alternative.key)));
            if(!indoor.length)card.append(el('p',word('คู่มือยังไม่มีตัวเลือกในร่มที่ยืนยันได้ในอำเภอนี้','The guide has no confirmed indoor alternative in this district.')));
            const tripDay=saved?.days?.[tripDates.indexOf(date)];
            const outdoors=Array.isArray(tripDay?.stops)?tripDay.stops.findIndex(stop=>{
              const place=stop?.place;
              if(place?.districtId!==item.district)return false;
              const record=byKey.get('#place/'+place.districtId+'/'+place.categoryId+'/'+place.id);
              return /nature|adventure|ธรรมชาติ/.test((record?.place.tags||[]).join(' '));
            }) : -1;
            if(outdoors>=0){
              const alternatives=places.filter(p=>p.district===item.district&&p.category==='attractions'&&!tripDay.stops.some(stop=>String(stop.place?.id)===String(p.place.id)&&stop.place?.districtId===p.district&&stop.place?.categoryId===p.category));
              const oldStop=tripDay.stops[outdoors].place;
              const oldKey='#place/'+oldStop.districtId+'/'+oldStop.categoryId+'/'+oldStop.id;
              card.append(el('p',word('จุดกลางแจ้งในแผน: ','Outdoor stop in itinerary: ')+byKey.get(oldKey).name));
              if(!alternatives.length){results.append(card);return;}
              const replacement=select([['',word('เลือกจุดทดแทนเอง','Choose a replacement')],...alternatives.map(place=>[place.key,place.name])]);
              const applyReplacement=action(word('ใช้แทนจุดเที่ยวกลางแจ้ง','Replace an outdoor stop'),()=>{
                const alternative=alternatives.find(place=>place.key===replacement.value);
                if(!alternative){replacement.focus();return;}
                try{
                  const state=core.read(storage);
                  const latest=JSON.parse(storage.getItem('phatthalung_saved_route')||'null');
                  const active=latest?.days?.[tripDates.indexOf(date)]?.stops?.[outdoors];
                  if(latest?.startDate!==saved.startDate || !active?.place || '#place/'+active.place.districtId+'/'+active.place.categoryId+'/'+active.place.id!==oldKey){
                    status.textContent=word('แผนเปลี่ยนแล้ว โหลดหน้านี้ใหม่ก่อนแก้ไข','The itinerary changed. Reload this page before editing.');
                    return;
                  }
                  active.place={id:alternative.place.id,districtId:alternative.district,categoryId:alternative.category};
                  storage.setItem('phatthalung_saved_route',JSON.stringify(latest));
                  saved=latest;
                  if(state.stops.includes(oldKey)){
                    state.stops=[...new Set(state.stops.map(key=>key===oldKey?alternative.key:key))];
                    if(!persist(core.invalidateRoute(state),status))return;
                  }
                  replacement.disabled=applyReplacement.disabled=true;
                  status.textContent=word('อัปเดตจุดแวะแล้ว เปิดแผนที่บันทึกเพื่อดูงบที่คำนวณใหม่','Stop updated. Open the saved itinerary for the recalculated budget.');
                }catch{status.textContent=word('บันทึกแผนไม่ได้','Unable to save the itinerary.');}
              });
              card.append(field(word('จุดทดแทนที่คุณเลือก','Your replacement stop'),replacement),applyReplacement);
            }
          } else if(position===0&&Number.isFinite(rain)&&rain<30) {
            const outdoor=places.find(p=>p.district===item.district&&p.category==='attractions'&&/nature|ธรรมชาติ/.test((p.place.tags||[]).join(' ')));
            if(outdoor){const advice=el('div','','weather-advice');advice.append(el('p',word('โอกาสฝนต่ำในพยากรณ์นี้ ลองดูจุดเที่ยวธรรมชาติ','Low rain probability in this forecast. Consider a nature stop.')),link(outdoor.name,outdoor.key));card.append(advice);}
          }
          results.append(card);
        });
      }catch{
        if(!root.isConnected)return;
        status.textContent=word('โหลดพยากรณ์ไม่ได้ กดลองอีกครั้งได้','Forecast unavailable. Select Get forecast to retry.');
        const error=emptyPanel('weather',word('พยากรณ์ยังไม่พร้อม','Forecast temporarily unavailable'),word('ตรวจการเชื่อมต่อแล้วลองอีกครั้ง','Check your connection and try again.'));
        error.append(action(word('ลองอีกครั้ง','Retry'),()=>load.click()));results.replaceChildren(error);
      }
      finally{load.disabled=false;results.removeAttribute('aria-busy');}
    },'btn-primary');
    const toolbar=el('div','','travel-toolbar weather-toolbar');
    toolbar.append(field(word('จุดพยากรณ์','Forecast location'),input),field(word('วันที่ (เลือกได้)','Date (optional)'),day),load);
    const notes=el('div','','weather-notes');notes.append(el('p',tripDates.length?word('ใช้ช่วงวันที่ของแผนที่บันทึกไว้','Using dates from your saved itinerary.') : word('พยากรณ์ตามเวลาไทย','Forecast in Thailand local time.')),link(word('กลับไปปรับแผน','Edit itinerary'),'#planner'),link('Open-Meteo','https://open-meteo.com/'));
    root.append(toolbar,status,results,notes);
  }
  async function districts(root,places) {
    const districts=window.PHATTHALUNG_DATA.districts;
    const picker=select([['',word('เลือกอำเภอ','Choose a district')],...districts.map(d=>[d.id,word(d.name,d.nameEn)])]);
    const search=el('input');search.type='search';
    const options=el('div','','district-options');
    const counts=new Map(districts.map(d=>[d.id,places.filter(place=>place.district===d.id).length]));
    const details=el('section','','travel-list'), mapNode=el('div','','travel-map'), status=announce();
    const mapStatus=announce();
    const columns=el('div','','travel-columns districts-layout');
    const side=el('div','','district-sidebar travel-surface');
    const featured=el('details','','district-featured');featured.open=true;
    featured.append(el('summary',word('ข้อมูลและที่เที่ยวแนะนำ','District highlights')),details);
    side.append(field(word('ค้นหาอำเภอ','Search districts'),search),field(word('อำเภอ','District'),picker),options,featured,status);
    const geography=el('section','','district-map-panel');
    geography.append(el('h2',word('ขอบเขตอำเภอ','District boundaries')),mapNode,mapStatus,
      link('geoBoundaries · Royal Thai Survey Department / OCHA ROAP · CC BY 3.0 IGO','https://www.geoboundaries.org/api/current/gbOpen/THA/ADM2/'),
      link(word('แก้ไขข้อมูลแผนที่','Report a map issue'),'https://www.openstreetmap.org/fixthemap'));
    columns.append(side,geography);root.append(columns);
    let shapes, map;
    function drawOptions(){
      const matching=districts.filter(d=>normalize(d.name+' '+d.nameEn).includes(normalize(search.value)));
      options.replaceChildren(...matching.map(d=>{
        const button=action(word(d.name,d.nameEn),()=>choose(d.id,true),'district-option');
        button.dataset.districtOption=d.id;
        button.append(el('small',String(counts.get(d.id))));
        button.setAttribute('aria-pressed',String(d.id===picker.value));return button;
      }));
      if(!matching.length)options.append(el('p',word('ไม่พบอำเภอที่ตรงกัน','No matching districts.')));
    }
    function choose(id,zoom=false){
      picker.value=id;details.replaceChildren();
      options.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.districtOption===id)));
      const record=districts.find(d=>d.id===id);
      const matches=places.filter(item=>item.district===id);
      if(record){
        const lead=el('div','','district-lead');
        lead.append(el('h3',word(record.name,record.nameEn)),el('p',matches.length+word(' สถานที่ในคู่มือ',' catalog places')),link(word('ดูสถานที่ทั้งหมดในอำเภอ','Browse all places in this district'),'#explore/'+id));
        details.append(lead);
        matches.filter(item=>item.category==='attractions').slice(0,4).forEach(item=>details.append(placeRow(item,status)));
      } else details.append(el('p',word('เลือกอำเภอจากแผนที่หรือรายการ','Choose a district from the map or list.')));
      shapes?.eachLayer(layer=>{
        const selected=layer.feature.properties.district===id;
        layer.setStyle({weight:selected ? 3 : 1,fillOpacity:selected ? .42 : .13,color:selected?'#176B70':'#102C3B'});
        if(selected&&zoom)map.fitBounds(layer.getBounds(),{padding:[28,28],maxZoom:12,animate:false});
      });
    }
    search.addEventListener('input',drawOptions);
    picker.addEventListener('change',()=>choose(picker.value,true));choose(window.Router.state.districtId || '');drawOptions();
    try{
      if(!window.NolaDistrictBoundaries) await new Promise((resolve,reject)=>{const script=el('script');script.src='district-boundaries.js';script.onload=resolve;script.onerror=reject;document.head.append(script);});
      const L=await window.TourismMap.loadLeaflet();
      if(!root.isConnected)return;
      map=L.map(mapNode,{scrollWheelZoom:false});window.TourismMap.addTiles(L,map,mapStatus);
      cleanup=()=>map.remove();
      shapes=L.geoJSON(window.NolaDistrictBoundaries,{style:{color:'#102f3c',weight:1,fillColor:'#137c80',fillOpacity:.13},onEachFeature(feature,layer){
        const id=feature.properties.district,d=districts.find(d=>d.id===id);
        layer.bindTooltip(el('span',word(d.name,d.nameEn)));
        layer.on('click',()=>choose(id,true));
        layer.on('mouseover',()=>layer.setStyle({fillOpacity:.32}));
        layer.on('mouseout',()=>layer.setStyle({fillOpacity:picker.value===id ? .42 : .13}));
      }}).addTo(map);
      map.fitBounds(shapes.getBounds(),{padding:[12,12],animate:false});choose(picker.value);
    }catch{mapNode.hidden=true;status.textContent=word('โหลดแผนที่ไม่ได้ ยังเลือกอำเภอจากรายการได้','Map unavailable. Use the district list.');}
  }
  const pages={wishlist,route:routePage,budget:budgetPage,passport,concierge,weather:weatherPage,districts};
  function enhance(root,view) {
    if(root.dataset.travelReady||!pages[view])return;
    root.dataset.travelReady='true';root.dataset.tool=view;root.classList.add('travel-workspace');
    const intros={
      wishlist:['เก็บจุดหมายที่อยากไป แล้วเปลี่ยนเป็นทริปในแบบของคุณ','Save the places you want to visit and turn them into a trip of your own.'],
      route:['เรียงจุดแวะ แล้วดูระยะทางจริงตามรูปแบบการเดินทาง','Arrange your stops and see road distance for your travel mode.'],
      budget:['วางงบตามค่าใช้จ่ายของคุณ แล้วดูยอดรวมก่อนออกเดินทาง','Enter your costs and see how they add up before you leave.'],
      districts:['สำรวจพัทลุงผ่านขอบเขตจริงของทั้ง 11 อำเภอ','Explore Phatthalung through the boundaries of its 11 districts.'],
      passport:['สะสมตราประทับจากสถานที่ที่คุณไปเยือน','Collect stamps from places you have visited.'],
      weather:['ดูฟ้าฝนก่อนออกเดินทาง แล้วปรับแผนให้เข้ากับวันเที่ยว','Check the forecast and adjust your plans before you head out.'],
      concierge:['ค้นจุดหมายจากคู่มือพัทลุงด้วยชื่อสถานที่ อำเภอ หรือแนวเที่ยว','Find places in the Phatthalung guide by name, district, or interest.'],
    };
    const heading=root.querySelector('h1');
    heading?.after(el('p',word(...intros[view]),'travel-intro'));
    const tabs=el('nav','','travel-actions travel-tabs');tabs.setAttribute('aria-label',word('เครื่องมือท่องเที่ยว','Travel tools'));
    for(const [key,th,en] of [['wishlist','ที่บันทึก','Wishlist'],['route','เส้นทาง','Route'],['budget','งบ','Budget'],['districts','อำเภอ','Districts'],['passport','พาสปอร์ต','Passport'],['weather','อากาศ','Weather'],['concierge','ผู้ช่วย','Concierge']]){
      const tab=link(word(th,en),'#'+key);tab.prepend(icon(key));if(view===key)tab.setAttribute('aria-current','page');tabs.append(tab);
    }
    const active=tabs.querySelector('[aria-current]');
    const mobileTools=el('details','','travel-tool-picker');
    const toolSummary=el('summary');
    const toolLabel=el('span',word('เครื่องมือเที่ยว','Travel tools'),'travel-picker-label');
    const currentTool=el('strong',active.textContent);
    toolSummary.append(icon(view),toolLabel,currentTool);
    const toolLinks=tabs.cloneNode(true);toolLinks.className='travel-tool-options';
    mobileTools.append(toolSummary,toolLinks);
    root.append(tabs,mobileTools);pages[view](root,catalog());
    if(active.offsetLeft+active.offsetWidth>tabs.clientWidth)tabs.scrollLeft=active.offsetLeft-5;
  }
  function attachBookmarks(root) {
    root.querySelectorAll('.discovery__results li,.featured-destinations__grid > a').forEach(item=>{
      if(item.dataset.travelSave)return;
      const anchor=item.matches('a')?item:item.querySelector('a');
      if(!anchor||!core.validId(anchor.hash))return;
      item.dataset.travelSave='true';
      const save=bookmark(anchor.hash);
      if(item===anchor){
        const wrap=el('div','','travel-feature-wrap');
        item.before(wrap);wrap.append(item,save);
      }else {
        const actions=el('div','','travel-actions cinematic-card-actions');
        const status=announce();
        actions.append(save,action(word('เพิ่มในเส้นทาง','Add to route'),()=>addRoute(anchor.hash,status)));
        item.append(actions,status);
      }
    });
    root.querySelectorAll('.cinematic-category-entry:not([data-travel-save])').forEach(entry=>{
      const key=entry.dataset.placeKey;
      if(!core.validId(key))return;
      entry.dataset.travelSave='true';
      const actions=el('div','','travel-actions cinematic-card-actions');
      const status=announce();
      actions.append(bookmark(key),action(word('เพิ่มในเส้นทาง','Add to route'),()=>addRoute(key,status)),link(word('ดูรายละเอียด','View details'),key));
      entry.append(actions,status);
    });
    const actions=root.querySelector('.place-detail__actions');
    const key=location.hash;
    if(actions&&!actions.querySelector('.travel-visit')&&core.validId(key)){
      const status=announce();
      const visit=action('',()=>{
        const state=core.toggleVisit(core.read(storage),key);
        if(persist(state,status)){sync();status.textContent=word('อัปเดตพาสปอร์ตแล้ว','Passport updated.');}
      });
      visit.classList.add('travel-visit');
      function sync(){
        const active=core.read(storage).visited.includes(key);
        visit.setAttribute('aria-pressed',String(active));visit.textContent=active?word('ไปแล้ว','Visited'):word('ทำเครื่องหมายว่าไปแล้ว','Mark visited');
      }
      sync();actions.append(action(word('เพิ่มในเส้นทางถนน','Add to road route'),()=>addRoute(key,status)),visit,link(word('เปิดพาสปอร์ต','Open passport'),'#passport'),status);
    }
  }
  function story(root) {
    const featured=root.querySelector('.featured-destinations');
    if(!featured||root.querySelector('.travel-story'))return;
    const section=el('section','','travel-story');
    const caption=el('div');
    caption.append(el('p',word('จากแรงบันดาลใจสู่แผนเที่ยว','From discovery to departure'),'catalog-kicker'),
      el('h2',word('ออกเดินทางในจังหวะของคุณ','Travel at your own pace')),
      el('p',word('เก็บจุดหมายที่ชอบ แล้วจัดเส้นทางและงบให้เข้ากับทริปของคุณ','Save your favorite places, then shape the route and budget around your trip.')),
      link(word('เปิดเครื่องมือเที่ยว','Open travel tools'),'#wishlist'));
    const photo=window.DestinationMedia.create('mueang/attractions/7',word('วังเจ้าเมืองพัทลุง','Wang Chao Mueang Phatthalung'),word('สถานที่ท่องเที่ยว','Attraction'),{sizes:'(max-width: 768px) 92vw, 52vw'});
    section.append(photo,caption);(root.querySelector('.edit-stories') || featured).after(section);
  }
  document.addEventListener('nola:wishlist',()=>document.querySelectorAll('[data-bookmark]').forEach(syncBookmark));
  window.TravelWorkspace={enhance,attachBookmarks,bookmark,story,unmount(){cleanup?.();cleanup=null;}};
})();
