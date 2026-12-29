import { Map } from "common:collections";
function put(a:mut<int32>,v:int32):borrow<int32,v>{a=v;return v;}
export function run():int32{let m=new Map<int32,int32>();m.set(2,3);put(m[2],m[2]);return m[2];}