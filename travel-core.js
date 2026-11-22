/* Pure calculations and a versioned local model shared by the travel tools. */
((root) => {
  const key = 'nolatalung_travel_v1';
  const routeRevision=2;
  const validId = value => typeof value === 'string' && /^#place\/[a-z-]+\/(attractions|restaurants|workshops|accommodations)\/[1-9][0-9]*$/.test(value);
  const ids = value => Array.isArray(value) ? [...new Set(value.filter(validId))] : [];
  function read(storage) {
    try {
      const saved = JSON.parse(storage.getItem(key) || '{}');
      const state={
        version: 1, stops: ids(saved?.stops).slice(0,10), visited: ids(saved?.visited),
        visitDates: Object.fromEntries(ids(saved?.visited).flatMap(id => {
          const date = saved?.visitDates?.[id];
          return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(date) && Number.isFinite(Date.parse(date)) ? [[id,date]] : [];
        })),
        budget: saved?.budget && typeof saved.budget === 'object' && !Array.isArray(saved.budget) ? saved.budget : {},
        distance: typeof saved?.distance === 'number' && Number.isFinite(saved.distance) && saved.distance >= 0 ? saved.distance : null,
        drivingMinutes: typeof saved?.drivingMinutes === 'number' && Number.isFinite(saved.drivingMinutes) && saved.drivingMinutes >= 0 ? saved.drivingMinutes : null,
        routeMode: ['car','bike','foot'].includes(saved?.routeMode) ? saved.routeMode : 'car',
        routeRevision,
      };
      return saved?.routeRevision!==routeRevision && state.stops.includes('#place/khuan-khanun/attractions/1') ? invalidateRoute(state) : state;
    } catch { return {version:1,stops:[],visited:[],budget:{},distance:null,drivingMinutes:null,routeMode:'car'}; }
  }
  function write(storage,state) {
    storage.setItem(key, JSON.stringify({...state,version:1,routeRevision,updatedAt:new Date().toISOString()}));
  }
  function toggleVisit(state,id) {
    const visitDates={...state.visitDates};
    if(state.visited.includes(id)){
      delete visitDates[id];
      return {...state,visited:state.visited.filter(key=>key!==id),visitDates};
    }
    visitDates[id]=new Date().toISOString();
    return {...state,visited:[...state.visited,id],visitDates};
  }
  function invalidateRoute(state) {
    const budget={...state.budget};
    if(budget.useRouteDistance===true || (budget.useRouteDistance!==false && state.distance!==null && number(budget.km)===state.distance)) delete budget.km;
    return {...state,budget,distance:null,drivingMinutes:null};
  }
  function readWishlist(storage) {
    try { return ids(JSON.parse(storage.getItem('nolatalung_saved_places_v1') || '[]')); } catch { return []; }
  }
  function toggleSaved(storage,id) {
    if (!validId(id)) throw new Error('Invalid destination');
    const saved = readWishlist(storage);
    const next = saved.includes(id) ? saved.filter(item => item !== id) : [...saved,id];
    storage.setItem('nolatalung_saved_places_v1',JSON.stringify(next));
    return next.includes(id);
  }
  function number(value) {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  function budget(values) {
    const travelers = Math.max(1,Math.floor(number(values.travelers) || 1));
    const days = Math.max(1,Math.floor(number(values.days) || 1));
    const km = number(values.km), efficiency = number(values.efficiency), fuel = number(values.fuel);
    const costs = {
      transport: values.mode === 'fuel' ? (km !== null && efficiency > 0 && fuel !== null ? km/efficiency*fuel : null) : number(values.transport),
      lodging:number(values.lodging), food:number(values.food), admission:number(values.admission), misc:number(values.misc),
    };
    if (costs.food !== null) costs.food *= travelers*days;
    if (costs.admission !== null) costs.admission *= travelers;
    Object.keys(costs).forEach(key=>{if(!Number.isFinite(costs[key]))costs[key]=null;});
    const total = Object.values(costs).reduce((sum,cost)=>sum+(cost ?? 0),0);
    return {costs,total,perPerson:total/travelers,incomplete:Object.values(costs).some(cost=>cost===null),target:number(values.target)};
  }
  function optimize(matrix, fixedEnd = false) {
    const n = matrix.length;
    if (!n) return [];
    const left = new Set(Array.from({length:n-1},(_,i)=>i+1).filter(i=>!fixedEnd || i!==n-1));
    const edge = (a,b) => Number.isFinite(matrix[a]?.[b]) ? matrix[a][b] : Infinity;
    const order = [0];
    while (left.size) {
      const last = order.at(-1);
      const next = [...left].sort((a,b)=>edge(last,a)-edge(last,b)||a-b)[0];
      order.push(next); left.delete(next);
    }
    if (fixedEnd && n>1) order.push(n-1);
    const cost = route => route.slice(1).reduce((sum,id,i)=>sum+edge(route[i],id),0);
    let best = cost(order);
    for (let start=1;start<n-1;start++) {
      for (let end=start+1;end<n-Number(fixedEnd);end++) {
        const candidate = [...order.slice(0,start),...order.slice(start,end+1).reverse(),...order.slice(end+1)];
        const score = cost(candidate);
        if (score < best) { order.splice(0,n,...candidate); best=score; }
      }
    }
    const original=Array.from({length:n},(_,i)=>i);
    return best < cost(original) ? order : original;
  }
  function progress(catalog,visited) {
    const visitedIds = new Set(ids(visited));
    return catalog.reduce((groups,place)=>{
      const group = groups[place.district] ||= {total:0,visited:0};
      group.total++; group.visited += Number(visitedIds.has(place.key));
      return groups;
    },Object.create(null));
  }
  const weatherAdvice = rain => Number.isFinite(rain) ? (rain>=60 ? 'wet' : 'normal') : 'unknown';
  const api = {read,write,toggleVisit,invalidateRoute,validId,readWishlist,toggleSaved,budget,optimize,progress,weatherAdvice};
  if (typeof module !== 'undefined') module.exports = api;
  else root.TravelCore = api;
})(globalThis);
