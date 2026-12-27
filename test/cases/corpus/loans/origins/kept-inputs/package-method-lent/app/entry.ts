import {Events} from "events";
export function run():int32{const n:int32=7;let e=new Events();e.on(()=>n);return e.read();}