import { Map } from "common:collections";
export function run():int32{let m=new Map<int32,int32>();m.set(2,3);m[2]+=m[2];return m[2];}