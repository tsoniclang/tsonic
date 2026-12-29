import { Mutex } from "common:mutex";
export function run():int32{const m=new Mutex<int32>(3);let g=m.lock();g.value+=g.value;return g.value;}