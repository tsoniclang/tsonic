import { Map } from "common:collections";
export function run(): uint32 { let items = new Map<string, uint32>(); items.set("a", items.len()); items.set("b", items.len()); return items["b"]; }