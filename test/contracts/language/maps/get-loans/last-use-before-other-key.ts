import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let m=new Map<string,Item>();m.set("a",new Item(7));const p=m.get("a");const n=p===null?0:p.n+0;m.set("b",new Item(1));return n;}