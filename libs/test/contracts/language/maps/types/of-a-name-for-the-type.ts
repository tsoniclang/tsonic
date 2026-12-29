import { Map } from "common:collections";
type Ages = Map<string, int32>;
export function run(): uint32 { let a: Ages = new Map<string, int32>(); a.set("a", 1); return a.len(); }