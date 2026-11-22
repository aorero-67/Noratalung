const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../travel-core');
const a = '#place/mueang/attractions/1';
const b = '#place/khuan-khanun/attractions/1';
const memory = () => {
  const records = new Map();
  return { getItem:key=>records.get(key), setItem:(key,value)=>records.set(key,value) };
};

test('legacy wishlist IDs survive reload, deduplicate and reject corrupt entries', () => {
  const storage=memory();
  storage.setItem('nolatalung_saved_places_v1',JSON.stringify([a,a,'bad']));
  assert.deepEqual(core.readWishlist(storage),[a]);
  assert.equal(core.toggleSaved(storage,b),true);
  assert.deepEqual(core.readWishlist(storage),[a,b]);
  assert.equal(core.toggleSaved(storage,a),false);
  storage.setItem('nolatalung_saved_places_v1','{');
  assert.deepEqual(core.readWishlist(storage),[]);
});
test('shared trip persistence tolerates corrupted data', () => {
  const storage=memory();
  storage.setItem('nolatalung_travel_v1','{');
  const state=core.read(storage);
  assert.deepEqual(state.stops,[]);
  core.write(storage,{...state,stops:[a,b,a],distance:42});
  assert.deepEqual(core.read(storage).stops,[a,b]);
  assert.equal(core.read(storage).distance,42);
});
test('changing the road route clears inherited distance and retains a manual override',()=>{
  const shared={distance:42,drivingMinutes:35,budget:{km:'42',fuel:'35'}};
  const changed=core.invalidateRoute(shared);
  assert.equal(changed.distance,null);
  assert.equal(changed.budget.km,undefined);
  assert.equal(changed.budget.fuel,'35');
  assert.equal(core.invalidateRoute({...shared,budget:{km:'42',useRouteDistance:false}}).budget.km,'42');
  assert.equal(core.validId('#place/khuan-khanun/attractions/undefined'),false);
});
test('fuel, food and admission use their defined cost bases; unknowns stay unknown', () => {
  const result=core.budget({mode:'fuel',km:'120',efficiency:'12',fuel:'35',travelers:'2',days:'3',food:'100',admission:'50',lodging:'0',misc:''});
  assert.equal(result.total,1050);
  assert.equal(result.perPerson,525);
  assert.equal(result.incomplete,true);
  assert.equal(core.budget({mode:'fuel',km:100,efficiency:0,fuel:35}).costs.transport,null);
});
test('road matrix optimization preserves fixed endpoints', () => {
  const matrix=[[0,9,2,99],[9,0,1,2],[2,1,0,9],[99,2,9,0]];
  assert.deepEqual(core.optimize(matrix,true),[0,2,1,3]);
  assert.deepEqual(core.optimize([]),[]);
  assert.deepEqual(core.optimize([[0,5,1],[1,0,1],[1,20,0]]),[0,1,2]);
});
test('passport counts only catalog IDs; weather handles missing data', () => {
  assert.deepEqual({...core.progress([{key:a,district:'mueang'},{key:b,district:'khuan-khanun'}],[a,a,'#place/mueang/attractions/99'])},{mueang:{total:1,visited:1},'khuan-khanun':{total:1,visited:0}});
  assert.equal(core.weatherAdvice(60),'wet');
  assert.equal(core.weatherAdvice(20),'normal');
  assert.equal(core.weatherAdvice(null),'unknown');
});
