import { Map } from "common:collections";
export function run(other: int32[]): borrow<int32[], other> { let items = new Map<string, int32[]>(); items.set("a", []); return items["a"]; }