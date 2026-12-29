import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
type Maybe = Item|null;
function read(m:Map<string,Item>,k:string):borrow<Maybe,m>{if(m.containsKey(k))return m[k];return null;}
export function run():int32{let m=new Map<string,Item>();m.set("a",new Item(7));const p=read(m,"b");return p===null?0:p.n;}