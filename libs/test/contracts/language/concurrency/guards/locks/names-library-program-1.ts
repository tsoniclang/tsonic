import { MutexGuard } from "common:mutex";
function f(g: MutexGuard<int32>): int32 { return g.value; }
export function main(): void {}