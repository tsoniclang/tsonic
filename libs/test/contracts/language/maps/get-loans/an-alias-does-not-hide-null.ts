import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
type Maybe=Item|null;
export function run():int32{let m=new Map<string,Maybe>();const p=m.get("x");return 0;}