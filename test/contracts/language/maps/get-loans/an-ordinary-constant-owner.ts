import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let x=new Map<string,Item>();x.set("v",new Item(4));const a=move(x);const p=a.get("v");if(p===null)return 0;return p.n;}