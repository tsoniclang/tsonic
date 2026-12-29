import {Events,store} from "events";
export function run():int32{let e=new Events();store(e,()=>7);return e.read();}