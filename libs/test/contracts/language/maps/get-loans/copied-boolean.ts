import { Map } from "common:collections";
export function run():boolean|null{let m=new Map<string,boolean>();m.set("a",false);const value=m.get("a");m.clear();return value; }