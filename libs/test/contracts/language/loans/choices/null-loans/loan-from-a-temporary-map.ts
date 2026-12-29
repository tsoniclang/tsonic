import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{const p=new Map<string,Item>().get("x");return p===null?1:0;}