import { Map } from "common:collections";
function change(q:mut<string>):string{q="ab";return "ab";}
export function run():string{let m=new Map<int32,string>();m.set(2,"ab");m[2]+=change(m[2]);return m[2];}