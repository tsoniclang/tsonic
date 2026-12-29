import { Map } from "common:collections";
function put(a:mut<int32>,v:int32):void{a=v;}
function setValue(a:mut<int32>,v:owned<int32>):void{a=v+2;}
export function run():int32{let m=new Map<int32,int32>();m.set(2,3);setValue(m[2],m[2]);return m[2];}