import { BufferGeometry, Uint8BufferAttribute, MeshPhysicalMaterial } from "three";
import type { Structure } from "./types";

export function surfaceFinish(part?: Structure) {
  const bone = part?.category === "Bone" || part?.system === "Skeleton";
  const skin = part?.system === "Integumentary System";
  const cartilage = part?.category === "Cartilage";
  return {
    roughness: bone ? 0.78 : skin ? 0.62 : cartilage ? 0.38 : 0.48,
    specularIntensity: bone ? 0.28 : skin ? 0.35 : 0.55,
    clearcoat: bone || skin ? 0 : cartilage ? 0.10 : 0.045,
    variation: skin ? 0.045 : bone ? 0.035 : 0.055,
  };
}

// Stable object-space colour variation. Geometry and anatomical landmarks stay intact.
function noise(x: number, y: number, z: number) {
  const ix=Math.floor(x), iy=Math.floor(y), iz=Math.floor(z);
  const smooth=(v:number)=>v*v*(3-2*v);
  const sx=smooth(x-ix), sy=smooth(y-iy), sz=smooth(z-iz);
  let sum=0;
  for(let dz=0;dz<=1;dz++) for(let dy=0;dy<=1;dy++) for(let dx=0;dx<=1;dx++) {
    let hash=Math.imul(ix+dx,73856093)^Math.imul(iy+dy,19349663)^Math.imul(iz+dz,83492791);
    hash=Math.imul(hash^(hash>>>16),0x45d9f3b);
    const value=(hash>>>0)/4294967295;
    sum+=value*(dx?sx:1-sx)*(dy?sy:1-sy)*(dz?sz:1-sz);
  }
  return sum;
}

export function addSurfaceColour(geometry: BufferGeometry, part?: Structure) {
  if (geometry.hasAttribute("color")) return;
  const position=geometry.getAttribute("position");
  const values=new Uint8Array(position.count*3);
  const {variation}=surfaceFinish(part);
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const tone=0.7*noise(x/18,y/18,z/18)+0.3*noise(x/3,y/3,z/3);
    const shade=Math.round(255*(1-variation*(1-tone)));
    values[i*3]=shade;
    values[i*3+1]=shade;
    values[i*3+2]=shade;
  }
  geometry.setAttribute("color",new Uint8BufferAttribute(values,3,true));
}

export function updateSurface(material: MeshPhysicalMaterial, part: Structure | undefined, natural: boolean, highlighted: boolean) {
  const finish=surfaceFinish(part);
  const useColour=natural && !highlighted;
  if(material.vertexColors!==useColour) {
    material.vertexColors=useColour;
    material.needsUpdate=true;
  }
  material.roughness=natural?finish.roughness:0.72;
  material.specularIntensity=natural?finish.specularIntensity:1;
  material.clearcoat=natural?finish.clearcoat:0;
  material.clearcoatRoughness=0.5;
}
