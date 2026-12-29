import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function obtain<T>(m:Map<string,T>):borrow<T|null,m>{return m.get("a");}
export function run():int32{let m=new Map<string,Item>();m.set("a",new Item(7));let ns=new Map<string,int32>();ns.set("a",4);const a=obtain<Item>(m);const b=obtain<int32>(ns);return a===null?0:a.n+(b??0);}