import type {Pack} from './scene';

type Location={x:number;z:number};
export function routeMap(pack:Pack,first:number,at:(distance:number)=>Location){
  const stops=pack.stops.slice(first).map(s=>at(s.distance_m));
  const start=pack.stops[first].distance_m;
  const path=[stops[0],...pack.path.filter(p=>p.distance_m>start).map(p=>({x:p.x,z:-p.y}))];
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const p of path){
    left=Math.min(left,p.x);right=Math.max(right,p.x);
    top=Math.min(top,p.z);bottom=Math.max(bottom,p.z);
  }
  const scale=Math.min(220/Math.max(1,right-left),270/Math.max(1,bottom-top));
  const project=(p:Location)=>({
    x:130+(p.x-(left+right)/2)*scale,
    y:160+(p.z-(top+bottom)/2)*scale,
  });
  return {path:path.map(project),stops:stops.map(project),project};
}

export function prepareMap(canvas:HTMLCanvasElement,map:ReturnType<typeof routeMap>){
  const layer=document.createElement('canvas');
  layer.width=canvas.width;
  layer.height=canvas.height;
  const base=layer.getContext('2d')!,ctx=canvas.getContext('2d')!;
  base.lineWidth=4;
  base.strokeStyle='#678791';
  base.beginPath();
  for(const p of map.path)base.lineTo(p.x,p.y);
  base.stroke();
  return (location:Location,active:number|null)=>{
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(layer,0,0);
    map.stops.forEach((p,i)=>{
      ctx.fillStyle=active===null||i<active?'#8ca7ae':'#efd34f';
      ctx.beginPath();
      ctx.arc(p.x,p.y,4,0,Math.PI*2);
      ctx.fill();
      if(i===active){
        ctx.strokeStyle='#ffdc67';
        ctx.lineWidth=3;
        ctx.beginPath();
        ctx.arc(p.x,p.y,10,0,Math.PI*2);
        ctx.stroke();
      }
    });
    const p=map.project(location);
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.arc(p.x,p.y,6,0,Math.PI*2);
    ctx.fill();
  };
}
