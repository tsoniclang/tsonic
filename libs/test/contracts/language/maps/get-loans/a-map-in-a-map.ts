import { Map } from "common:collections";
export function run():int32{let m=new Map<string,Map<string,int32>>();m.set('a',new Map<string,int32>());const x=m.get('a');return x===null?1:x.get('b')??2;}