import { Map } from "common:collections";
export function run(): int32 { let ages = new Map<int32, int32>(); ages.set(7, 1); ages[7] = 5; ages[7] += 2; return ages[7] * 10 + int32(ages.len()); }