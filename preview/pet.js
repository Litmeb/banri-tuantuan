// Generated renderer source is shared with the native application.
import {PetPainter} from './pet-painter.js';
const painter=new PetPainter();
export function drawPet(c,x,y,scale,t,look,action='',top=false,velocity=0,yaw=0,actionAge=0){
  painter.draw(c,x,y,scale,t,look,action,top,velocity,yaw,actionAge);
}
