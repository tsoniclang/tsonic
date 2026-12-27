import {Events,two} from "events";
export function run():int32{const n:int32=7;let e=new Events();two(e,()=>n);return e.read();}