import { Map } from "common:collections";
class Box{n:int32;constructor(n:int32){this.n=n;}}
export function run():int32{let x=new Map<int32,int32>();x.set(1,3);const before=replace(x[1],x[1]+4);return before*10+x[1];}