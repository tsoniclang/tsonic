import { Map } from "common:collections";
export function run():string{let m=new Map<int32,string>();m.set(2,"ab");m[2]+=m[2];return m[2];}