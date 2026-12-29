import { Map } from "common:collections";
class Box{n:int32;constructor(n:int32){this.n=n;}}
function fail():int32{throw new Error("value");}
export function run():int32{let x=new Map<int32,int32>();x.set(1,3);try{replace(x[1],fail());}catch(e){return x[1];}return 0;}