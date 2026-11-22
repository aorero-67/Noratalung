/* Network adapters. The public endpoints have no embedded credentials. */
(() => {
  const routeBase = 'https://routing.openstreetmap.de/routed-';
  const modes = new Set(['car','bike','foot']);
  const weatherBase = 'https://api.open-meteo.com/v1/forecast';
  let lastRouteRequest = 0;
  const forecasts = new Map();
  const validPoint = (point,latFirst=true) => Array.isArray(point) && point.length===2 && point.every(Number.isFinite) && Math.abs(point[latFirst?0:1])<=90 && Math.abs(point[latFirst?1:0])<=180;
  async function json(url,signal) {
    const timeout = AbortSignal.timeout(12000);
    const response = await fetch(url,{signal:signal ? AbortSignal.any([timeout,signal]) : timeout});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  function coordinates(points) {
    if (points.length<2 || points.length>10 || points.some(point=>!validPoint(point))) throw new Error('Invalid coordinates');
    return points.map(([lat,lng])=>`${lng},${lat}`).join(';');
  }
  async function road(service,points,params,signal,mode) {
    const path = coordinates(points);
    const now = Date.now();
    const due = Math.max(now,lastRouteRequest+1100);
    lastRouteRequest = due;
    if (due>now) await new Promise(resolve=>setTimeout(resolve,due-now));
    if (signal?.aborted) throw new DOMException('Cancelled','AbortError');
    const data = await json(`${routeBase}${mode}/${service}/v1/driving/${path}?${params}`,signal);
    if (data.code!=='Ok') throw new Error(data.code || 'Routing unavailable');
    return data;
  }
  async function route(points,shouldOptimize,signal,fixedEnd=false,mode='car') {
    if (!modes.has(mode)) throw new Error('Unsupported travel mode');
    let order = points.map((_,i)=>i);
    if (shouldOptimize && points.length>2) {
      const table = await road('table',points,'annotations=duration',signal,mode);
      if (!Array.isArray(table.durations) || table.durations.length!==points.length || table.durations.some(row=>!Array.isArray(row)||row.length!==points.length)) throw new Error('Invalid matrix');
      order = TravelCore.optimize(table.durations,fixedEnd);
    }
    const data = await road('route',order.map(i=>points[i]),'overview=full&geometries=geojson&steps=false',signal,mode);
    const best = data.routes?.[0];
    if (!best || !Number.isFinite(best.distance) || best.distance<0 || !Number.isFinite(best.duration) || best.duration<0 || best.geometry?.type!=='LineString' || !Array.isArray(best.geometry.coordinates) || best.geometry.coordinates.length<2 || !best.geometry.coordinates.every(point=>validPoint(point,false))) throw new Error('Invalid route');
    const waypoints=Array.isArray(data.waypoints) && data.waypoints.length===order.length && data.waypoints.every(item=>validPoint(item?.location,false)) ? data.waypoints : [];
    return {order,distance:best.distance/1000,duration:best.duration/60,geometry:best.geometry,waypoints,legs:Array.isArray(best.legs)?best.legs:[]};
  }
  async function weather(point,signal) {
    if(!validPoint(point))throw new Error('Invalid coordinates');
    const key = point.map(value=>value.toFixed(2)).join(',');
    const cached = forecasts.get(key);
    if (cached && Date.now()-cached.receivedAt<600000) return cached;
    const params = new URLSearchParams({latitude:point[0],longitude:point[1],timezone:'Asia/Bangkok',forecast_days:'7',daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max'});
    const data = await json(`${weatherBase}?${params}`,signal);
    if (!Array.isArray(data.daily?.time) || !data.daily.time.length) throw new Error('Invalid forecast');
    const forecast = {daily:data.daily,receivedAt:Date.now()};
    forecasts.set(key,forecast);
    return forecast;
  }
  window.TravelServices = {route,weather};
})();
