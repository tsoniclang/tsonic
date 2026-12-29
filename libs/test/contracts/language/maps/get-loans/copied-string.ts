import { Map } from "common:collections";
export function run():string|null{let m=new Map<string,string>();m.set("a","");const value=m.get("a");m.clear();return value; }