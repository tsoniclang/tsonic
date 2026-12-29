import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let m=new Map<string,Item|null>();const p=m.get("x");return 0;}