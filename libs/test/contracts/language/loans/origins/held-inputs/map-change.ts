import { Map } from "common:collections";
function put(a:mut<int32>,v:int32):void{a=v;}
function change(n:mut<int32>):int32{n=8;return 1;}
export function run():int32{let m=new Map<int32,int32>();m.set(2,3);put(m[2],change(m[2]));return m[2];}