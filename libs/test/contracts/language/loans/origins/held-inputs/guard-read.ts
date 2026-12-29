import { Mutex } from "common:mutex";
function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{const m=new Mutex<int32>(3);let g=m.lock();put(g.value,g.value+1);return g.value;}