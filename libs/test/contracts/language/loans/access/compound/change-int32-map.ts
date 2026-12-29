import { Map } from "common:collections";
function change(q:mut<int32>):int32{q=3;return 3;}
export function run():int32{let m=new Map<int32,int32>();m.set(2,3);m[2]+=change(m[2]);return m[2];}