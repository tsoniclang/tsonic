import { Map } from "common:collections";
export function run(): void { const map = new Map<int32, int32>(); for (const { key, value = 3 } of map) { } }