import {Events} from "events";
export function run():int32{let e=new Events();e.on(()=>7);return e.read();}