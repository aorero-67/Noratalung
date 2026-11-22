/* Geographic points are maintained separately from the legacy catalog coordinates. */
(() => {
  const locations = [
    { district: 'mueang', id: 1, point: [7.625, 100.091667], source: 'https://www.wikidata.org/wiki/Q6400447' },
    { district: 'mueang', id: 3, point: [7.620306, 100.080194], source: 'https://www.wikidata.org/wiki/Q30312858' },
    {
      district: 'khuan-khanun', id: 1,
      point: [7.78323, 100.15299], source: 'https://mapcarta.com/15562332',
      roadPoint: [7.776695, 100.123801], roadSource: 'https://www.lovethailand.org/travel/en/69-Phatthalung/4216-Thale-Noi.html',
      roadName: ['จุดเข้าชมฝั่งทะเลน้อย','Thale Noi visitor access'],
    },
  ];
  const word = (th, en) => document.documentElement.lang === 'en' ? en : th;
  const name = entry => word(entry.place.name, entry.place.nameEn || entry.place.name);
  const normalize=value=>value.normalize('NFKC').toLocaleLowerCase().trim();
  let instance;
  let library;
  let itinerary = null;
  const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  function addTiles(L, map, status) {
    // Local files cannot send the HTTP Referer required by the tile service.
    if (!/^https?:$/.test(location.protocol)) {
      if (status) status.textContent = word('เปิดเว็บผ่าน HTTP เพื่อโหลดภาพพื้นแผนที่','Open the site over HTTP to load the basemap.');
      return;
    }
    const tiles = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
    if (status) {
      let failed = false;
      tiles.on('loading', () => { failed = false; });
      tiles.on('tileerror', () => { failed = true; });
      tiles.on('load', () => {
        status.textContent = failed ? word('ภาพพื้นแผนที่โหลดไม่ครบ แต่ยังใช้หมุดและรายการได้','Some map tiles are unavailable. Pins and lists still work.') : '';
      });
    }
    return tiles.addTo(map);
  }
  function savedItinerary(){
    try {
      const trip=JSON.parse(localStorage.getItem('phatthalung_saved_route')||'null');
      if(!Array.isArray(trip?.days))return null;
      const places=trip.days.flatMap(day=>Array.isArray(day?.stops)?day.stops.map(stop=>stop?.place).filter(Boolean):[]);
      return places.length?{places}:null;
    }catch{return null;}
  }

  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (library) return library;
    const base = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet';
    library = Promise.all(['css', 'js'].map(extension => new Promise((resolve, reject) => {
      const asset = document.createElement(extension === 'css' ? 'link' : 'script');
      asset.crossOrigin = 'anonymous';
      if (extension === 'css') {
        asset.rel = 'stylesheet'; asset.href = `${base}.css`;
        asset.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
      } else {
        asset.src = `${base}.js`;
        asset.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
      }
      asset.onload = resolve;
      asset.onerror = () => { asset.remove(); reject(new Error('Map library unavailable')); };
      document.head.append(asset);
    }))).then(() => window.L).catch(error => { library = null; throw error; });
    return library;
  }

  function mount(root) {
    if (root.querySelector('.tourism-map-layout')) return;
    const data = window.PHATTHALUNG_DATA;
    const all = locations.map(entry => ({ ...entry, place: data.getPlaces(entry.district, 'attractions').find(p => p.id === entry.id) })).filter(entry => entry.place);
    const itineraryMode = window.Router.state.districtId === 'itinerary';
    const trip = itineraryMode ? itinerary || savedItinerary() : null;
    const entries = itineraryMode ? (trip ? all.filter(entry => trip.places.some(p => p.categoryId === 'attractions' && p.districtId === entry.district && String(p.id) === String(entry.id))) : []) : all;
    const layout = document.createElement('div'); layout.className = 'tourism-map-layout';
    root.classList.add('map-explorer');
    const panel = document.createElement('aside'); panel.className = 'tourism-map-panel';
    const search = document.createElement('input'); search.type = 'search'; search.placeholder = word('ค้นหาหมุดตามชื่อ','Search map points'); search.setAttribute('aria-label', search.placeholder);
    const district = document.createElement('select'); district.setAttribute('aria-label', word('กรองอำเภอ','Filter district'));
    district.add(new Option(word('ทุกอำเภอ','All districts'), ''));
    for (const id of new Set(entries.map(entry => entry.district))) {
      const d = data.getDistrict(id); district.add(new Option(word(d.name,d.nameEn || d.name), id));
    }
    if (entries.some(entry => entry.district === window.Router.state.districtId)) district.value = window.Router.state.districtId;
    const status = document.createElement('p'); status.setAttribute('role','status');
    const coverage = document.createElement('p'); coverage.className = 'tourism-map-coverage';
    coverage.textContent = word(`แผนที่นี้มี ${all.length} หมุดพร้อมแหล่งอ้างอิงพิกัด`, `This map has ${all.length} pins with sourced coordinates.`);
    if (trip) coverage.textContent = word(`แสดง ${entries.length} จาก ${trip.places.length} จุดแวะที่มีพิกัดอ้างอิง`, `Showing ${entries.length} of ${trip.places.length} stops with sourced coordinates.`);
    if(itineraryMode&&!trip) coverage.textContent=word('ไม่พบแผนเที่ยวที่บันทึกไว้','No saved itinerary was found.');
    const browse = document.createElement('a'); browse.href = itineraryMode ? '#map' : '#explore';
    browse.textContent = itineraryMode ? word('ดูหมุดทั้งหมด','Browse all map points') : word('ค้นหาทุกสถานที่ในคู่มือ','Search the full guide');
    coverage.append(' ',browse);
    const list = document.createElement('ul'); list.className = 'tourism-map-results';
    const mapNode = document.createElement('div'); mapNode.className = 'tourism-map-canvas'; mapNode.setAttribute('aria-label', word('แผนที่พัทลุง','Phatthalung map'));
    const mapStatus = document.createElement('p'); mapStatus.setAttribute('role','status');
    mapStatus.textContent = word('กำลังโหลดแผนที่…','Loading map…');
    const mapColumn = document.createElement('div'); mapColumn.append(mapStatus,mapNode);
    const fullscreen = document.createElement('dialog'); fullscreen.className = 'tourism-map-fullscreen';
    fullscreen.setAttribute('aria-label',word('แผนที่เต็มหน้าจอ','Fullscreen map'));
    const expand = document.createElement('button'); expand.type = 'button'; expand.className = 'btn-ghost map-expand';
    expand.textContent = word('แผนที่เต็มจอ','Fullscreen map');
    const close = document.createElement('button'); close.type = 'button'; close.className = 'btn-ghost map-collapse';
    close.textContent = word('ปิดแผนที่เต็มจอ','Close fullscreen map');
    fullscreen.append(close);
    const filters = document.createElement('div'); filters.className = 'tourism-map-filters'; filters.append(search,district);
    const sheet = document.createElement('details'); sheet.className = 'tourism-map-sheet'; sheet.open = true;
    const summary = document.createElement('summary'); summary.textContent = word('จุดหมายบนแผนที่','Destinations on map');
    const preview = document.createElement('div'); preview.className = 'tourism-map-preview';
    const mapHeader = document.createElement('div'); mapHeader.className='route-map-header';
    const heading = document.createElement('h2');heading.textContent=word('หมุดอ้างอิงในพัทลุง','Mapped places in Phatthalung');
    const report=document.createElement('a');report.href='https://www.openstreetmap.org/fixthemap';report.textContent=word('แก้ไขข้อมูลแผนที่','Report a map issue');
    mapHeader.append(heading,expand);
    sheet.append(summary,status,preview,list,report); panel.append(filters,sheet);
    layout.append(panel,mapColumn); root.append(mapHeader,coverage,layout,fullscreen);
    let layer;
    let map;
    let current;
    const markers = new Map();
    let cluster;
    expand.addEventListener('click', () => {
      fullscreen.append(layout);
      fullscreen.showModal();
      close.focus();
      map?.invalidateSize({pan:false});
    });
    close.addEventListener('click', () => fullscreen.close());
    fullscreen.addEventListener('close', () => {
      if (!root.isConnected) return;
      mapHeader.after(layout);
      map?.invalidateSize({pan:false});
      expand.focus();
    });

    function refreshCluster() {
      if (cluster) { cluster.remove(); cluster = null; }
      const points = [...markers.keys()];
      if (points.length < 2 || map.getZoom() >= 10) {
        markers.forEach(marker => marker.addTo(layer));
        return;
      }
      markers.forEach(marker => layer.removeLayer(marker));
      const bounds = window.L.latLngBounds(points.map(entry => entry.point));
      const icon = window.L.divIcon({className:'tourism-marker tourism-marker--cluster',iconSize:[32,32],html:String(points.length)});
      cluster = window.L.marker(bounds.getCenter(), {icon,title:word(`${points.length} จุด · ซูมเพื่อดูหมุด`,`${points.length} places · zoom to expand`)}).addTo(map);
      cluster.on('click', () => { map.setView(bounds.getCenter(),10,{animate:false}); });
    }

    function select(entry) {
      current = entry;
      list.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.key === `${entry.district}/${entry.id}`)));
      const title = document.createElement('h2'); title.textContent = name(entry);
      const description = document.createElement('p'); description.textContent = word(entry.place.description,entry.place.descriptionEn || entry.place.description);
      preview.replaceChildren(title,description);
      preview.prepend(window.DestinationMedia.create(window.DestinationMedia.key(entry.district,'attractions',entry.id),
        name(entry),word('สถานที่ท่องเที่ยว','Attraction'),{sizes:'(max-width: 600px) 90vw, 320px'}));
      markers.forEach((marker,item)=>marker.getElement()?.classList.toggle('tourism-marker--selected',item===entry));
      if (map) { map.setView(entry.point, Math.max(map.getZoom(),10),{animate:false}); markers.get(entry)?.openPopup(); }
    }

    function render() {
      const query = normalize(search.value);
      const found = entries.filter(entry => (!district.value || district.value === entry.district) && normalize([entry.place.name,entry.place.nameEn].join(' ')).includes(query));
      if (!found.includes(current)) { current = null; preview.replaceChildren(); }
      status.textContent = found.length ? word(`พบ ${found.length} จุดบนแผนที่`, `${found.length} map points`) : word('ไม่พบหมุด ลองเปลี่ยนคำค้นหรือตัวกรอง','No map points match these filters.');
      list.replaceChildren(); layer?.clearLayers(); markers.clear();
      found.forEach(entry => {
        const item = document.createElement('li');
        const button = document.createElement('button'); button.type = 'button'; button.textContent = name(entry); button.dataset.key = `${entry.district}/${entry.id}`; button.setAttribute('aria-pressed', String(current === entry));
        button.addEventListener('click', () => select(entry));
        const details = document.createElement('a'); details.href = `#place/${entry.district}/attractions/${entry.id}`; details.textContent = word('ดูรายละเอียด','View details');
        const source = document.createElement('a'); source.href = entry.source; source.textContent = word('ที่มาพิกัด','Coordinate source');
        const photo=window.DestinationMedia.create(window.DestinationMedia.key(entry.district,'attractions',entry.id),
          name(entry),word('สถานที่ท่องเที่ยว','Attraction'),{sizes:'100px',decorative:true});
        const actions=document.createElement('div');
        actions.append(button,details,source);item.append(photo,actions);list.append(item);
        if (layer) {
          const popup = document.createElement('div'); popup.className = 'tourism-map-popup';
          const heading = document.createElement('strong'); heading.textContent = name(entry);
          const plan = document.createElement('button'); plan.type = 'button'; plan.textContent = word('เพิ่มเข้าแผนเที่ยว','Add to itinerary');
          const feedback = document.createElement('p'); feedback.setAttribute('role','status');
          plan.addEventListener('click', () => {
            if (fullscreen.open) {
              fullscreen.close();
              fullscreen.addEventListener('close', () => requestPlan(), {once:true});
            } else requestPlan();
          });
          function requestPlan() {
            const result = window.TripPlanner.addRequestedStop(details.hash);
            if (result === 'full') feedback.textContent = word('เลือกจุดแวะล่วงหน้าได้สูงสุด 3 แห่ง','You can preselect up to three stops.');
            if (result === 'unavailable') feedback.textContent = word('เพิ่มจุดแวะไม่ได้','Unable to add this stop.');
          }
          popup.append(heading,details.cloneNode(true),plan,feedback);
          if (window.TravelWorkspace) popup.append(window.TravelWorkspace.bookmark(details.hash));
          const icon = window.L.divIcon({ className:'tourism-marker', iconSize:[24,24] });
          const marker = window.L.marker(entry.point, { title:name(entry), icon }).addTo(layer).bindPopup(popup,{autoPan:false});
          marker.on('click', () => select(entry)); markers.set(entry,marker);
        }
      });
      if (map && found.length) map.fitBounds(found.map(entry => entry.point), { padding:[36,36], maxZoom:12, animate:false });
      if (map) refreshCluster();
    }

    search.addEventListener('input',render); district.addEventListener('change',render); render();
    loadLeaflet().then(L => {
      if (!mapNode.isConnected) return;
      map = instance = L.map(mapNode, { scrollWheelZoom:false, zoomAnimation:false, fadeAnimation:false, markerZoomAnimation:false, inertia:false }).setView([7.65,100.04], 10);
      addTiles(L,map,mapStatus);
      layer = L.layerGroup().addTo(map); map.on('zoomend',refreshCluster); render();
    }).catch(() => {
      mapStatus.textContent = word('โหลดแผนที่ไม่ได้ เปิดรายละเอียดได้จากรายการ','Map unavailable. Open a destination from the list.');
      mapNode.hidden = true;
    });
  }

  window.TourismMap = {
    mount,
    loadLeaflet,
    addTiles,
    openItinerary(route) { itinerary = route; window.Router.navigate('map','itinerary'); },
    reference(place) {
      if (place.categoryId !== 'attractions') return undefined;
      return locations.find(entry => entry.district === place.districtId && String(entry.id) === String(place.id));
    },
    unmount() { instance?.remove(); instance = null; },
  };
})();
