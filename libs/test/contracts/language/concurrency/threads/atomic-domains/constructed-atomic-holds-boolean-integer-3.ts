import { Atomic } from "common:atomic";
class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(): void { const a = new Atomic<P>(new P(1)); }
export function main(): void {}