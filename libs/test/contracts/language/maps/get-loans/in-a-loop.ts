import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function get(m:Map<string,Item>):borrow<Item|null,m>{return m['a'];}
export function run():int32{let m=new Map<string,Item>();m.set('a',new Item(7));let other=new Map<string,Item>();let s=0;for(const k of ['a','b']){const i=m.get(k);if(i===null)continue;s+=i.n;}return s;}