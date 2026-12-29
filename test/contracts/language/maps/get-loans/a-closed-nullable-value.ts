import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function get<T>(m:Map<string,T>):boolean{return m.get("k")===null;}
export function run():int32{let m=new Map<string,Item|null>();return get<Item|null>(m)?1:0;}