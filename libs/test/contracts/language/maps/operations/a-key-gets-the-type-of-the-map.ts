import { Map } from "common:collections";
export function run(): int32 { let ages = new Map<uint8, int32>(); ages.set(200, 1); return ages[200]; }