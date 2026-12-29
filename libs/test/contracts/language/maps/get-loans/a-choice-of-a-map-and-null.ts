import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
function get(m:Map<string,Item>):borrow<Item|null,m>{return m['a'];}
function f(flag:boolean):boolean{let m=new Map<string,Item>();m.set('a',new Item(7));let other=new Map<string,Item>();const p:borrow<Item|null>=flag?m.get('a'):null;return p===null;}
export function run():int32{return f(true)?1:0;}