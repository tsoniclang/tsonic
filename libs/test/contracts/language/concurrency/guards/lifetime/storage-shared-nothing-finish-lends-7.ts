import { Atomic } from "common:atomic";
function f(a: Atomic<int32>): void { a.store(a.load() + 1); a.store(); a.load(1); const l = a.load; }
export function main(): void {}