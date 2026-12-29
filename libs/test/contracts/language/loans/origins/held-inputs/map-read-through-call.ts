import { Map } from "common:collections";
function put(a:mut<int32>,v:int32):void{a=v;}
function inc(n:int32):int32{return n+1;}
export function run():int32{let m=new Map<int32,int32>();m.set(2,3);put(m[2],inc(m[2]));return m[2];}