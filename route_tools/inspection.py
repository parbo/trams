"""Self-contained inspection map. Opens from file:// with no tiles or network calls."""

from html import escape
import json


def render(pack, context=None):
    # JSON is text content, not executable script; escape HTML's script terminator.
    payload = json.dumps({**pack, "context": context or {"features": []}}, ensure_ascii=False, allow_nan=False).replace("<", "\\u003c").replace("&", "\\u0026")
    return TEMPLATE.replace("__TITLE__", escape(pack["title"])).replace("__PACK__", payload)


TEMPLATE = '''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__ — route inspection</title>
<style>
:root{color-scheme:dark;font:15px/1.5 system-ui;background:#101b22;color:#e5eef3}
body{margin:0}header,main,footer{max-width:1400px;margin:auto;padding:20px}
h1{font-size:26px;margin:0}h2{font-size:18px}p{margin:8px 0}a{color:#8ed8ff}
.badge{display:inline-block;background:#583f18;color:#ffe1a0;padding:4px 12px;border-radius:4px}
.grid{display:grid;grid-template-columns:2fr 1fr;gap:20px}.panel{background:#192a34;padding:18px;border-radius:8px;min-width:0}
svg{width:100%;height:auto;background:#11212b;border:1px solid #39515f;touch-action:none}
label{display:inline-block;margin:4px 16px 8px 0}button{padding:7px 14px;cursor:pointer}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:8px;border-bottom:1px solid #39515f}
.scroll{overflow:auto}li{margin:8px 0}.error{color:#ffc792}.warning{color:#c1d6e0}.muted{color:#adc3ce}
code{overflow-wrap:anywhere}#selection{min-height:50px}summary{cursor:pointer}footer{font-size:13px}
@media(max-width:850px){.grid{grid-template-columns:1fr}header,main,footer{padding:12px}}
</style>
<header><p class="muted">TRAMS / ROUTE DATA WORKBENCH</p><h1>__TITLE__</h1><p id="status" class="badge"></p><p id="trip"></p></header>
<main><div class="grid"><section class="panel"><h2>Track and platform inspection</h2>
<p class="muted">Grid north is up · SWEREF 99 TM metres from local origin · select a node or platform for details. Wheel to zoom; drag to pan.</p>
<label><input id="graph" type="checkbox" checked> Track graph (grey)</label>
<label><input id="shape" type="checkbox" checked> GTFS shape guide (dashed)</label>
<label><input id="sourceStops" type="checkbox" checked> OSM stops (unverified)</label>
<label><input id="scenery" type="checkbox" checked> Streets, water and footprints</label>
<label><input id="nodes" type="checkbox"> Node IDs</label><button id="reset">Reset view</button>
<svg id="map" viewBox="0 0 900 650" role="img" aria-label="Track graph, selected route and assigned platforms"></svg>
<p class="muted">Selected path: cyan → · platform markers: amber · broken connections: red dashed.</p>
<p id="selection" aria-live="polite">Select a marker to see its source ID and assignment.</p>
<h2>Rail-top elevation profile</h2><p id="datum" class="muted"></p>
<svg id="profile" viewBox="0 0 900 210" role="img" aria-label="Rail-top elevation by distance"></svg></section>
<aside class="panel"><h2>Validation and review</h2><p id="count"></p><ul id="issues"></ul>
<h2>Pinned inputs</h2><div id="sources"></div><p class="muted">A build is ready only when source terms, timetable, track, platforms and elevations are reviewed. Synthetic builds never pass.</p></aside></div>
<section class="panel" style="margin-top:20px"><h2>Scheduled platforms</h2><div class="scroll"><table><thead><tr><th>Stop</th><th>ID / platform</th><th>Arrival → departure</th><th>Time precision</th><th>Path distance</th><th>Offset</th><th>Door side</th></tr></thead><tbody id="stops"></tbody></table></div></section>
</main><footer id="credit"></footer><script id="pack" type="application/json">__PACK__</script>
<script>
'use strict';
const pack=JSON.parse(document.getElementById('pack').textContent), $=id=>document.getElementById(id);
const ns='http://www.w3.org/2000/svg';
function el(tag,attrs={},text){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
function text(tag,value,parent){const e=document.createElement(tag);e.textContent=value;parent.append(e);return e;}
$('status').textContent=pack.synthetic?'SYNTHETIC TEST DATA — NOT GÖTEBORG':pack.ready_for_scene?'REVIEW GATES PASSED':'DRAFT — REVIEW REQUIRED';
$('trip').textContent=`${pack.service_date} · Trip ${pack.trip.trip_id} · direction ${pack.trip.direction_id} · ${Math.round(pack.length_m)} m`;
$('count').textContent=`${pack.issues.filter(i=>i.severity==='error').length} blockers · ${pack.issues.filter(i=>i.severity==='warning').length} warnings`;
for(const i of pack.issues){const li=text('li',`${i.code}: ${i.message}${i.entity===null?'':' ['+JSON.stringify(i.entity)+']'}`,$('issues'));li.className=i.severity;}
for(const [kind,s] of Object.entries(pack.sources)){const d=document.createElement('details');text('summary',kind+' / '+s.filename,d);text('code','SHA-256 '+s.sha256,d);text('p',(s.attribution||'Editable route selection')+' · '+(s.license||'Repository configuration'),d);$('sources').append(d);}
$('credit').textContent=Object.values(pack.sources).filter(s=>s.attribution).map(s=>s.attribution+' · '+s.license).join(' | ');
const creditLink=document.createElement('a');creditLink.href='https://www.openstreetmap.org/copyright';creditLink.textContent=' OpenStreetMap licensing';$('credit').append(creditLink);
function time(s){return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':');}
for(const s of pack.stops){const tr=document.createElement('tr');for(const v of [s.name,s.stop_id+' / '+(s.platform_code||'unknown'),time(s.arrival_s)+' → '+time(s.departure_s),s.schedule_precision||'unknown',s.distance_m===null?'unassigned':Math.round(s.distance_m)+' m',s.offset_m===undefined?'—':s.offset_m.toFixed(1)+' m',s.side])text('td',v,tr);$('stops').append(tr);}
const all=Object.values(pack.graph.nodes),xs=all.map(p=>p.x),ys=all.map(p=>p.y);
let bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
const scale=Math.min(800/Math.max(1,bounds[2]-bounds[0]),550/Math.max(1,bounds[3]-bounds[1]));
const xy=p=>[50+(p.x-bounds[0])*scale,600-(p.y-bounds[1])*scale];
const map=$('map');let view=[0,0,900,650];
function line(parent,a,b,attrs){const [x1,y1]=xy(a),[x2,y2]=xy(b);parent.append(el('line',{x1,y1,x2,y2,...attrs}));}
function select(value){$('selection').textContent=value;}
function draw(){map.replaceChildren();
 if($('scenery').checked)for(const f of pack.context.features){const colors={building:'#304550',water:'#204e65',waterline:'#327996',street:'#526068',platform:'#8a7956',green:'#294b42'},color=colors[f.kind]||'#43565f';if(f.geometry==='LineString'){map.append(el('polyline',{points:f.coordinates.map(p=>xy({x:p[0],y:p[1]}).join(',')).join(' '),fill:'none',stroke:color,'stroke-width':f.kind==='waterline'?3:1.5}));}else{const d=f.coordinates.map(r=>r.map((p,i)=>(i?'L':'M')+xy({x:p[0],y:p[1]}).join(' ')).join(' ')+'Z').join(' ');const polygon=el('path',{d,fill:color,'fill-rule':'evenodd',stroke:color,'stroke-width':0.5});polygon.append(el('title',{},`${f.id} ${f.tags.name||f.kind} · unverified OSM footprint`));map.append(polygon);}}
 if($('graph').checked)for(const e of pack.graph.edges)line(map,pack.graph.nodes[e.from],pack.graph.nodes[e.to],{stroke:'#516975','stroke-width':2});
 if($('shape').checked&&pack.shape_guide.length)map.append(el('polyline',{points:pack.shape_guide.map(p=>xy(p).join(',')).join(' '),fill:'none',stroke:'#c391dc','stroke-width':2,'stroke-dasharray':'7 5'}));
 for(let i=1;i<pack.path.length;i++){const a=pack.path[i-1],b=pack.path[i],ok=b.connected_from_previous;
  line(map,a,b,{stroke:ok?'#69dce5':'#ff7777','stroke-width':4,'stroke-dasharray':ok?'':'5 5'});
  if(ok){const [x,y]=xy({x:(a.x+b.x)/2,y:(a.y+b.y)/2});const angle=Math.atan2(-(b.y-a.y),b.x-a.x)*180/Math.PI;map.append(el('path',{d:'M -6 -4 L 2 0 L -6 4',transform:`translate(${x} ${y}) rotate(${angle})`,stroke:'#fff',fill:'none','stroke-width':1.5}));}}
 for(const p of all){const [cx,cy]=xy(p);const c=el('circle',{cx,cy,r:$('nodes').checked?4:2,fill:'#a2bbc9',tabindex:'0'});c.append(el('title',{},'OSM node '+p.id));c.onclick=()=>select(`OSM node ${p.id} · ${p.lat}, ${p.lon}`);c.onkeydown=e=>{if(e.key==='Enter')c.onclick();};map.append(c);if($('nodes').checked)map.append(el('text',{x:cx+5,y:cy-5,fill:'#d9e8ed','font-size':10},p.id));}
 if($('sourceStops').checked)for(const p of pack.graph.source_stops||[]){const [cx,cy]=xy(p),name=p.tags.name||'OSM tram stop',ref=p.tags.local_ref||p.tags.ref||'?';const c=el('circle',{cx,cy,r:5,fill:'#dd9ce5',tabindex:'0'});c.append(el('title',{},`${name} ${ref} (unverified OSM)`));c.onclick=()=>select(`Unverified OSM stop node ${p.id} · ${JSON.stringify(p.tags)}`);c.onkeydown=e=>{if(e.key==='Enter')c.onclick();};map.append(c);map.append(el('text',{x:cx+8,y:cy+14,fill:'#dd9ce5','font-size':10},`${name} ${ref}`));}
 for(const s of pack.stops){if(s.track_x!==null)line(map,s,{x:s.track_x,y:s.track_y},{stroke:'#ffd189','stroke-width':1,'stroke-dasharray':'3 3'});const [cx,cy]=xy(s);const c=el('circle',{cx,cy,r:7,fill:'#ffd189',stroke:'#1b2b35','stroke-width':2,tabindex:'0'});c.append(el('title',{},s.name));c.onclick=()=>select(`${s.name} · stop ${s.stop_id} · platform ${s.platform_code||'unknown'} · ${JSON.stringify(s.review)}`);c.onkeydown=e=>{if(e.key==='Enter')c.onclick();};map.append(c);map.append(el('text',{x:cx+10,y:cy-9,fill:'#ffe6bd','font-size':12},s.name));}
}
for(const id of ['graph','shape','nodes','sourceStops','scenery'])$(id).onchange=draw;
function updateView(){map.setAttribute('viewBox',view.join(' '));}
$('reset').onclick=()=>{view=[0,0,900,650];updateView();};
map.addEventListener('wheel',e=>{e.preventDefault();const factor=e.deltaY>0?1.15:1/1.15;const r=map.getBoundingClientRect(),rx=(e.clientX-r.left)/r.width,ry=(e.clientY-r.top)/r.height;const w=Math.max(50,Math.min(9000,view[2]*factor)),h=w*650/900;view=[view[0]+(view[2]-w)*rx,view[1]+(view[3]-h)*ry,w,h];updateView();},{passive:false});
let drag=null;map.onpointerdown=e=>{if(e.target.tagName.toLowerCase()==='circle')return;drag=[e.clientX,e.clientY,...view];map.setPointerCapture(e.pointerId);};map.onpointermove=e=>{if(!drag)return;const r=map.getBoundingClientRect();view=[drag[2]-(e.clientX-drag[0])*drag[4]/r.width,drag[3]-(e.clientY-drag[1])*drag[5]/r.height,drag[4],drag[5]];updateView();};map.onpointerup=()=>drag=null;map.onpointercancel=()=>drag=null;
draw();
const profile=$('profile'),anchors=pack.elevation.anchors||[],ground=pack.ground_reference?.samples||[],cityRail=pack.city_review?.anchors||[];
$('datum').textContent=cityRail.length?'RH2000 · city rail reference is pending review; it is not applied to the simulation path':anchors.length>1?'Rail datum: '+pack.elevation.datum+' · linear interpolation between anchors':ground.length?'RH2000 ground reference only · bridge rail elevations UNKNOWN':'Unknown elevation — no flat profile assumed';
const zs=[...anchors.map(p=>p.z_m),...ground.filter(p=>p.ground_z_m!==null).map(p=>p.ground_z_m),...cityRail.filter(p=>p.z_m!==null).map(p=>p.z_m)];
if(zs.length){const min=Math.min(...zs)-2,max=Math.max(...zs)+2;const pxy=(distance,z)=>[50+800*distance/Math.max(1,pack.length_m),170-130*(z-min)/(max-min)];
 let part=[];function groundPart(){if(part.length)profile.append(el('polyline',{points:part.join(' '),fill:'none',stroke:'#a4b7c1','stroke-width':2,'stroke-dasharray':'5 4'}));part=[];}
 for(const p of ground){if(p.ground_z_m===null){groundPart();continue;}const [cx,cy]=pxy(p.distance_m,p.ground_z_m);part.push([cx,cy].join(','));if(p.elevated_track){const c=el('circle',{cx,cy,r:3,fill:'#ffd189'});c.append(el('title',{},`Ground ${p.ground_z_m.toFixed(2)} m; elevated track rail height unknown · ${p.node_id}`));profile.append(c);}}groundPart();
 let cityPart=[];function drawCityPart(){if(cityPart.length)profile.append(el('polyline',{points:cityPart.join(' '),fill:'none',stroke:'#ffa85d','stroke-width':2,'stroke-dasharray':'3 2'}));cityPart=[];}for(const p of cityRail){if(p.z_m===null){drawCityPart();continue;}cityPart.push(pxy(p.distance_m,p.z_m).join(','));}drawCityPart();
 if(anchors.length>1){profile.append(el('polyline',{points:anchors.map(p=>pxy(p.distance_m,p.z_m).join(',')).join(' '),fill:'none',stroke:'#69dce5','stroke-width':3}));for(const p of anchors){const [cx,cy]=pxy(p.distance_m,p.z_m);const c=el('circle',{cx,cy,r:5,fill:p.confidence==='verified'?'#69dce5':'#ffd189'});c.append(el('title',{},JSON.stringify(p)));profile.append(c);}}
 profile.append(el('text',{x:30,y:195,fill:'#adc3ce'},`0 → ${Math.round(pack.length_m)} m · grey: ground · orange: city rail reference · cyan: reviewed rail anchors`));}
else profile.append(el('text',{x:40,y:100,fill:'#ffd189'},'Missing rail-top elevation data. Bridge profile requires review.'));
</script></html>'''
