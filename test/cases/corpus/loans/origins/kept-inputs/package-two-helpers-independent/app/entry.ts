import {Events,two} from "events";
export function run():int32{let e=new Events();two(e,()=>7);return e.read();}