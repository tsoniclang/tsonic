import { Map } from "common:collections";
class Members { members: Map<string, Json>; constructor() { this.members = new Map<string, Json>(); } }
type Json = null | boolean | string | Members;
export function run(): uint32 { let all = new Members(); let inner = new Members(); inner.members.set("c", "text"); all.members.set("a", move(inner)); all.members.set("b", true); return all.members.len(); }