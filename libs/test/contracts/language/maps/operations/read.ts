import { Map } from "common:collections";
export function run(name: string): int32 { let ages = new Map<string, int32>(); ages.set("ann", 30); ages.set("bob", 40); return ages[name]; }