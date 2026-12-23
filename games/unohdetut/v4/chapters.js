'use strict';
// Chapter one keeps its original local area keys for old saves. Later chapters
// register a factory, so looking up 100:metsa never builds chapters 2 through 99.
const Chapters=(()=>{
  const loaded=new Map([[1,{areas:{...AREAS},last:Q.LOPPU,spots:SPOTS,talk,heard,goals:GOAL,errands:ERRANDS,enemies:KIND}]]);
  const factories=new Map();
  const id=(n,local)=>n===1?local:n+':'+local;
  function get(n) {
    if (!loaded.has(n) && factories.has(n)) {
      const chapter=factories.get(n)();
      if(!chapter) return null;
      for(const [local,area] of Object.entries(chapter.areas)) {
        const link=to=>to && Object.hasOwn(chapter.areas,to)?id(n,to):null;
        AREAS[id(n,local)]={...area,chapter:n,theme:area.theme||local,
          north:link(area.north),south:link(area.south)};
      }
      Object.assign(KIND,chapter.enemies);
      loaded.set(n,chapter);
    }
    return loaded.get(n);
  }
  function area(key) {
    if(typeof key!=='string') return null;
    if(key.includes(':')) get(Number(key.split(':')[0]));
    return Object.hasOwn(AREAS,key)?AREAS[key]:null;
  }
  return {get,area,id,add:(n,factory)=>factories.set(n,factory)};
})();
if (typeof window==='undefined') globalThis.Chapters=Chapters;
