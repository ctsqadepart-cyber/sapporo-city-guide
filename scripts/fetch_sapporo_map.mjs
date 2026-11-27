/* 以 OpenStreetMap API 更新一次性向量圖資快照。 */
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';

const directory=resolve(process.argv[2] || 'map-sources');
const selection=new Set(process.argv.slice(3));
const overpass='https://maps.mail.ru/osm/tools/overpass/api/interpreter';
const region='42.82,140.94,43.21,141.56';
const inner='42.96,141.19,43.165,141.52';
const selectors = [
  ['overview', `(way[highway~"^(motorway|trunk|primary|secondary)$"](${region});way[railway~"^(rail|tram)$"](${region});way[waterway~"^(river|canal)$"](${region});way[natural=coastline](43.14,140.82,43.28,141.55);)`],
  ['surface', `(way[natural=water](${region});rel[type=multipolygon][natural=water](${region});way[leisure~"^(park|garden|nature_reserve|golf_course)$"](${region});rel[type=multipolygon][leisure~"^(park|garden|nature_reserve)$"](${region});way[landuse=forest](${region});way[natural=wood](${region});)`],
  ['local-roads', `(way[highway~"^(tertiary|pedestrian|cycleway)$"](${region});way[highway=unclassified](${inner});)`]
];

// 中央商業區建物較密集，外區則以代表景點和區域中心作細部快照。
const areas={
 'central-west':[141.3225,43.043,141.3495,43.069],
 'central-east':[141.349,43.043,141.376,43.072],
 'maruyama':[141.297,43.038,141.326,43.062],
 'university':[141.330,43.067,141.359,43.091],
 'yurigahara':[141.351,43.126,141.385,43.142],
 'moere':[141.414,43.114,141.447,43.133],
 'kawashimo':[141.424,43.058,141.456,43.083],
 'shiroishi':[141.384,43.036,141.413,43.057],
 'atsubetsu':[141.465,43.027,141.510,43.047],
 'hiraoka':[141.441,42.991,141.465,43.010],
 'dome':[141.398,42.998,141.422,43.021],
 'hitsuji':[141.378,42.971,141.407,42.991],
 'makomanai':[141.327,42.980,141.366,43.005],
 'takino':[141.363,42.905,141.405,42.932],
 'jozankei':[141.148,42.955,141.181,42.983],
 'nishi':[141.267,43.071,141.310,43.095],
 'teine':[141.222,43.108,141.263,43.132],
 'maeda':[141.229,43.125,141.273,43.148],
 'teine-highland':[141.190,43.058,141.217,43.081]
};

async function save(file,url,valid,cap=24_000_000) {
  const target=join(directory,file);
  const exists=await readFile(target).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
  if(exists&&valid(exists)){ console.log('沿用快照 '+file); return; }
  const response=await fetch(url,{
    signal:AbortSignal.timeout(42000),redirect:'error',
    headers:{'User-Agent':'SapporoCityExplorer/1.0 (one-time static tourism map snapshot)'}
  });
  if(!response.ok) throw Object.assign(Error(file+'：HTTP '+response.status),{status:response.status});
  const reader=response.body.getReader();
  const chunks=[];
  let total=0;
  for(;;) {
    const {done,value}=await reader.read();
    if(done) break;
    total+=value.byteLength;
    if(total>cap) { await reader.cancel(); throw Error(file+'：圖資超過上限'); }
    chunks.push(value);
  }
  const bytes=Buffer.concat(chunks);
  if(!valid(bytes)) throw Error(file+'：資料格式不符或查詢超時');
  await writeFile(target,bytes);
  console.log(file+' '+total.toLocaleString()+' B');
}
const json=bytes=>{ try {const data=JSON.parse(bytes);return !data.remark&&Array.isArray(data.elements)&&data.elements.length>0;} catch {return false;} };
const xml=bytes=>bytes.toString('utf8',0,70).startsWith('<?xml')&&bytes.toString('utf8',Math.max(0,bytes.length-120)).includes('</osm>');
const selected=name=>!selection.size||selection.has(name);
await mkdir(directory,{recursive:true});

// 廣域查詢逐一執行，區域圖資另走 OSM 地圖介面，減少公共服務壓力。
const overviewTask=(async()=> {
  for(const [id,query] of selectors) {
    if(!selected(id))continue;
    try { await save(id+'.json',overpass+'?data='+encodeURIComponent('[out:json][timeout:31];'+query+';out geom;'),json); }
    catch(error) {console.error(error.message);process.exitCode=1;}
  }
})();
const pending=Object.entries(areas).filter(([id])=>selected(id)||selection.has('xml'));
async function saveArea(id,box,depth=0) {
  const [w,s,e,n]=box;
  try { await save(id+'.osm','https://www.openstreetmap.org/api/0.6/map?bbox='+box.join(','),xml); }
  catch(error) {
    // OSM API 不傳回超過 5 萬節點的街區，這時把同一方框拆成四塊。
    if(error.status!==400||depth>=2) throw error;
    const x=Number(((w+e)/2).toFixed(6)),y=Number(((s+n)/2).toFixed(6));
    const quadrants=[[w,s,x,y],[x,s,e,y],[w,y,x,n],[x,y,e,n]];
    for(const [index,quadrant] of quadrants.entries()) await saveArea(id+'-'+index,quadrant,depth+1);
  }
}
const areaTasks=Array.from({length:Math.min(pending.length,3)},async()=>{
  while(pending.length) {
    const [id,box]=pending.shift();
    try { await saveArea(id,box); }
    catch(error) {console.error(error.message);process.exitCode=1;}
  }
});
await Promise.all([overviewTask,...areaTasks]);
