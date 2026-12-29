import { Map } from "common:collections";
export function run(steps: Map<string, () => int32>): int32 { for (const entry of steps) return (entry).value(); return 0; }