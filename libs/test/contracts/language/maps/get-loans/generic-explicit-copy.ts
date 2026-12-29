import { Map } from "common:collections";
function check<T extends Clone>(m:mut<Map<string,T>>):boolean{const v=m.get("key");m.clear();return v!==null;}
export function run():boolean{let m=new Map<string,int32>();m.set("key",7);return check<int32>(m);}