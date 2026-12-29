import { Map } from "common:collections";
export function run(items: mut<Map<string, int32>>): int32 { try { items.set("a", 1); items.clear(); return 1; } catch (e) {} }