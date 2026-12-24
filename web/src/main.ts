import {prepareMap,routeMap} from './routeMap';
import {stopResults,type Service} from './report';
import './style.css';
import {Holds,WalkHolds} from './holds';
const bellHolds=new Holds(),emergencyHolds=new Holds();
import {DriveProfile,FrameWindow} from './profile';
import {Switch} from './switch';
import {TramAudio} from './audio';
import {Traction} from './traction';
import {Controller} from './gamepad';
import {times,forecasts,air} from './weather';
import {speeds} from './wipers';
const controller=new Controller();
let padWalk=0,padEmergency=false,padDriving=false;
function resetController(){
  controller.reset();
  if(padDriving)drive.set(Math.min(0,Math.floor(drive.notch)));
  padDriving=padEmergency=false;
  padWalk=0;
}
const drive=new Traction();
const sound=new TramAudio();
const wipe=document.createElement('button');
wipe.id='wipers';
wipe.hidden=true;
document.body.append(wipe);
function nextWiper(){
  const w=world.cab.wipers;
  w.mode=(w.mode+1)%speeds.length;
  w.delay=0;
  wipe.textContent='Wipers · '+speeds[w.mode];
}
wipe.onclick=nextWiper;
wipe.title='Cycle wiper speed (J)';
wipe.textContent='Wipers · Off';
function conditionsMenu(world:World){
  const rows=[el('play'),el('graphics').parentElement!].map(anchor=>{
    const row=document.createElement('div');
    row.className='conditions';
    const select=(title:string,choices:string[])=>{
      const label=document.createElement('label');
      label.textContent=title;
      const input=document.createElement('select');
      for(const choice of choices)input.add(new Option(choice,choice));
      label.append(input);
      row.append(label);
      return input;
    };
    const time=select('Time of day',times),weather=select('Weather',forecasts);
    const note=document.createElement('small');
    note.textContent='Lighting changes only. Service times stay on schedule.';
    row.append(note);
    anchor.before(row);
    return {time,weather};
  });
  const apply=(time:string,weather:string)=>{
    for(const row of rows){
      row.time.value=time;
      row.weather.value=weather;
    }
    world.setConditions(time,weather);
  };
  for(const row of rows)row.time.onchange=row.weather.onchange=()=>{
    apply(row.time.value,row.weather.value);
    try{
      localStorage.setItem('trams-time',row.time.value);
      localStorage.setItem('trams-weather',row.weather.value);
    }catch{}
  };
  let time='',weather='';
  try{
    time=localStorage.getItem('trams-time')||'';
    weather=localStorage.getItem('trams-weather')||'';
  }catch{}
  apply(times.includes(time)?time:times[0],forecasts.includes(weather)?weather:forecasts[0]);
}
function cameraPreferences(world:World){
  conditionsMenu(world);
  const graphics=el<HTMLSelectElement>('graphics'),blur=el<HTMLInputElement>('motion-blur');
  const cinema=world.cinema;
  blur.checked=cinema.blur;
  if(!cinema.budget.supported){
    for(const option of Array.from(graphics.options))if(['high','balanced'].includes(option.value))option.disabled=true;
    graphics.options[0].text='Auto · basic graphics on this device';
  }
  try{
    const saved=localStorage.getItem('trams-graphics');
    if(Array.from(graphics.options).some(o=>!o.disabled&&o.value===saved))graphics.value=saved!;
    const motion=localStorage.getItem('trams-motion');
    if(motion!==null)blur.checked=motion==='true';
  }catch{}
  const applyGraphics=()=>{
    const mode=graphics.value;
    if(mode==='auto'||mode==='high'||mode==='balanced'||mode==='low')cinema.choose(mode);
    blur.disabled=!cinema.budget.supported||mode==='low';
    cinema.blur=blur.checked;
  };
  applyGraphics();
  graphics.onchange=blur.onchange=()=>{
    applyGraphics();
    try{
      localStorage.setItem('trams-graphics',graphics.value);
      localStorage.setItem('trams-motion',String(blur.checked));
    }catch{}
  };
  const spring=el<HTMLInputElement>('spring');
  try{spring.checked=localStorage.getItem('trams-spring')!=='false'}catch{}
  drive.spring=spring.checked;
  spring.onchange=()=>{
    if(drive.notch>0)drive.set(0);
    drive.spring=spring.checked;
    try{localStorage.setItem('trams-spring',String(drive.spring))}catch{}
  };
  for(const key of ['setback','fov'] as const){
    const input=el<HTMLInputElement>(key);
    const sync=()=>{
      world.cab[key]=input.valueAsNumber;
      el(key+'-value').textContent=input.value+(key==='fov'?'°':' cm');
    };
    try{input.value=localStorage.getItem('trams-'+key)??input.value}catch{}
    sync();
    input.oninput=()=>{
      sync();
      try{localStorage.setItem('trams-'+key,input.value)}catch{}
    };
  }
  for(const key of ['invertX','invertY','doorViews'] as const){
    const option=el<HTMLInputElement>(key);
    try{
      const saved=localStorage.getItem('trams-'+key);
      if(saved!==null)option.checked=saved==='true';
    }catch{}
    world[key]=option.checked;
    option.onchange=()=>{
      world[key]=option.checked;
      try{localStorage.setItem('trams-'+key,String(option.checked))}catch{}
    };
  }
}
import init, {TramSimulation} from './generated/trams_sim';
import {World, type Pack} from './scene';
import {dwellSeconds,followLeadSeconds,simulationRoute, type SignalState} from './operations';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const start=el<HTMLDialogElement>('start'),help=el<HTMLDialogElement>('help-dialog'),result=el<HTMLDialogElement>('result');
const pausedDialog=el<HTMLDialogElement>('paused-dialog');
const profiler=new FrameWindow(),stats=el('stats');
let driveProfile=new DriveProfile();
start.showModal();
let world:World,simulation:TramSimulation,pack:Pack,paused=true,emergency=false,command=0,reported=false,ready=false;
type State={clock_s:number;distance_m:number;speed_mps:number;doors:string;door_remaining_s:number;dwell_remaining_s:number;active_stop:number|null;signal_wait:number|null;last_rejection:string|null;door_command_tick:number;finished:boolean};
let snapshot:{state:State;signals:SignalState[];services:Service[];report:null|{served:number;missed:number;points:number;total_stopping_error_m:number;punctuality_error_s:number;braking_comfort_cost:number;signal_interventions:number}};
let rejectedUntil=0,rejected='',lastFeedbackTick=0;
const time=(s:number)=>`${String(Math.floor(s/3600)%24).padStart(2,'0')}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(Math.floor(s)%60).padStart(2,'0')}`;
const chapter=el<HTMLSelectElement>('chapter');
const directionSelect=el<HTMLSelectElement>('direction'),mode=el<HTMLSelectElement>('mode');
const follow=()=>mode.value==='follow'||mode.value==='street';
let drawMap:ReturnType<typeof prepareMap>;
let first=0,request=0,seed=0;
const walk=new WalkHolds();
const practice=()=>mode.value==='practice';
function selectRun(){
  if(!ready)return;
  seed=crypto.getRandomValues(new Uint32Array(1))[0];
  if(follow()&&!directionSelect.value.startsWith('inbound')){
    directionSelect.value=directionSelect.value.endsWith('-full')?'inbound-full':'inbound';
    void load();
    return;
  }
  chapter.disabled=practice()||follow();
  const frihamnen=pack.stops.findIndex(s=>s.name==='Frihamnen');
  if(frihamnen>=0&&frihamnen<chapter.length){
    const stop=pack.stops[frihamnen];
    chapter.options[frihamnen].text=time(stop.arrival_s-(follow()?followLeadSeconds:0))+' · '+stop.name;
    if(follow())chapter.value=String(frihamnen);
  }
  if(practice()){
    const junction=new Switch(pack,0,true,seed);
    chapter.value=String(pack.stops.findIndex(s=>s.distance_m>=junction.distance-40)-1);
  }
  first=Number(chapter.value);
  drawMap=prepareMap(el<HTMLCanvasElement>('map-canvas'),routeMap(pack,first,d=>world.at(d)));
  const route=simulationRoute(pack,first,follow());
  const next=new TramSimulation(JSON.stringify(route),mode.value!=='scheduled');
  simulation?.free();
  simulation=next;
  el('route-title').textContent=pack.stops[first].name+' → '+pack.stops.at(-1)!.name;
  reset();
}
async function load(){
  const current=++request;
  chapter.disabled=true;
  ready=false;el<HTMLButtonElement>('play').disabled=true;el('play').textContent='Loading…';
  try{
    const direction=el<HTMLSelectElement>('direction').value;
    const response=await fetch(`/routes/${direction}/route.json`);if(!response.ok)throw Error('Route could not load');const data:Pack=await response.json();
    if(current!==request)return;
    await world.load(data,direction);
    if(current!==request)return;
    pack=data;
    el('headsign').textContent=pack.trip.trip_headsign;
    chapter.replaceChildren(...pack.stops.slice(0,-1).map((stop,i)=>
      new Option(time(stop.arrival_s)+' · '+stop.name,String(i))));
    chapter.disabled=false;
    ready=true;
    selectRun();
    el<HTMLButtonElement>('play').disabled=false;el('play').textContent='Take the controls';
  }catch(e){if(current!==request)return;ready=false;el('play').textContent='Unable to load';el('hint').textContent=String(e);console.error(e)}
}
const bell=el<HTMLButtonElement>('bell');
const mobile=matchMedia('(pointer:coarse), (max-width:950px), (max-height:540px)');
function layout(){
  el('map').hidden=mobile.matches;
  for(const [id,name,key] of [['less','Brake','S'],['more','Power','W'],['open','Open','E'],['close','Close','C'],
    ['map-toggle','Map','M'],['help','Help','H'],['bell','Bell','B'],['quick','Quick fix','Q']])
    el(id).textContent=name+(mobile.matches?'':' · '+key);
  if(ready)equipment();
}
layout();
mobile.onchange=layout;
function ring(held:boolean,source?:number|'key'|'pad'){
  if(source===undefined)bellHolds.clear();
  else if(!bellHolds.change(source,held))return;
  sound.bell(held);
  if(held)updateStreet(0);
  bell.setAttribute('aria-pressed',String(held));
  bell.textContent=held?'Ringing':mobile.matches?'Bell':'Bell · B';
}
bell.onpointerdown=e=>{
  if(e.button!==0||paused)return;
  bell.setPointerCapture(e.pointerId);
  ring(true,e.pointerId);
};
bell.onlostpointercapture=bell.onpointercancel=bell.onpointerup=e=>ring(false,e.pointerId);
bell.oncontextmenu=e=>e.preventDefault();
function updateStreet(dt:number){
  const s=snapshot.state;
  const limit=world.streetState.update(s,dt,padWalk||walk.direction,sound.ringing);
  simulation.set_obstruction(Number.isFinite(limit)?limit:undefined);
  if(limit-s.distance_m<.1)drive.set(-4);
}
function equipment(){
  const sw=world.switch;
  document.body.classList.toggle('walking',sw.outside);
  el('rack').hidden=!sw.secured||sw.outside;
  el('rack').classList.toggle('empty',sw.lever!=='holder');
  el('carried').hidden=sw.lever!=='hand'||world.exterior;
  el('camera').textContent=mobile.matches?(sw.outside?(world.exterior?'First':'Third'):(world.exterior?'Cab':'Outside')):
    sw.outside?(world.exterior?'First person · V':'Third person · V'):(world.exterior?'Cab · V':'Exterior · V');
  document.body.classList.toggle('secured',sw.secured);
  for(const id of ['less','more','open','close','bell'])el<HTMLButtonElement>(id).disabled=sw.secured;
}
function reset(){
  resetController();
  profiler.reset();
  driveProfile=new DriveProfile();
  stats.textContent='Measuring frames for 5 seconds…';
  walk.clear();
  world.setSwitch(new Switch(pack,first,practice()||mode.value==='street',seed));
  world.yaw=world.exterior?-.82:0;world.pitch=world.exterior?.27:world.cabPitch;
  equipment();
  ring(false);sound.reset();simulation.restart();emergencyHolds.clear();drive.set(-4);emergency=false;command=0;reported=false;rejectedUntil=0;lastFeedbackTick=0;snapshot=JSON.parse(simulation.snapshot());result.close();update()}
function toggleCamera(){
  world.toggle();
  if(world.switch)equipment();
  try{localStorage.setItem('trams-exterior',String(world.exterior))}catch{}
}
function pause(value=!paused,explanation?:string){resetController();paused=value;if(paused){profiler.reset();driveProfile.pause();drive.release();walk.clear();ring(false);sound.silence()}emergencyHolds.clear();emergency=false;last=performance.now();el('pause').textContent=paused?'Resume':'Pause';if(!paused)pausedDialog.close();else if(explanation&&!pausedDialog.open){el('pause-reason').textContent=explanation;pausedDialog.showModal()}}
function togglePause(){pause(!paused,'The service clock and signal countdown are paused.')}
function power(source:number|'key'){
  if(paused||emergency||world.switch.secured)return;
  if(drive.spring&&(snapshot.state.doors!=='closed'||command===1))return;
  drive.power(source);
}
function update(){
  const handle=Number(drive.notch.toFixed(1));
  const s=snapshot.state,index=s.active_stop,stop=index===null?null:pack.stops[first+index],distance=stop?stop.distance_m-s.distance_m:0;
  if(!world.exterior&&!world.switch.outside)world.cab.update({
    speed:Math.round(s.speed_mps*3.6),clock:time(s.clock_s),name:stop?.name??'Slutstation',
    distance:Math.round(distance),handle,doors:s.doors,emergency:emergency||padEmergency,secured:world.switch.secured,bell:sound.ringing,
  });
  if(!paused&&sound.enabled){
    const bend=world.tangent(s.distance_m-5).angleTo(world.tangent(s.distance_m+5));
    sound.update(s.speed_mps,handle/4,bend,s.doors,index??-1,stop?.name??'',
      world.exterior||world.switch.outside,world.roadNoise());
  }
  el('speed').textContent=String(Math.round(s.speed_mps*3.6));el('clock').textContent=time(s.clock_s);
  el('stop-label').textContent=stop&&Math.abs(distance)<7.5?'PLATFORM · RIGHT DOORS':'NEXT STOP';
  el('stop').textContent=stop?.name??'End of the line';el('distance').textContent=stop?`${Math.round(distance)} m · ${follow()&&index===0?'practice 06:43:30':'scheduled '+time(stop.arrival_s).slice(0,5)}`:pack.title;
  el('doors').textContent=`Doors ${s.doors}${s.dwell_remaining_s>0?' · boarding '+Math.ceil(s.dwell_remaining_s)+'s':''}`;
  el('handle-label').textContent=emergency||padEmergency?'Emergency brake':handle<0?`Brake ${-handle}`:handle>0?`Power ${handle}`:'Coasting';
  const signal=snapshot.signals[0],redDistance=signal.distance_m-s.distance_m;
  const countdown=signal.remaining_s===null?'approach to within 80 m':`${Math.ceil(signal.remaining_s)}s to green`;
  const signalNearby=redDistance>-20&&redDistance<180;
  el('signal-status').hidden=!signalNearby;
  el('signal-status').textContent=signal.red?`Signal red · ${countdown}`:'Signal green';
  let hint=paused?'Paused · press Resume to continue':signalNearby&&!signal.red&&s.speed_mps<.05&&Math.abs(redDistance)<10?'Signal green · tap W to release the brake and apply power':s.signal_wait!==null?`Red signal · ${countdown} · hold the brake`:signal.red&&redDistance>0&&redDistance<150?`Red signal in ${Math.round(redDistance)} m · ${countdown} · brake to a stop`:s.doors==='opening'?'Opening right doors':s.doors==='open'?s.dwell_remaining_s>0?'Passengers boarding…':'Boarding complete · C closes the doors':s.doors==='closing'?'Doors closing · traction interlocked':stop&&Math.abs(distance)<7.5&&s.speed_mps<.05?'E opens the right doors · hold the brake while boarding':stop&&distance<120?`Brake gently for ${stop.name} · aim for the yellow marker`:'W power · S brake · A coast · V camera · drag to look around';
  if(s.door_command_tick!==lastFeedbackTick){lastFeedbackTick=s.door_command_tick;rejectedUntil=0;if(s.last_rejection){rejected={moving:'Stop before opening doors',no_platform:'Stop within 7.5 m of the platform marker',wrong_side:'The platform is on the right · use E',dwell_incomplete:'Passengers are still boarding'}[s.last_rejection]??s.last_rejection;rejectedUntil=performance.now()+2400}}
  const crossing=world.streetState.crossing;
  if(!paused&&Number.isFinite(world.streetState.pedestrianLimit)&&s.doors==='closed'){
    const gap=Math.max(0,Math.round(world.streetState.pedestrianLimit-s.distance_m));
    hint=gap<5?'Wait for the pedestrian to clear the rails':'Pedestrian crossing · be ready to stop in '+gap+' m';
  }
  if(!paused&&crossing.limit!==undefined&&s.doors==='closed'){
    const warning=crossing.warned?'Wait for the pedestrian to clear the rails':'Hold B to warn the pedestrian in orange';
    hint=stop&&stop.name==='Brunnsparken'&&Math.abs(distance)<7.5&&s.speed_mps<.05?
      'E opens the doors · '+warning:'Brake and yield · '+warning;
  }
  const switchHint=world.switch.hint(s.distance_m,s.speed_mps,handle<0);
  const sw=world.switch;
  el('recovery').hidden=paused||(!sw.secured&&(!sw.canRecover(s.distance_m,s.speed_mps,handle<0)||world.streetState.occupied));
  if(!el('recovery').hidden){
    el('quick').hidden=world.streetState.occupied;
    el('secure').hidden=sw.secured&&(sw.outside||!sw.aligned||sw.lever!=='holder');
    el('secure').textContent=sw.secured?'Release':'Secure';
    el('enter').hidden=!sw.secured||sw.outside&&!sw.atDoor;
    el('enter').textContent=sw.outside?'Enter':'Exit';
    el('lever').hidden=!sw.secured||(sw.outside?(!sw.atPoints||sw.lever==='holder'||sw.aligned&&sw.lever==='hand'):sw.aligned&&sw.lever==='holder');
    el('lever').textContent=sw.outside?(sw.lever==='socket'?(sw.aligned?'Remove':'Throw'):'Insert'):(sw.lever==='holder'?'Take lever':'Stow lever');
    el('back').hidden=el('forward').hidden=!sw.outside||sw.lever==='socket';
  }
  if(!paused&&switchHint)hint=switchHint;
  if(!paused&&world.switch.failed&&world.streetState.occupied&&
    Math.abs(world.switch.distance-s.distance_m)<35)hint='Hold the brake · waiting for the junction to clear';
  if(world.switch.secured)el('handle-label').textContent='Parking brake';
  const ahead=world.shared.leader,room=world.shared.limit-s.distance_m;
  if(!paused&&ahead&&!world.switch.secured&&s.doors==='closed'&&room<Math.max(75,s.speed_mps**2*.65+20)
    &&room<world.streetState.pedestrianLimit-s.distance_m&&room<(world.switch.limit??Infinity)-s.distance_m)
    hint='Line '+ahead.run.line+' ahead · '+(room<2?'hold the brake until clear':
      s.speed_mps<.05?'W to follow at a distance':'brake within '+Math.floor(room)+' m');
  if(performance.now()<rejectedUntil)hint=rejected;
  if(mobile.matches){
    if(hint.startsWith('W power'))hint='Drag to look around · Hold Emergency for a full stop';
    else if(sw.secured)hint=sw.outside?(sw.lever==='socket'?(sw.aligned?'Check the indicator and remove the lever':'Throw the switch'):
      sw.aligned||sw.lever==='holder'?(sw.atDoor?'Enter the cab':'Hold Walk back to return'):(sw.atPoints?'Insert the lever':'Hold Walk out to reach the switch')):
      sw.aligned?(sw.lever==='holder'?'Release the parking brake':'Stow the switch lever'):(sw.lever==='holder'?'Take the lever before leaving':'Exit with the lever');
    else hint=hint.replace('K secures the tram','Secure or use Quick fix').replace('Hold B ','Hold Bell ')
      .replace('E opens','Open unlocks').replace('C closes the doors','Tap Close').replace('tap W','tap Power').replace('W to follow','Power to follow');
  }
  if(drive.spring)hint=hint.replace('tap W','hold W').replace('tap Power','hold Power')
    .replace('W to follow','Hold W to follow').replace('Power to follow','Hold Power to follow')
    .replace('W power','Hold W for power')
    .replace('Drag to look around · Hold Emergency for a full stop','Hold Power to accelerate · release to coast');
  el('hint').textContent=hint;
  if(s.finished&&!reported){reported=true;pause(true);el('report').textContent=snapshot.report?`${snapshot.report.served} of ${pack.stops.length-first} stops served. ${snapshot.report.missed} missed. Score: ${snapshot.report.points}. Total stopping error: ${snapshot.report.total_stopping_error_m.toFixed(1)} m. Timing-point error: ${Math.round(snapshot.report.punctuality_error_s)} s. Braking comfort penalty: ${(2*snapshot.report.braking_comfort_cost).toFixed(1)} points. Signal interventions: ${snapshot.report.signal_interventions}.`:'Free drive complete. Thank you for taking Line 2 across Göteborg.';
    if(!stats.hidden&&driveProfile.summary())el('report').textContent+=' '+driveProfile.summary();
    const details=el<HTMLDetailsElement>('breakdown');
    details.open=false;
    details.hidden=!snapshot.report;
    const rows=el<HTMLTableSectionElement>('stop-results');
    rows.replaceChildren();
    if(snapshot.report)for(const stop of stopResults(pack.stops,first,snapshot.services)){
      const row=rows.insertRow();
      for(const value of [stop.name,stop.position,stop.timing])row.insertCell().textContent=value;
    }
    result.showModal();
    result.scrollTop=0;
  }
  if(!el('map').hidden)drawMap(world.at(s.distance_m),index);
}
el('sound').onclick=()=>{
  const button=el<HTMLButtonElement>('sound');
  try{
    const enabled=sound.toggle();
    button.textContent=enabled?'Sound on':'Sound off';
    button.setAttribute('aria-pressed',String(enabled));
  }catch{button.textContent='Audio unavailable';button.disabled=true}
};
el('play').onclick=()=>{if(ready){start.close();pause(false)}};
directionSelect.onchange=()=>{
  if(follow()&&!directionSelect.value.startsWith('inbound'))mode.value='scheduled';
  void load();
};
mode.onchange=selectRun;
chapter.onchange=selectRun;
start.addEventListener('cancel',e=>e.preventDefault());
result.addEventListener('cancel',e=>e.preventDefault());
function chooseRun(){
  pausedDialog.close();
  result.close();
  start.showModal();
  selectRun();
}
el('change-run').onclick=chooseRun;
el('new-run').onclick=chooseRun;
const more=el('more');
more.onclick=()=>{if(!drive.spring)power('key')};
more.oncontextmenu=e=>e.preventDefault();
more.onpointerdown=e=>{
  if(!drive.spring||e.button!==0)return;
  more.setPointerCapture(e.pointerId);
  power(e.pointerId);
};
more.onpointerup=more.onpointercancel=more.onlostpointercapture=e=>drive.release(e.pointerId);
function manualStopControl(action:'brake'|'coast'){
  if(paused||world.switch.secured||emergency||padEmergency)return;
  controller.interlock();
  drive.manualStopControl(action,padDriving);
  padDriving=false;
}
el('less').onclick=()=>manualStopControl('brake');
el('open').onclick=()=>command=1;el('close').onclick=()=>command=3;
el('camera').onclick=()=>toggleCamera();el('map-toggle').onclick=()=>el('map').hidden=!el('map').hidden;
el('pause').onclick=()=>togglePause();el('help').onclick=()=>{pause(true);help.showModal()};el('resume').onclick=()=>{help.close();if(!start.open)pause(false)};
el('resume-run').onclick=()=>pause(false);
pausedDialog.addEventListener('cancel',e=>{e.preventDefault();pause(false)});
el('again').onclick=()=>{reset();pause(false)};
function switchAction(key:string){
  if(paused)return;
  const sw=world.switch,wasOutside=sw.outside;
  if(!world.streetState.action(key,snapshot.state,drive.notch<0))return;
  if(!wasOutside&&sw.outside)world.centreWalk();
  if(sw.secured||key==='q'&&sw.aligned){
    ring(false);walk.clear();drive.set(-4);command=0;emergencyHolds.clear();emergency=false;
  }
  equipment();update();
}
el('quick').onclick=()=>switchAction('q');
el('zoom-in').onclick=()=>world.zoomBy(.8);
el('zoom-out').onclick=()=>world.zoomBy(1.25);
el('secure').onclick=()=>switchAction('k');
el('lever').onclick=()=>switchAction('l');
el('enter').onclick=()=>switchAction('f');
el('coast').onclick=()=>manualStopControl('coast');
function holdEmergency(source:number|'key',down:boolean){
  if(!emergencyHolds.change(source,down))return;
  emergency=emergencyHolds.active;
  controller.interlock();
  padDriving=false;
  drive.set(-4);
}
for(const id of ['back','forward','emergency']){
  const button=el(id);
  button.oncontextmenu=e=>e.preventDefault();
  button.onpointerdown=e=>{
    if(e.button!==0||paused)return;
    button.setPointerCapture(e.pointerId);
    if(id==='emergency')holdEmergency(e.pointerId,true);
    else walk.press(e.pointerId,id==='forward');
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
    if(id==='emergency')holdEmergency(e.pointerId,false);
    else walk.release(e.pointerId);
  };
}
addEventListener('keydown',e=>{
  if(start.open||help.open||result.open||pausedDialog.open||!ready)return;
  const k=e.key.toLowerCase();if([' ','w','s','a','e','o','c','v','m','h','r','escape'].includes(k))e.preventDefault();
  const sw=world.switch;
  if(k==='j'&&!e.repeat&&!wipe.hidden){nextWiper();return}
  if(k==='i'&&!e.repeat&&!sw.outside&&!world.exterior){
    document.body.classList.toggle('instruments-only');
    world.pitch=world.cabPitch;
    return;
  }
  if(!e.repeat&&['k','l','f','q'].includes(k)){
    if(k!=='q'||!el('recovery').hidden)switchAction(k);
    return;
  }
  if(k==='p'&&!e.repeat){
    stats.hidden=!stats.hidden;
    driveProfile=new DriveProfile();
    stats.textContent='Measuring frames for 5 seconds…';
    profiler.reset();
    return;
  }
  if(sw.secured&&!['r','escape','h','m','v'].includes(k)){
    if(!e.repeat&&sw.outside&&(k==='w'||k==='s'))walk.press(k,k==='w');
    return;
  }
  if(k===' '){if(!e.repeat)holdEmergency('key',true);return}if(e.repeat)return;
  if(k==='b')ring(true,'key');
  if(k==='w')power('key');if(k==='s')manualStopControl('brake');if(k==='a')manualStopControl('coast');
  if(k==='e')command=1;if(k==='o')command=2;if(k==='c')command=3;
  if(k==='v')toggleCamera();if(k==='m')el('map').hidden=!el('map').hidden;
  if(k==='h'){pause(true);help.showModal()}if(k==='r'){reset();pause(false)}if(k==='escape')togglePause();
});
addEventListener('keyup',e=>{
  const k=e.key.toLowerCase();
  if(k==='w')drive.release('key');
  if(k==='w'||k==='s')walk.release(k);
  if(k==='b')ring(false,'key');
  if(k===' ')holdEmergency('key',false);
});
function inactive(){if(ready&&!paused)pause(true,'The window became inactive. The service clock and signal countdown are paused until you resume.')}
addEventListener('blur',inactive);
document.addEventListener('visibilitychange',()=>{if(document.hidden)inactive()});
help.addEventListener('cancel',()=>pause(false));
let last=performance.now(),hudTimer=0;
function controllerLost(){
  resetController();
  drive.set(-4);
  if(!paused)pause(true,'Controller disconnected. Brakes applied.');
}
// A pad may reconnect in the same slot between animation frames.
window.addEventListener('gamepaddisconnected',event=>{
  if(controller.disconnect(event.gamepad.index))controllerLost();
});
function pollController(dt:number){
  if(!navigator.getGamepads)return;
  let pads;
  try{pads=navigator.getGamepads()}catch{pads=[] as Gamepad[]}
  const pad=controller.poll(pads,pausedDialog.open);
  if(pausedDialog.open){
    const preview=el('drive-preview');
    const value=controller.preview??'';
    if(preview.textContent!==value)preview.textContent=value;
    preview.hidden=!value;
  }
  const status=el('controller-status');
  if(status.textContent!==controller.status)status.textContent=controller.status;
  if(!pad)return;
  if(pad.disconnected){controllerLost();return}
  if(document.hidden||!document.hasFocus())return;
  if(paused){
    if(pad.pressed('pause')||pad.pressed('open')){
      if(start.open)el('play').click();
      else if(help.open)el('resume').click();
      else if(result.open)el('again').click();
      else if(pausedDialog.open)el('resume-run').click();
    }else if(pad.pressed('close')&&(result.open||pausedDialog.open))chooseRun();
    return;
  }
  if(pad.pressed('pause')){togglePause();return}
  const step=Math.min(.1,dt);
  if(pad.x||pad.y)world.look(520*pad.x*step,425*pad.y*step);
  if(pad.pressed('centre'))world.centreView();
  if(pad.pressed('camera'))toggleCamera();
  if(pad.pressed('map'))el('map-toggle').click();
  const zoom=Number(pad.held('out'))-Number(pad.held('in'));
  if(zoom)world.zoomBy(Math.exp(zoom*step*1.35));
  if(pad.released('bell'))ring(false,'pad');
  if(pad.pressed('secure'))switchAction('k');
  if(pad.pressed('quick')&&!el('quick').hidden&&!el('recovery').hidden)switchAction('q');
  if(pad.pressed('lever'))switchAction('l');
  if(pad.pressed('enter'))switchAction('f');
  padWalk=world.switch.outside?pad.walk:0;
  if(world.switch.secured){controller.interlock();padDriving=false;padEmergency=false;return}
  if(pad.pressed('bell'))ring(true,'pad');
  if(pad.pressed('open'))command=1;
  if(pad.pressed('close'))command=3;
  padEmergency=pad.held('emergency');
  if(padEmergency||emergency){
    controller.interlock();
    drive.set(-4);
    padDriving=false;
  }else if(pad.drive!==undefined){
    if(command===1||snapshot.state.doors!=='closed'){
      controller.interlock();
      if(padDriving)drive.set(-4);
      padDriving=false;
    }else if(pad.drive||padDriving){
      drive.set(pad.drive*4);
      padDriving=!!pad.drive;
    }
  }
}
function frame(now:number){
  const dt=Math.max(0,Math.min(1,(now-last)/1000));
  last=now;
  if(simulation&&ready){
    pollController(dt);
    if(!paused){
      if(command===1||snapshot.state.doors!=='closed')drive.release();
      drive.advance(dt);
      updateStreet(dt);
      const handle=drive.notch;
      simulation.advance(dt,Math.max(0,handle)/4,Math.max(0,-handle)/4,emergency||padEmergency,command);
      command=0;
      snapshot=JSON.parse(simulation.snapshot());
      // Check the old boundary before the leader advances again.
      if(world.shared.limit-snapshot.state.distance_m<.01)drive.set(-4);
    }
    const s=snapshot.state;
    const index=s.active_stop===null?-1:first+s.active_stop;
    const elapsed=s.doors==='open'?dwellSeconds(pack.stops[index].name,index)-s.dwell_remaining_s:0;
    wipe.hidden=!air.wetness.value||world.exterior||world.switch.outside||paused;
    world.cab.wipers.update(paused?0:dt,air.wetness.value);
    world.render(s.distance_m,dt,snapshot.signals,s.doors,s.door_remaining_s,s.clock_s,elapsed);
    if(!stats.hidden&&!paused){
        driveProfile.sample(now,s.distance_m);
        const sample=profiler.sample(now,world.renderer.info.render,world.pendingTiles);
        if(sample)stats.textContent=sample.fps.toFixed(1)+' FPS · 95th percentile '+sample.p95.toFixed(1)+
          ' ms · peak '+sample.worst.toFixed(1)+' ms\n'+world.renderStats()+
          (sample.peakPending?'\nPeak pending '+sample.peakPending+' · slowest loading frame '+sample.streamingWorst.toFixed(1)+' ms':'')+
          '\nAll views per frame · mean / peak\n'+sample.meanDraws+' / '+sample.peakDraws+
          ' draws · '+sample.meanTriangles+' / '+sample.peakTriangles+' triangles\n'+driveProfile.summary();
    }
    hudTimer+=dt;
    if(hudTimer>.1){update();hudTimer=0}
  }
  requestAnimationFrame(frame);
}
try{world=new World(el<HTMLCanvasElement>('world'));cameraPreferences(world);await init();try{if(localStorage.getItem('trams-exterior')==='true')toggleCamera()}catch{}await load();requestAnimationFrame(frame)}catch(e){el('play').textContent='WebGL 2 is required';el('hint').textContent=String(e);console.error(e)}
