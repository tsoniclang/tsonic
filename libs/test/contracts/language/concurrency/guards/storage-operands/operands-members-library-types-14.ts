import { Atomic } from "common:atomic";
function f(a: Atomic<int32>): void { a.store(true); }
export function main(): void {}