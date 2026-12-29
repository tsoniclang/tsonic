import { Mutex } from "common:mutex";
function put(a:mut<int32>,v:int32):void{a=v;}
function setValue(a:mut<int32>,v:owned<int32>):void{a=v+2;}
export function run():int32{const m=new Mutex<int32>(3);let g=m.lock();setValue(g.value,g.value);return g.value;}