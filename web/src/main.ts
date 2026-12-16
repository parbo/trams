import './style.css';
import init, {TramSimulation} from './generated/trams_sim';
import {World, type Pack} from './scene';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const start=el<HTMLDialogElement>('start'),help=el<HTMLDialogElement>('help-dialog'),result=el<HTMLDialogElement>('result');
start.showModal();
let world:World,simulation:TramSimulation,pack:Pack,paused=true,handle=-4,emergency=false,command=0,reported=false,ready=false;
type State={clock_s:number;distance_m:number;speed_mps:number;doors:string;dwell_remaining_s:number;active_stop:number|null;signal_wait:number|null;last_rejection:string|null;door_command_tick:number;finished:boolean};
let snapshot:{state:State;services:{served:boolean}[];report:null|{served:number;missed:number;points:number;total_stopping_error_m:number;punctuality_error_s:number}};
let rejectedUntil=0,rejected='',lastFeedbackTick=0;
const time=(s:number)=>`${String(Math.floor(s/3600)%24).padStart(2,'0')}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(Math.floor(s)%60).padStart(2,'0')}`;
const signal=(p:Pack)=>({distance_m:p.stops[2].distance_m-65,release_s:p.stops[0].arrival_s+150});
function simRoute(p:Pack){return {length_m:p.length_m,stops:p.stops.map((s,i)=>({id:s.stop_id,distance_m:s.distance_m,side:s.side,arrival_s:s.arrival_s,departure_s:s.departure_s,timing_point:s.timepoint==='1',dwell_s:12+i*2,passengers:12+i*7})),grades:p.path.map(p=>({distance_m:p.distance_m,slope:p.grade})),signals:[signal(p)]}}
async function load(){
  ready=false;el<HTMLButtonElement>('play').disabled=true;el('play').textContent='Loading…';
  try{
    const direction=el<HTMLSelectElement>('direction').value;
    const response=await fetch(`/routes/${direction}/route.json`);if(!response.ok)throw Error('Route could not load');pack=await response.json();
    await world.load(pack,direction);
    simulation?.free();simulation=new TramSimulation(JSON.stringify(simRoute(pack)),el<HTMLSelectElement>('mode').value==='free');
    reset();ready=true;el<HTMLButtonElement>('play').disabled=false;el('play').textContent='Take the controls';el('route-title').textContent=pack.title;
  }catch(e){el('play').textContent='Unable to load';el('hint').textContent=String(e);console.error(e)}
}
function reset(){simulation.restart();handle=-4;emergency=false;command=0;reported=false;rejectedUntil=0;lastFeedbackTick=0;snapshot=JSON.parse(simulation.snapshot());result.close();update()}
function toggleCamera(){world.toggle();el('camera').textContent=world.exterior?'Cab · V':'Exterior · V';try{localStorage.setItem('trams-exterior',String(world.exterior))}catch{}}
function pause(value=!paused){paused=value;emergency=false;el('pause').textContent=paused?'Resume':'Pause'}
function setHandle(delta:number){handle=Math.max(-4,Math.min(4,handle+delta))}
function update(){
  const s=snapshot.state,index=s.active_stop,stop=index===null?null:pack.stops[index],distance=stop?stop.distance_m-s.distance_m:0;
  el('speed').textContent=String(Math.round(s.speed_mps*3.6));el('clock').textContent=time(s.clock_s);
  el('stop-label').textContent=stop&&Math.abs(distance)<7.5?'PLATFORM · RIGHT DOORS':'NEXT STOP';
  el('stop').textContent=stop?.name??'End of the line';el('distance').textContent=stop?`${Math.round(distance)} m · scheduled ${time(stop.arrival_s).slice(0,5)}`:pack.title;
  el('doors').textContent=`Doors ${s.doors}${s.dwell_remaining_s>0?' · boarding '+Math.ceil(s.dwell_remaining_s)+'s':''}`;
  el('handle-label').textContent=emergency?'Emergency brake':handle<0?`Brake ${-handle}`:handle>0?`Power ${handle}`:'Coasting';
  const red=signal(pack),redDistance=red.distance_m-s.distance_m;
  let hint=paused?'Paused · press Resume to continue':s.signal_wait!==null?'Red signal · wait for clearance':s.clock_s<red.release_s&&redDistance>0&&redDistance<150?`Red signal in ${Math.round(redDistance)} m · brake to a stop`:s.doors==='opening'?'Opening right doors':s.doors==='open'?s.dwell_remaining_s>0?'Passengers boarding…':'Boarding complete · C closes the doors':s.doors==='closing'?'Doors closing · traction interlocked':stop&&Math.abs(distance)<7.5&&s.speed_mps<.05?'E opens the right doors · hold the brake while boarding':stop&&distance<120?`Brake gently for ${stop.name} · aim for the yellow marker`:'W power · S brake · A coast · V camera · drag to look around';
  if(s.door_command_tick!==lastFeedbackTick){lastFeedbackTick=s.door_command_tick;rejectedUntil=0;if(s.last_rejection){rejected={moving:'Stop before opening doors',no_platform:'Stop within 7.5 m of the platform marker',wrong_side:'The platform is on the right · use E',dwell_incomplete:'Passengers are still boarding'}[s.last_rejection]??s.last_rejection;rejectedUntil=performance.now()+2400}}
  if(performance.now()<rejectedUntil)hint=rejected;
  el('hint').textContent=hint;
  if(s.finished&&!reported){reported=true;pause(true);el('report').textContent=snapshot.report?`${snapshot.report.served} of ${pack.stops.length} stops served. ${snapshot.report.missed} missed. Score: ${snapshot.report.points}. Total stopping error: ${snapshot.report.total_stopping_error_m.toFixed(1)} m. Timing-point error: ${Math.round(snapshot.report.punctuality_error_s)} s.`:'Free drive complete. Thank you for taking Line 2 across Göteborg.';result.showModal()}
  drawMap();
}
function drawMap(){
  const canvas=el<HTMLCanvasElement>('map-canvas'),ctx=canvas.getContext('2d')!,points=pack.path;
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const scale=Math.min(220/(maxX-minX),270/(maxY-minY)),x=(v:number)=>130+(v-(minX+maxX)/2)*scale,y=(v:number)=>160-(v-(minY+maxY)/2)*scale;
  ctx.clearRect(0,0,260,320);ctx.lineWidth=4;ctx.strokeStyle='#678791';ctx.beginPath();points.forEach((p,i)=>{if(i)ctx.lineTo(x(p.x),y(p.y));else ctx.moveTo(x(p.x),y(p.y))});ctx.stroke();
  pack.stops.forEach(s=>{const p=world.at(s.distance_m);ctx.fillStyle='#efd34f';ctx.beginPath();ctx.arc(x(p.x),y(-p.z),4,0,Math.PI*2);ctx.fill()});
  const p=world.at(snapshot.state.distance_m);ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x(p.x),y(-p.z),6,0,Math.PI*2);ctx.fill();
}
el('play').onclick=()=>{if(ready){start.close();pause(false)}};
el('direction').onchange=()=>load();el('mode').onchange=()=>load();
el('more').onclick=()=>setHandle(1);el('less').onclick=()=>setHandle(-1);el('open').onclick=()=>command=1;el('close').onclick=()=>command=3;
el('camera').onclick=()=>toggleCamera();el('map-toggle').onclick=()=>el('map').hidden=!el('map').hidden;
el('pause').onclick=()=>pause();el('help').onclick=()=>{pause(true);help.showModal()};el('resume').onclick=()=>{help.close();if(!start.open)pause(false)};
el('again').onclick=()=>{reset();pause(false)};
addEventListener('keydown',e=>{
  if(start.open||help.open||result.open||!ready)return;
  const k=e.key.toLowerCase();if([' ','w','s','a','e','o','c','v','m','h','r','escape'].includes(k))e.preventDefault();
  if(k===' '){emergency=true;return}if(e.repeat)return;
  if(k==='w')setHandle(1);if(k==='s')setHandle(-1);if(k==='a')handle=0;
  if(k==='e')command=1;if(k==='o')command=2;if(k==='c')command=3;
  if(k==='v')toggleCamera();if(k==='m')el('map').hidden=!el('map').hidden;
  if(k==='h'){pause(true);help.showModal()}if(k==='r'){reset();pause(false)}if(k==='escape')pause();
});
addEventListener('keyup',e=>{if(e.key===' '){emergency=false;handle=-4}});
addEventListener('blur',()=>{if(ready)pause(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ready)pause(true)});
help.addEventListener('cancel',()=>pause(false));
let last=performance.now(),hudTimer=0;
function frame(now:number){const dt=Math.min(.1,(now-last)/1000);last=now;if(simulation&&ready){if(!paused){simulation.advance(dt,Math.max(0,handle)/4,Math.max(0,-handle)/4,emergency,command);command=0;snapshot=JSON.parse(simulation.snapshot())}world.render(snapshot.state.distance_m,dt,snapshot.state.clock_s);hudTimer+=dt;if(hudTimer>.1){update();hudTimer=0}}requestAnimationFrame(frame)}
try{world=new World(el<HTMLCanvasElement>('world'));await init();try{if(localStorage.getItem('trams-exterior')==='true')toggleCamera()}catch{}await load();requestAnimationFrame(frame)}catch(e){el('play').textContent='WebGL 2 is required';el('hint').textContent=String(e);console.error(e)}
