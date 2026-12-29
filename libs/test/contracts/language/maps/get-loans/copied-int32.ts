import { Map } from "common:collections";
export function run():int32|null{let m=new Map<string,int32>();m.set("a",7);const value=m.get("a");m.clear();return value; }