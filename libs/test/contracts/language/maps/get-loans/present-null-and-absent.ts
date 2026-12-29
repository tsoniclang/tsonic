import { Map } from "common:collections";
class Item{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let m=new Map<string,Item|null>();m.set("a",null);return m.containsKey("a")&&m["a"]===null&&!m.containsKey("b")?5:0;}