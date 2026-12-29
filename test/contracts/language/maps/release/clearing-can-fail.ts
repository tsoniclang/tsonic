import { Map } from "common:collections";
export function run(items: mut<Map<string, Task<void>>>): int32 { try { items.clear(); return 1; } catch (e) {} }