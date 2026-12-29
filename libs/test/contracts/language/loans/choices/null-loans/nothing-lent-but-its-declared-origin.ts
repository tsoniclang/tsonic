import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function none(m:Map<string,Item>):borrow<Item|null,m>{return null;}
export function run():int32{let m=new Map<string,Item>();m.set("a",new Item(7));const p=none(m);m.clear();return p===null?1:2;}