import { Atomic } from "common:atomic";
class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(a: Atomic<P>): void {}
export function main(): void {}