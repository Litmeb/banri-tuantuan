import type { Joint } from '../domain/Motion';
export { understand } from './Listening';

// Only the separate simulator build substitutes the sample source.
export const SIMULATOR:boolean=false;
export const phrases:string[][]=[];
export const plans:string[]=[];
export const shots:string[]=[];
export const movements:string[]=[];
export function skeleton(mode:number,ms:number):Joint[]{return [];}
export function sticker(index:number,original:boolean):string{return '';}
