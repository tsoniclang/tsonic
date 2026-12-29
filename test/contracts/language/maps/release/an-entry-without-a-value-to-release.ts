import { Set } from "common:collections";
export function run(items: mut<Set<string>>): int32 { try { items.clear(); return 1; } catch (e) {} }