import { Map } from "common:collections";
export function run(items: mut<Map<string, Task<void>>>, work: owned<Task<void>>): int32 { try { items.set("a", move(work)); return 1; } catch (e) {} }