import { Atomic } from "common:atomic";
function f(a: Atomic<int32>): void { a.load<int32>(); }
export function main(): void {}