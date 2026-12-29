import { Map } from "common:collections";
class K{n:int32;constructor(n:int32){this.n=n;}}
function find(m:Map<string,K>,key:string):borrow<K>{return m[key];}
export function run():int32{let m=new Map<string,K>();m.set("x",new K(8));return find(m,"x").n;}