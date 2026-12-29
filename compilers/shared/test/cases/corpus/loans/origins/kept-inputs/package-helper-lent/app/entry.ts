import {Events,store} from "events";
export function run():int32{const n:int32=7;let e=new Events();store(e,()=>n);return e.read();}