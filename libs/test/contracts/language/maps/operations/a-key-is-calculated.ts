import { Map } from "common:collections";
export function run(a: string): int32 { let ages = new Map<string, int32>(); ages.set(a + "x", 3); return ages[a + "x"]; }