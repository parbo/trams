// Larger depth values sit farther away. Bias the ground most at grazing
// angles while keeping the steel close to its physical contact surface.
const depth={ground:8,grass:6,paving:4,footway:2,cycleway:0,road:-2,bed:-4,steel:-6};
export function surfaceDepth(layer:keyof typeof depth){
  return {polygonOffset:true,polygonOffsetUnits:depth[layer],
    polygonOffsetFactor:layer==='ground'?1:layer==='grass'?.65:layer==='paving'?.35:0};
}
