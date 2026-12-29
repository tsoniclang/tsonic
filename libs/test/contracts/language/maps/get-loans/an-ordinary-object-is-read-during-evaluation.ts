import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function see():int32{let m=new Map<string,Item>();m.set("a",new Item(7));const p=m.get("a");if(p===null)return 0;return p.n;}
const value:int32=see();
export function run():int32{return value;}