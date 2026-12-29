import { Map } from "common:collections";
type Callback=()=>int32;
class Events{all:Map<string,Callback>;constructor(){this.all=new Map<string,Callback>();}on(this:mut<this>,f:owned<Callback>):void{this.all.set("k",move(f));}read():int32{return this.all["k"]();}}
export function run():int32{const n:int32=7;let e=new Events();e.on(()=>n);return e.read();}