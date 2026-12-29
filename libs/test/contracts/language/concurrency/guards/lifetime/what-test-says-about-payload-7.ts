import { Mutex } from "common:mutex";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(m: Mutex<P | null>): void { let g = m.lock(); if (g.value !== null) { g.value.n = 3; } }
export function main(): void {}