import { Atomic } from "common:atomic";
function f(a: Atomic<int32>): void { a.store<int32>(); }
export function main(): void {}