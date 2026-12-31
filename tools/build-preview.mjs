import fs from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
const source=new URL('../harmony/entry/src/main/ets/domain/',import.meta.url);
const target=new URL('../preview/domain/',import.meta.url);await fs.mkdir(target,{recursive:true});
for(const name of await fs.readdir(source)){if(!name.endsWith('.ts'))continue;const text=await fs.readFile(new URL(name,source),'utf8');await fs.writeFile(new URL(name.replace('.ts','.js'),target),stripTypeScriptTypes(text).replace(/from '(\.\/[^']+)'/g,(_,p)=>`from '${p.replace(/\.ts$/,'')}.js'`));}
const cabin=await fs.readFile(new URL('../harmony/entry/src/main/ets/pet/CabinPainter.ets',import.meta.url),'utf8');
await fs.writeFile(new URL('../preview/cabin.js',import.meta.url),stripTypeScriptTypes(cabin));
const pet=await fs.readFile(new URL('../harmony/entry/src/main/ets/pet/PetPainter.ets',import.meta.url),'utf8');
await fs.writeFile(new URL('../preview/pet-painter.js',import.meta.url),stripTypeScriptTypes(pet).replace("'../domain/PetAction'","'./domain/PetAction.js'"));
console.log('Shared domain and cabin painter compiled for browser preview.');
