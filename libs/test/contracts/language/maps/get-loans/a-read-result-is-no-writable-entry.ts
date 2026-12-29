import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function change(x:mut<Item>):void{x.n=9;}
export function run():int32{let m=new Map<string,Item>();m.set("a",new Item(7));const p=m.get("a");if(p!==null)change(p);return 0;}