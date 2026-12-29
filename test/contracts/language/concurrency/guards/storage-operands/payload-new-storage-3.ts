import { Atomic } from "common:atomic";
function f(a: Atomic<uint8>): void { a.store(3); a.store(300); }
export function main(): void {}