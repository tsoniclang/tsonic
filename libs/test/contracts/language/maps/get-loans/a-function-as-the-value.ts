import { Map } from "common:collections";
export function run():int32{let m=new Map<string,()=>int32>();m.set('a',()=>4);const f=m.get('a');return f===null?0:f();}